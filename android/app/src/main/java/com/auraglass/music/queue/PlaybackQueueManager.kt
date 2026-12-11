package com.auraglass.music.queue

import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * Spotify-style Two-Tier Playback Queue Manager backed by Media3 ExoPlayer.
 *
 * ExoPlayer timeline layout relative to the current active index `c`:
 *   [0..c-1] : previously played history
 *   [c]      : Now Playing
 *   [c+1 .. c+M]               : Tier 1 — Manual Queue ("Next in Queue", user-added priority)
 *   [c+M+1 .. c+M+C]           : Tier 2 — Context Queue ("Next From: Album/Playlist")
 *   [c+M+C+1 .. c+M+C+A]       : Tier 3 — Autoplay Queue ("Next From: Autoplay")
 *
 * Manual items ("Play Next" / "Add to Queue") always insert into Tier 1 immediately after
 * the active track without clearing Tier 2 or Tier 3.
 */
class PlaybackQueueManager(
    private val player: Player,
    private val dataSource: RelatedTrackDataSource,
    private val recommendationEngine: RelatedTrackRecommendationEngine,
    private val scope: CoroutineScope,
) : Player.Listener {

    private val _uiState = MutableStateFlow(TwoTierQueueUiState())
    val uiState: StateFlow<TwoTierQueueUiState> = _uiState.asStateFlow()

    private val playedSessionTrackIds = linkedSetOf<String>()
    private var activeTrackStartPositionMs: Long = 0L
    private var lastObservedTrack: TrackItem? = null
    private var lastObservedDurationMs: Long = 0L
    private var replenishJob: Job? = null

    init {
        player.addListener(this)
    }

    fun release() {
        replenishJob?.cancel()
        player.removeListener(this)
    }

    /**
     * Starts playback of a single track or a playlist/album context.
     * Preserves any existing manual queue items only if requested; default Spotify behavior
     * keeps explicit manual queue items ahead of new context or replaces context cleanly.
     */
    fun playFromContext(
        tracks: List<TrackItem>,
        startIndex: Int = 0,
        sourceLabel: String = "",
        preserveManualQueue: Boolean = true,
    ) {
        if (tracks.isEmpty()) return
        val safeIndex = startIndex.coerceIn(0, tracks.lastIndex)
        val currentTrack = tracks[safeIndex]
        val remainingContext = tracks.drop(safeIndex + 1).map {
            QueuedTrack(track = it, tier = QueueTier.CONTEXT)
        }

        playedSessionTrackIds.add(currentTrack.id)
        val retainedManual = if (preserveManualQueue) _uiState.value.manualQueue else emptyList()

        _uiState.update {
            it.copy(
                nowPlaying = currentTrack,
                manualQueue = retainedManual,
                contextQueue = remainingContext,
                autoplayQueue = emptyList(),
                contextSourceLabel = sourceLabel,
            )
        }

        rebuildExoPlayerTimeline(currentTrack, retainedManual, remainingContext, emptyList())
        player.prepare()
        player.play()

        // If playing a single track (or fewer than 3 tracks left), automatically replenish Autoplay
        checkAndReplenishAutoplay(force = remainingContext.isEmpty() && retainedManual.isEmpty())
    }

    /**
     * Inserts a track at the very front of the Manual priority tier ("Play Next")
     * without clearing or disturbing Context or Autoplay tracks.
     */
    fun playNext(track: TrackItem) {
        val current = _uiState.value.nowPlaying
        if (current == null) {
            playFromContext(listOf(track), 0)
            return
        }

        val entry = QueuedTrack(track = track, tier = QueueTier.MANUAL)
        _uiState.update { state ->
            state.copy(manualQueue = listOf(entry) + state.manualQueue)
        }

        val insertIndex = (player.currentMediaItemIndex + 1).coerceAtMost(player.mediaItemCount)
        player.addMediaItem(insertIndex, track.toMediaItem(entry.entryId))
    }

    /**
     * Appends a track to the end of the Manual priority tier ("Add to Queue"),
     * which still plays strictly before Context and Autoplay tiers.
     */
    fun addToQueue(track: TrackItem) {
        val current = _uiState.value.nowPlaying
        if (current == null) {
            playFromContext(listOf(track), 0)
            return
        }

        val entry = QueuedTrack(track = track, tier = QueueTier.MANUAL)
        val existingManualCount = _uiState.value.manualQueue.size
        _uiState.update { state ->
            state.copy(manualQueue = state.manualQueue + entry)
        }

        val insertIndex = (player.currentMediaItemIndex + 1 + existingManualCount)
            .coerceAtMost(player.mediaItemCount)
        player.addMediaItem(insertIndex, track.toMediaItem(entry.entryId))
    }

    /**
     * Enables or disables "Autoplay similar content". When turned off, dynamically removes
     * queued autoplay MediaItems from ExoPlayer while preserving manual & context tracks.
     */
    fun setAutoplaySimilarContent(enabled: Boolean) {
        val state = _uiState.value
        if (state.autoplaySimilarContent == enabled) return

        _uiState.update { it.copy(autoplaySimilarContent = enabled) }

        val autoplayStartIdx = player.currentMediaItemIndex + 1 +
            state.manualQueue.size + state.contextQueue.size

        if (!enabled) {
            if (autoplayStartIdx < player.mediaItemCount) {
                player.removeMediaItems(autoplayStartIdx, player.mediaItemCount)
            }
        } else {
            // Re-attach cached autoplay items or fetch a fresh batch if < 3 remain
            if (state.autoplayQueue.isNotEmpty()) {
                val items = state.autoplayQueue.map { it.track.toMediaItem(it.entryId) }
                player.addMediaItems(autoplayStartIdx.coerceAtMost(player.mediaItemCount), items)
            }
            checkAndReplenishAutoplay(force = false)
        }
    }

    /**
     * Reorders a track within a tier or across tiers and mirrors the move in ExoPlayer.
     */
    fun moveItem(
        fromTier: QueueTier,
        fromIndex: Int,
        toTier: QueueTier,
        toIndex: Int,
    ) {
        val state = _uiState.value
        val oldFlatOffset = tierOffset(state, fromTier) + fromIndex
        val currentIdx = player.currentMediaItemIndex

        val manual = state.manualQueue.toMutableList()
        val context = state.contextQueue.toMutableList()
        val autoplay = state.autoplayQueue.toMutableList()

        val sourceList = listForTier(fromTier, manual, context, autoplay)
        if (fromIndex !in sourceList.indices) return
        val moved = sourceList.removeAt(fromIndex).copy(tier = toTier)

        val destList = listForTier(toTier, manual, context, autoplay)
        val clampedDest = toIndex.coerceIn(0, destList.size)
        destList.add(clampedDest, moved)

        val nextState = state.copy(
            manualQueue = manual,
            contextQueue = context,
            autoplayQueue = autoplay,
        )
        _uiState.value = nextState

        val newFlatOffset = tierOffset(nextState, toTier) + clampedDest
        val playerFrom = currentIdx + 1 + oldFlatOffset
        val playerTo = currentIdx + 1 + newFlatOffset

        if (playerFrom in 0 until player.mediaItemCount && playerTo in 0 until player.mediaItemCount) {
            player.moveMediaItem(playerFrom, playerTo)
        }
    }

    /**
     * Removes a track from any tier (triggered by swipe-to-remove or remove button)
     * and checks if Autoplay needs replenishment.
     */
    fun removeItem(tier: QueueTier, index: Int) {
        val state = _uiState.value
        val offset = tierOffset(state, tier) + index
        val playerRemoveIdx = player.currentMediaItemIndex + 1 + offset

        val manual = state.manualQueue.toMutableList()
        val context = state.contextQueue.toMutableList()
        val autoplay = state.autoplayQueue.toMutableList()

        val list = listForTier(tier, manual, context, autoplay)
        if (index !in list.indices) return
        list.removeAt(index)

        _uiState.value = state.copy(
            manualQueue = manual,
            contextQueue = context,
            autoplayQueue = autoplay,
        )

        if (playerRemoveIdx in 0 until player.mediaItemCount) {
            player.removeMediaItem(playerRemoveIdx)
        }

        checkAndReplenishAutoplay(force = false)
    }

    /**
     * Clears only the user-added Manual Queue without wiping Context or Autoplay tracks.
     */
    fun clearManualQueue() {
        val state = _uiState.value
        if (state.manualQueue.isEmpty()) return

        val startIdx = player.currentMediaItemIndex + 1
        val endIdx = (startIdx + state.manualQueue.size).coerceAtMost(player.mediaItemCount)
        if (startIdx < endIdx) {
            player.removeMediaItems(startIdx, endIdx)
        }

        _uiState.update { it.copy(manualQueue = emptyList()) }
        checkAndReplenishAutoplay(force = false)
    }

    /**
     * Jumps immediately to a track inside Manual, Context, or Autoplay queue.
     */
    fun jumpToItem(tier: QueueTier, index: Int) {
        val state = _uiState.value
        val offset = tierOffset(state, tier) + index
        val targetPlayerIndex = player.currentMediaItemIndex + 1 + offset
        if (targetPlayerIndex in 0 until player.mediaItemCount) {
            player.seekToDefaultPosition(targetPlayerIndex)
            player.play()
        }
    }

    // --- Media3 Player.Listener callbacks ---

    override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
        // 1. Score the previous track based on listen duration (15-30s skip vs completion/replay)
        val previous = lastObservedTrack
        if (previous != null) {
            val playedMs = (player.currentPosition - activeTrackStartPositionMs).coerceAtLeast(0L)
            val wasReplayed = reason == Player.MEDIA_ITEM_TRANSITION_REASON_REPEAT
            recommendationEngine.recordPlaybackOutcome(
                track = previous,
                playedMs = playedMs,
                durationMs = lastObservedDurationMs.takeIf { it > 0L } ?: previous.durationMs,
                wasReplayed = wasReplayed,
            )
            rerankAutoplayTierWithSessionSignals()
        }

        // 2. Advance two-tier state to match the transitioned MediaItem
        val nextTrack = mediaItem?.localConfiguration?.tag as? TrackItem
        val nextEntryId = mediaItem?.mediaId
        if (nextTrack != null && nextEntryId != null) {
            playedSessionTrackIds.add(nextTrack.id)
            syncTiersAfterTransition(nextTrack, nextEntryId)
        }

        lastObservedTrack = nextTrack
        lastObservedDurationMs = player.duration.takeIf { it > 0L } ?: (nextTrack?.durationMs ?: 0L)
        activeTrackStartPositionMs = 0L

        // 3. Automatically replenish Autoplay if remaining unplayed tracks drop below 3
        checkAndReplenishAutoplay(force = false)
    }

    override fun onIsPlayingChanged(isPlaying: Boolean) {
        _uiState.update { it.copy(isPlaying = isPlaying) }
    }

    override fun onPlaybackStateChanged(playbackState: Int) {
        if (playbackState == Player.STATE_READY) {
            val d = player.duration
            if (d > 0L) lastObservedDurationMs = d
        }
        if (playbackState == Player.STATE_ENDED) {
            checkAndReplenishAutoplay(force = false)
        }
    }

    // --- Automatic Queue Replenishment ---

    private fun checkAndReplenishAutoplay(force: Boolean) {
        val state = _uiState.value
        val seed = state.nowPlaying ?: return
        if (!state.autoplaySimilarContent) return

        val remaining = state.remainingUnplayedForReplenishment
        if (!force && remaining >= RelatedTrackRecommendationEngine.REPLENISH_THRESHOLD) {
            return
        }
        if (replenishJob?.isActive == true) return

        replenishJob = scope.launch {
            _uiState.update { it.copy(isReplenishingAutoplay = true) }
            try {
                val candidates = dataSource.fetchRelatedCandidates(
                    seed = seed,
                    limit = 36,
                )

                val latest = _uiState.value
                val excludedIds = buildSet {
                    addAll(playedSessionTrackIds)
                    latest.nowPlaying?.id?.let(::add)
                    latest.manualQueue.forEach { add(it.track.id) }
                    latest.contextQueue.forEach { add(it.track.id) }
                    latest.autoplayQueue.forEach { add(it.track.id) }
                }

                val rankedBatch = recommendationEngine.rankRelatedTracks(
                    seed = seed,
                    candidates = candidates,
                    excludedTrackIds = excludedIds,
                    batchSize = RelatedTrackRecommendationEngine.DEFAULT_BATCH_SIZE,
                )

                if (rankedBatch.isNotEmpty() && _uiState.value.autoplaySimilarContent) {
                    val queuedBatch = rankedBatch.map {
                        QueuedTrack(track = it, tier = QueueTier.AUTOPLAY)
                    }
                    _uiState.update { current ->
                        current.copy(autoplayQueue = current.autoplayQueue + queuedBatch)
                    }
                    player.addMediaItems(
                        queuedBatch.map { it.track.toMediaItem(it.entryId) },
                    )
                }
            } finally {
                _uiState.update { it.copy(isReplenishingAutoplay = false) }
            }
        }
    }

    private fun rerankAutoplayTierWithSessionSignals() {
        val state = _uiState.value
        val seed = state.nowPlaying ?: return
        if (state.autoplayQueue.size < 2) return

        val reorderedTracks = recommendationEngine.rankRelatedTracks(
            seed = seed,
            candidates = state.autoplayQueue.map { it.track },
            excludedTrackIds = emptySet(),
            batchSize = state.autoplayQueue.size,
        )
        val entryByTrackId = state.autoplayQueue.associateBy { it.track.id }
        val updatedAutoplay = reorderedTracks.mapNotNull { entryByTrackId[it.id] }
        if (updatedAutoplay.size != state.autoplayQueue.size) return

        _uiState.update { it.copy(autoplayQueue = updatedAutoplay) }

        if (state.autoplaySimilarContent) {
            val autoplayStartIdx = player.currentMediaItemIndex + 1 +
                state.manualQueue.size + state.contextQueue.size
            if (autoplayStartIdx <= player.mediaItemCount) {
                player.removeMediaItems(autoplayStartIdx, player.mediaItemCount)
                player.addMediaItems(
                    autoplayStartIdx,
                    updatedAutoplay.map { it.track.toMediaItem(it.entryId) },
                )
            }
        }
    }

    private fun syncTiersAfterTransition(nextTrack: TrackItem, nextEntryId: String) {
        _uiState.update { state ->
            val manualIdx = state.manualQueue.indexOfFirst { it.entryId == nextEntryId }
            if (manualIdx >= 0) {
                return@update state.copy(
                    nowPlaying = nextTrack,
                    manualQueue = state.manualQueue.drop(manualIdx + 1),
                )
            }

            val contextIdx = state.contextQueue.indexOfFirst { it.entryId == nextEntryId }
            if (contextIdx >= 0) {
                return@update state.copy(
                    nowPlaying = nextTrack,
                    manualQueue = emptyList(),
                    contextQueue = state.contextQueue.drop(contextIdx + 1),
                )
            }

            val autoplayIdx = state.autoplayQueue.indexOfFirst { it.entryId == nextEntryId }
            if (autoplayIdx >= 0) {
                return@update state.copy(
                    nowPlaying = nextTrack,
                    manualQueue = emptyList(),
                    contextQueue = emptyList(),
                    autoplayQueue = state.autoplayQueue.drop(autoplayIdx + 1),
                )
            }

            state.copy(nowPlaying = nextTrack)
        }
    }

    private fun rebuildExoPlayerTimeline(
        current: TrackItem,
        manual: List<QueuedTrack>,
        context: List<QueuedTrack>,
        autoplay: List<QueuedTrack>,
    ) {
        val items = buildList {
            add(current.toMediaItem(current.id))
            manual.forEach { add(it.track.toMediaItem(it.entryId)) }
            context.forEach { add(it.track.toMediaItem(it.entryId)) }
            if (_uiState.value.autoplaySimilarContent) {
                autoplay.forEach { add(it.track.toMediaItem(it.entryId)) }
            }
        }
        player.setMediaItems(items, 0, 0L)
    }

    private fun tierOffset(state: TwoTierQueueUiState, tier: QueueTier): Int = when (tier) {
        QueueTier.MANUAL -> 0
        QueueTier.CONTEXT -> state.manualQueue.size
        QueueTier.AUTOPLAY -> state.manualQueue.size + state.contextQueue.size
    }

    private fun listForTier(
        tier: QueueTier,
        manual: MutableList<QueuedTrack>,
        context: MutableList<QueuedTrack>,
        autoplay: MutableList<QueuedTrack>,
    ): MutableList<QueuedTrack> = when (tier) {
        QueueTier.MANUAL -> manual
        QueueTier.CONTEXT -> context
        QueueTier.AUTOPLAY -> autoplay
    }
}
