package com.auraglass.music.player

import android.content.Context
import android.net.Uri
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import com.auraglass.music.data.model.Track
import com.auraglass.music.data.repository.MusicRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class PlayerState(
    val currentTrack: Track? = null,
    val isPlaying: Boolean = false,
    val positionMs: Long = 0L,
    val durationMs: Long = 0L,
    val queue: List<Track> = emptyList(),
    val queueIndex: Int = -1,
    val isLoading: Boolean = false,
    val repeatMode: Int = Player.REPEAT_MODE_OFF,
    val shuffle: Boolean = false,
)

/**
 * Central playback controller. Owns ExoPlayer, maps queue <-> player timeline,
 * and exposes Compose-friendly StateFlows.
 */
class PlayerController private constructor(context: Context) {
    private val appContext = context.applicationContext
    private val repo = MusicRepository.get(appContext)
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    val exoPlayer: ExoPlayer = ExoPlayer.Builder(appContext).build()

    private val _state = MutableStateFlow(PlayerState())
    val state: StateFlow<PlayerState> = _state.asStateFlow()

    init {
        exoPlayer.addListener(object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                _state.update { it.copy(isPlaying = isPlaying) }
            }

            override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                val idx = exoPlayer.currentMediaItemIndex
                val track = _state.value.queue.getOrNull(idx)
                _state.update {
                    it.copy(
                        currentTrack = track,
                        queueIndex = idx,
                        positionMs = 0L,
                    )
                }
                track?.let { t -> scope.launch { repo.recordPlay(t) } }
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_READY) {
                    _state.update {
                        it.copy(
                            durationMs = exoPlayer.duration.takeIf { d -> d > 0 } ?: 0L,
                            isLoading = false,
                        )
                    }
                } else if (playbackState == Player.STATE_BUFFERING) {
                    _state.update { it.copy(isLoading = true) }
                }
            }

            override fun onRepeatModeChanged(repeatMode: Int) {
                _state.update { it.copy(repeatMode = repeatMode) }
            }

            override fun onShuffleModeEnabledChanged(shuffleModeEnabled: Boolean) {
                _state.update { it.copy(shuffle = shuffleModeEnabled) }
            }
        })

        scope.launch {
            while (true) {
                kotlinx.coroutines.delay(500)
                if (exoPlayer.isPlaying) {
                    _state.update { it.copy(positionMs = exoPlayer.currentPosition) }
                }
            }
        }
    }

    fun playAll(tracks: List<Track>, startIndex: Int = 0) {
        if (tracks.isEmpty()) return
        _state.update {
            it.copy(queue = tracks, queueIndex = startIndex, isLoading = true)
        }
        scope.launch {
            val resolved = tracks.map { t ->
                if (t.streamUrl.startsWith("audius://")) {
                    val real = repo.getStreamUrl(t.id)
                    t.copy(streamUrl = real ?: t.streamUrl)
                } else t
            }
            _state.update { it.copy(queue = resolved) }
            val mediaItems = resolved.map { toMediaItem(it) }
            withContext(Dispatchers.Main) {
                exoPlayer.setMediaItems(mediaItems, startIndex, 0L)
                exoPlayer.prepare()
                exoPlayer.play()
            }
            resolved.getOrNull(startIndex)?.let { repo.recordPlay(it) }
        }
    }

    fun playTrack(track: Track, contextQueue: List<Track> = listOf(track)) {
        val idx = contextQueue.indexOfFirst { it.id == track.id }.takeIf { it >= 0 } ?: 0
        playAll(contextQueue, idx)
    }

    fun togglePlayPause() {
        if (exoPlayer.isPlaying) exoPlayer.pause() else exoPlayer.play()
    }

    fun next() {
        if (exoPlayer.hasNextMediaItem()) exoPlayer.seekToNextMediaItem()
    }

    fun previous() {
        if (exoPlayer.hasPreviousMediaItem()) exoPlayer.seekToPreviousMediaItem()
    }

    fun seekTo(positionMs: Long) {
        exoPlayer.seekTo(positionMs)
        _state.update { it.copy(positionMs = positionMs) }
    }

    fun toggleShuffle() {
        exoPlayer.shuffleModeEnabled = !exoPlayer.shuffleModeEnabled
    }

    fun cycleRepeatMode() {
        exoPlayer.repeatMode = when (exoPlayer.repeatMode) {
            Player.REPEAT_MODE_OFF -> Player.REPEAT_MODE_ALL
            Player.REPEAT_MODE_ALL -> Player.REPEAT_MODE_ONE
            else -> Player.REPEAT_MODE_OFF
        }
    }

    fun addToQueue(track: Track) {
        val q = _state.value.queue.toMutableList()
        val insertAt = (_state.value.queueIndex + 1).coerceAtMost(q.size)
        q.add(insertAt, track)
        exoPlayer.addMediaItem(insertAt, toMediaItem(track))
        _state.update { it.copy(queue = q) }
    }

    fun playNext(track: Track) {
        val q = _state.value.queue.toMutableList()
        val insertAt = (_state.value.queueIndex + 1).coerceAtMost(q.size)
        q.add(insertAt, track)
        exoPlayer.addMediaItem(insertAt, toMediaItem(track))
        _state.update { it.copy(queue = q) }
    }

    fun removeFromQueue(index: Int) {
        val q = _state.value.queue.toMutableList()
        if (index !in q.indices || index == _state.value.queueIndex) return
        q.removeAt(index)
        exoPlayer.removeMediaItem(index)
        _state.update { it.copy(queue = q) }
    }

    fun jumpToQueueIndex(index: Int) {
        if (index in 0 until exoPlayer.mediaItemCount) {
            exoPlayer.seekTo(index, 0L)
            exoPlayer.play()
        }
    }

    fun stop() {
        exoPlayer.stop()
        _state.update { PlayerState() }
    }

    private fun toMediaItem(track: Track): MediaItem {
        val stream = if (track.streamUrl.startsWith("audius://")) {
            track.streamUrl
        } else {
            track.streamUrl
        }
        val metadata = MediaMetadata.Builder()
            .setTitle(track.title)
            .setArtist(track.artist)
            .setAlbumTitle(track.album)
            .setArtworkUri(track.artworkUrl.takeIf { it.isNotBlank() }?.let { Uri.parse(it) })
            .build()
        return MediaItem.Builder()
            .setMediaId(track.id)
            .setUri(stream)
            .setMediaMetadata(metadata)
            .build()
    }

    companion object {
        @Volatile
        private var instance: PlayerController? = null

        fun get(context: Context): PlayerController =
            instance ?: synchronized(this) {
                instance ?: PlayerController(context.applicationContext).also { instance = it }
            }
    }
}

