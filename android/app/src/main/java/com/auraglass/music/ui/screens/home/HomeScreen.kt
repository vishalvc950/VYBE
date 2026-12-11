package com.auraglass.music.ui.screens.home

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.auraglass.music.data.model.HomeSection
import com.auraglass.music.data.model.SectionStyle
import com.auraglass.music.data.model.Track
import com.auraglass.music.ui.components.ArtworkBox
import com.auraglass.music.ui.components.EmptyState
import com.auraglass.music.ui.components.SectionHeader
import com.auraglass.music.ui.components.TrackRow
import com.auraglass.music.ui.theme.ElectricViolet
import com.auraglass.music.ui.theme.TextSecondary

@Composable
fun HomeScreen(
    onPlayTrack: (Track, List<Track>) -> Unit,
    viewModel: HomeViewModel = viewModel(),
) {
    val state by viewModel.ui.collectAsState()

    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "Good evening",
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.Bold,
            )
            IconButton(onClick = { viewModel.refresh() }) {
                Icon(Icons.Default.Refresh, contentDescription = "Refresh")
            }
        }

        when {
            state.isLoading && state.sections.isEmpty() -> {
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center,
                ) {
                    CircularProgressIndicator(color = ElectricViolet)
                }
            }
            state.error != null && state.sections.isEmpty() -> {
                EmptyState(
                    title = "Couldn't load music",
                    subtitle = state.error ?: "",
                    modifier = Modifier.fillMaxSize(),
                )
            }
            else -> {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(bottom = 16.dp),
                ) {
                    if (state.recent.isNotEmpty()) {
                        item {
                            SectionHeader("Recently Played")
                            LazyRow(
                                contentPadding = PaddingValues(horizontal = 16.dp),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                items(state.recent.take(10), key = { "recent-${it.id}" }) { track ->
                                    Column(
                                        modifier = Modifier
                                            .width(120.dp)
                                            .clickable { onPlayTrack(track, state.recent) },
                                    ) {
                                        ArtworkBox(
                                            url = track.artworkUrl,
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .height(120.dp),
                                            corner = 10,
                                        )
                                        Spacer(modifier = Modifier.height(6.dp))
                                        Text(
                                            text = track.title,
                                            style = MaterialTheme.typography.titleSmall,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                        Text(
                                            text = track.artist,
                                            style = MaterialTheme.typography.bodySmall,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            color = TextSecondary,
                                        )
                                    }
                                }
                            }
                        }
                    }

                    items(state.sections, key = { it.title }) { section ->
                        HomeSectionItem(
                            section = section,
                            onPlayTrack = onPlayTrack,
                            onPlayAll = { tracks -> viewModel.play(tracks, 0) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun HomeSectionItem(
    section: HomeSection,
    onPlayTrack: (Track, List<Track>) -> Unit,
    onPlayAll: (List<Track>) -> Unit,
) {
    Column {
        SectionHeader(
            title = section.title,
            action = "Play all",
            onAction = { onPlayAll(section.tracks) },
        )
        when (section.style) {
            SectionStyle.CAROUSEL -> {
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(section.tracks, key = { it.id }) { track ->
                        Column(
                            modifier = Modifier
                                .width(140.dp)
                                .clickable {
                                    val idx = section.tracks.indexOfFirst { it.id == track.id }
                                    onPlayTrack(track, section.tracks)
                                },
                        ) {
                            ArtworkBox(
                                url = track.artworkUrl,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(140.dp),
                                corner = 10,
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                            Text(
                                text = track.title,
                                style = MaterialTheme.typography.titleSmall,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                text = track.artist,
                                style = MaterialTheme.typography.bodySmall,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                color = TextSecondary,
                            )
                        }
                    }
                }
            }
            SectionStyle.GRID -> {
                val rows = section.tracks.chunked(2)
                rows.forEach { pair ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 4.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        pair.forEach { track ->
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .clickable { onPlayTrack(track, section.tracks) },
                            ) {
                                ArtworkBox(
                                    url = track.artworkUrl,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(160.dp),
                                    corner = 10,
                                )
                                Spacer(modifier = Modifier.height(6.dp))
                                Text(
                                    text = track.title,
                                    style = MaterialTheme.typography.titleSmall,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = track.artist,
                                    style = MaterialTheme.typography.bodySmall,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    color = TextSecondary,
                                )
                            }
                        }
                        if (pair.size == 1) Spacer(modifier = Modifier.weight(1f))
                    }
                }
            }
            SectionStyle.LIST -> {
                section.tracks.forEachIndexed { i, track ->
                    TrackRow(
                        track = track,
                        onClick = { onPlayTrack(track, section.tracks) },
                        index = i,
                    )
                }
            }
        }
        Spacer(modifier = Modifier.height(8.dp))
    }
}



