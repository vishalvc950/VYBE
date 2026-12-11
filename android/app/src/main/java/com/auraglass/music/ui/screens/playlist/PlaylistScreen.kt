package com.auraglass.music.ui.screens.playlist

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Shuffle
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.auraglass.music.data.model.Playlist
import com.auraglass.music.data.model.Track
import com.auraglass.music.ui.components.ArtworkBox
import com.auraglass.music.ui.components.EmptyState
import com.auraglass.music.ui.components.TrackRow
import com.auraglass.music.ui.screens.library.LibraryViewModel
import com.auraglass.music.ui.theme.ElectricViolet
import com.auraglass.music.ui.theme.TextSecondary

@Composable
fun PlaylistScreen(
    playlistId: String,
    onBack: () -> Unit,
    onPlayTracks: (List<Track>, Int) -> Unit,
    libraryViewModel: LibraryViewModel = viewModel(),
) {
    var playlist by remember { mutableStateOf<Playlist?>(null) }
    var tracks by remember { mutableStateOf<List<Track>>(emptyList()) }
    var loaded by remember { mutableStateOf(false) }

    LaunchedEffect(playlistId) {
        libraryViewModel.getPlaylist(playlistId) { playlist = it }
    }

    val tracksFlow = remember(playlistId) { libraryViewModel.getPlaylistTracks(playlistId) }
    val trackList by tracksFlow.collectAsState(initial = emptyList())

    LaunchedEffect(trackList) {
        tracks = trackList
        loaded = true
    }

    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.Default.ArrowBack, contentDescription = "Back")
            }
            Text(
                text = playlist?.name ?: "Playlist",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.weight(1f),
            )
            IconButton(onClick = {
                libraryViewModel.deletePlaylist(playlistId)
                onBack()
            }) {
                Icon(Icons.Default.Delete, contentDescription = "Delete", tint = TextSecondary)
            }
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            ArtworkBox(
                url = playlist?.artworkUrl ?: "",
                modifier = Modifier.size(180.dp),
                corner = 12,
            )
            Spacer(modifier = Modifier.height(12.dp))
            Text(
                text = playlist?.name ?: "",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
            )
            if (!playlist?.description.isNullOrBlank()) {
                Text(
                    text = playlist?.description ?: "",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary,
                )
            }
            Text(
                text = "${tracks.size} songs",
                style = MaterialTheme.typography.bodySmall,
                color = TextSecondary,
            )
            Spacer(modifier = Modifier.height(16.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Button(
                    onClick = { if (tracks.isNotEmpty()) onPlayTracks(tracks, 0) },
                    colors = ButtonDefaults.buttonColors(containerColor = ElectricViolet),
                ) {
                    Icon(Icons.Default.PlayArrow, contentDescription = null)
                    Text("Play", modifier = Modifier.padding(start = 4.dp))
                }
                FilledTonalButton(
                    onClick = {
                        if (tracks.isNotEmpty()) onPlayTracks(tracks.shuffled(), 0)
                    },
                ) {
                    Icon(Icons.Default.Shuffle, contentDescription = null)
                    Text("Shuffle", modifier = Modifier.padding(start = 4.dp))
                }
            }
        }

        Spacer(modifier = Modifier.height(8.dp))

        when {
            !loaded -> {
                CircularProgressIndicator(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(32.dp),
                    color = ElectricViolet,
                )
            }
            tracks.isEmpty() -> {
                EmptyState(
                    title = "Empty playlist",
                    subtitle = "Add songs from Search or Home",
                )
            }
            else -> {
                LazyColumn(contentPadding = PaddingValues(bottom = 16.dp)) {
                    itemsIndexed(tracks) { index, track ->
                        TrackRow(
                            track = track,
                            onClick = { onPlayTracks(tracks, index) },
                            index = index,
                            trailing = {
                                IconButton(onClick = {
                                    libraryViewModel.removeFromPlaylist(playlistId, track.id)
                                }) {
                                    Icon(
                                        Icons.Default.Delete,
                                        contentDescription = "Remove",
                                        tint = TextSecondary,
                                        modifier = Modifier.size(18.dp),
                                    )
                                }
                            },
                        )
                    }
                }
            }
        }
    }
}
