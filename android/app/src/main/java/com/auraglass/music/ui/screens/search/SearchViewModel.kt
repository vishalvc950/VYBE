package com.auraglass.music.ui.screens.search

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.auraglass.music.data.model.Track
import com.auraglass.music.data.repository.MusicRepository
import com.auraglass.music.player.PlayerController
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class SearchUiState(
    val query: String = "",
    val results: List<Track> = emptyList(),
    val isLoading: Boolean = false,
    val searched: Boolean = false,
    val error: String? = null,
)

class SearchViewModel(app: Application) : AndroidViewModel(app) {
    private val repo = MusicRepository.get(app)
    private val player = PlayerController.get(app)
    private var searchJob: Job? = null

    private val _ui = MutableStateFlow(SearchUiState())
    val ui: StateFlow<SearchUiState> = _ui.asStateFlow()

    fun onQueryChange(q: String) {
        _ui.update { it.copy(query = q) }
        searchJob?.cancel()
        if (q.isBlank()) {
            _ui.update { it.copy(results = emptyList(), searched = false, error = null) }
            return
        }
        searchJob = viewModelScope.launch {
            delay(350)
            _ui.update { it.copy(isLoading = true, error = null) }
            try {
                val results = repo.search(q)
                repo.cacheTracks(results)
                _ui.update {
                    it.copy(isLoading = false, searched = true, results = results,
                        error = if (results.isEmpty()) "No results for \"$q\"" else null)
                }
            } catch (e: Exception) {
                _ui.update { it.copy(isLoading = false, error = e.message ?: "Search failed") }
            }
        }
    }

    fun playAll() {
        val r = _ui.value.results
        if (r.isNotEmpty()) player.playAll(r, 0)
    }

    fun playTrack(track: Track) {
        val r = _ui.value.results
        val idx = r.indexOfFirst { it.id == track.id }.takeIf { it >= 0 } ?: 0
        player.playAll(r, idx)
    }
}
