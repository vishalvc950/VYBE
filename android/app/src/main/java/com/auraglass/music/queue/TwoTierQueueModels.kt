package com.auraglass.music.queue

import android.net.Uri
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import java.util.UUID

enum class QueueTier {
    MANUAL,
    CONTEXT,
    AUTOPLAY,
}

data class TrackItem(
    val id: String,
    val title: String,
    val artist: String,
    val album: String = "",
    val genre: String = "",
    val moodTags: List<String> = emptyList(),
    val tempoBpm: Int? = null,
    val language: String = "en",
    val durationMs: Long = 0L,
    val streamUrl: String = "",
    val artworkUrl: String = "",
) {
    val primaryArtistKey: String
        get() = artist.split(",", "&", "feat.", "ft.")
            .firstOrNull()
            .orEmpty()
            .trim()
            .lowercase()

    fun toMediaItem(queueEntryId: String = id): MediaItem {
        val metadata = MediaMetadata.Builder()
            .setTitle(title)
            .setArtist(artist)
            .setAlbumTitle(album)
            .setGenre(genre)
            .setArtworkUri(if (artworkUrl.isNotBlank()) Uri.parse(artworkUrl) else null)
            .build()

        return MediaItem.Builder()
            .setMediaId(queueEntryId)
            .setUri(streamUrl)
            .setMediaMetadata(metadata)
            .setTag(this)
            .build()
    }
}

data class QueuedTrack(
    val entryId: String = UUID.randomUUID().toString(),
    val track: TrackItem,
    val tier: QueueTier,
)

data class SessionSignalProfile(
    val artistWeights: Map<String, Float> = emptyMap(),
    val genreWeights: Map<String, Float> = emptyMap(),
    val moodWeights: Map<String, Float> = emptyMap(),
    val languageWeights: Map<String, Float> = emptyMap(),
    val replayedTrackIds: Set<String> = emptySet(),
    val skippedEarlyTrackIds: Set<String> = emptySet(),
)

data class TwoTierQueueUiState(
    val nowPlaying: TrackItem? = null,
    val manualQueue: List<QueuedTrack> = emptyList(),
    val contextQueue: List<QueuedTrack> = emptyList(),
    val autoplayQueue: List<QueuedTrack> = emptyList(),
    val contextSourceLabel: String = "",
    val autoplaySimilarContent: Boolean = true,
    val isReplenishingAutoplay: Boolean = false,
    val isPlaying: Boolean = false,
) {
    val totalUpcomingCount: Int
        get() = manualQueue.size + contextQueue.size + if (autoplaySimilarContent) autoplayQueue.size else 0

    val remainingUnplayedForReplenishment: Int
        get() = manualQueue.size + contextQueue.size + autoplayQueue.size
}
