package com.auraglass.music.ui.screens.library

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.auraglass.music.data.model.Playlist
import com.auraglass.music.data.model.Track
import com.auraglass.music.data.repository.MusicRepository
import com.auraglass.music.player.PlayerController
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class LibraryUiState(
    val likedTracks: List<Track> = emptyList(),
    val recentTracks: List<Track> = emptyList(),
    val playlists: List<Playlist> = emptyList(),
    val isLoading: Boolean = true,
)

class LibraryViewModel(app: Application) : AndroidViewModel(app) {
    private val repo = MusicRepository.get(app)
    private val player = PlayerController.get(app)

    private val _ui = MutableStateFlow(LibraryUiState())
    val ui: StateFlow<LibraryUiState> = _ui.asStateFlow()

    init {
        viewModelScope.launch {
            repo.getLikedTracks().collect { liked ->
                _ui.update { it.copy(likedTracks = liked, isLoading = false) }
            }
        }
        viewModelScope.launch {
            repo.getRecentTracks().collect { recent ->
                _ui.update { it.copy(recentTracks = recent) }
            }
        }
        viewModelScope.launch {
            repo.getPlaylists().collect { pl ->
                _ui.update { it.copy(playlists = pl) }
            }
        }
    }

    fun playLiked() {
        val t = _ui.value.likedTracks
        if (t.isNotEmpty()) player.playAll(t, 0)
    }

    fun playRecent() {
        val t = _ui.value.recentTracks
        if (t.isNotEmpty()) player.playAll(t, 0)
    }

    fun playTracks(tracks: List<Track>, index: Int = 0) = player.playAll(tracks, index)

    fun createPlaylist(name: String, onCreated: (String) -> Unit) {
        viewModelScope.launch {
            val id = repo.createPlaylist(name)
            onCreated(id)
        }
    }

    fun deletePlaylist(id: String) {
        viewModelScope.launch { repo.deletePlaylist(id) }
    }

    fun addToPlaylist(playlistId: String, track: Track) {
        viewModelScope.launch { repo.addTrackToPlaylist(playlistId, track) }
    }

    fun removeFromPlaylist(playlistId: String, trackId: String) {
        viewModelScope.launch { repo.removeTrackFromPlaylist(playlistId, trackId) }
    }

    fun getPlaylistTracks(id: String) = repo.getPlaylistTracks(id)

    fun getPlaylist(id: String, onResult: (Playlist?) -> Unit) {
        viewModelScope.launch { onResult(repo.getPlaylist(id)) }
    }

    fun toggleLike(track: Track) {
        viewModelScope.launch { repo.toggleLike(track) }
    }

    fun isLiked(trackId: String) = repo.isLiked(trackId)
}
