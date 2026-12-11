package com.auraglass.music.ui.screens.home

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.auraglass.music.data.model.HomeSection
import com.auraglass.music.data.model.Track
import com.auraglass.music.data.repository.MusicRepository
import com.auraglass.music.player.PlayerController
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class HomeUiState(
    val isLoading: Boolean = true,
    val sections: List<HomeSection> = emptyList(),
    val error: String? = null,
    val recent: List<Track> = emptyList(),
    val liked: List<Track> = emptyList(),
)

class HomeViewModel(app: Application) : AndroidViewModel(app) {
    private val repo = MusicRepository.get(app)
    private val player = PlayerController.get(app)

    private val _ui = MutableStateFlow(HomeUiState())
    val ui: StateFlow<HomeUiState> = _ui.asStateFlow()

    init {
        refresh()
        viewModelScope.launch {
            repo.getRecentTracks().collect { recent ->
                _ui.update { it.copy(recent = recent) }
            }
        }
        viewModelScope.launch {
            repo.getLikedTracks().collect { liked ->
                _ui.update { it.copy(liked = liked) }
            }
        }
    }

    fun refresh() {
        viewModelScope.launch {
            _ui.update { it.copy(isLoading = true, error = null) }
            try {
                val sections = repo.buildHomeSections()
                if (sections.isEmpty()) {
                    _ui.update { it.copy(isLoading = false, error = "No tracks found. Check your connection.") }
                } else {
                    val all = sections.flatMap { it.tracks }.distinctBy { it.id }
                    repo.cacheTracks(all)
                    _ui.update { it.copy(isLoading = false, sections = sections) }
                }
            } catch (e: Exception) {
                _ui.update { it.copy(isLoading = false, error = e.message ?: "Failed to load") }
            }
        }
    }

    fun play(tracks: List<Track>, index: Int = 0) = player.playAll(tracks, index)
    fun playTrack(track: Track, queue: List<Track>) {
        val idx = queue.indexOfFirst { it.id == track.id }.takeIf { it >= 0 } ?: 0
        player.playAll(queue, idx)
    }
}
