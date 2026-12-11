package com.auraglass.music.queue

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import androidx.media3.common.Player
import kotlinx.coroutines.flow.StateFlow

/**
 * MVVM ViewModel bridging PlaybackQueueManager's two-tier queue StateFlow
 * with the Jetpack Compose UpNextQueueSheet UI.
 */
class QueueViewModel(
    player: Player,
    dataSource: RelatedTrackDataSource,
    recommendationEngine: RelatedTrackRecommendationEngine = RelatedTrackRecommendationEngine(),
) : ViewModel() {

    private val queueManager = PlaybackQueueManager(
        player = player,
        dataSource = dataSource,
        recommendationEngine = recommendationEngine,
        scope = viewModelScope,
    )

    val uiState: StateFlow<TwoTierQueueUiState> = queueManager.uiState

    fun playTracks(tracks: List<TrackItem>, startIndex: Int = 0, sourceLabel: String = "") {
        queueManager.playFromContext(
            tracks = tracks,
            startIndex = startIndex,
            sourceLabel = sourceLabel,
        )
    }

    fun playNext(track: TrackItem) {
        queueManager.playNext(track)
    }

    fun addToQueue(track: TrackItem) {
        queueManager.addToQueue(track)
    }

    fun setAutoplaySimilarContent(enabled: Boolean) {
        queueManager.setAutoplaySimilarContent(enabled)
    }

    fun moveItem(
        fromTier: QueueTier,
        fromIndex: Int,
        toTier: QueueTier,
        toIndex: Int,
    ) {
        queueManager.moveItem(fromTier, fromIndex, toTier, toIndex)
    }

    fun removeItem(tier: QueueTier, index: Int) {
        queueManager.removeItem(tier, index)
    }

    fun clearManualQueue() {
        queueManager.clearManualQueue()
    }

    fun jumpToItem(tier: QueueTier, index: Int) {
        queueManager.jumpToItem(tier, index)
    }

    override fun onCleared() {
        queueManager.release()
        super.onCleared()
    }

    class Factory(
        private val player: Player,
        private val dataSource: RelatedTrackDataSource,
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return QueueViewModel(player = player, dataSource = dataSource) as T
        }
    }
}
