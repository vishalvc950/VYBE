package com.auraglass.music.ui.screens.player

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.auraglass.music.data.model.Track
import com.auraglass.music.data.repository.MusicRepository
import com.auraglass.music.player.PlayerController
import com.auraglass.music.player.PlayerState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class PlayerUiState(
    val player: PlayerState = PlayerState(),
    val isLiked: Boolean = false,
    val showQueue: Boolean = false,
)

class PlayerViewModel(app: Application) : AndroidViewModel(app) {
    private val repo = MusicRepository.get(app)
    val player = PlayerController.get(app)

    private val _ui = MutableStateFlow(PlayerUiState())
    val ui: StateFlow<PlayerUiState> = _ui.asStateFlow()

    init {
        viewModelScope.launch {
            player.state.collect { ps ->
                _ui.update { it.copy(player = ps) }
                val trackId = ps.currentTrack?.id
                if (trackId != null) {
                    repo.isLiked(trackId).collect { liked ->
                        _ui.update { it.copy(isLiked = liked) }
                    }
                } else {
                    _ui.update { it.copy(isLiked = false) }
                }
            }
        }
    }

    fun togglePlayPause() = player.togglePlayPause()
    fun next() = player.next()
    fun previous() = player.previous()
    fun seekTo(ms: Long) = player.seekTo(ms)
    fun toggleShuffle() = player.toggleShuffle()
    fun cycleRepeat() = player.cycleRepeatMode()

    fun toggleLike() {
        val track = _ui.value.player.currentTrack ?: return
        viewModelScope.launch { repo.toggleLike(track) }
    }

    fun toggleQueue() {
        _ui.update { it.copy(showQueue = !it.showQueue) }
    }

    fun playNext(track: Track) = player.playNext(track)
    fun addToQueue(track: Track) = player.addToQueue(track)
    fun removeFromQueue(index: Int) = player.removeFromQueue(index)
    fun jumpToQueue(index: Int) = player.jumpToQueueIndex(index)

    fun addCurrentToPlaylist(playlistId: String) {
        val track = _ui.value.player.currentTrack ?: return
        viewModelScope.launch { repo.addTrackToPlaylist(playlistId, track) }
    }
}
