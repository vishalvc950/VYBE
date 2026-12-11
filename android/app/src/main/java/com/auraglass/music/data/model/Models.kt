package com.auraglass.music.data.model

import android.os.Parcelable
import kotlinx.parcelize.Parcelize

@Parcelize
data class Track(
    val id: String,
    val title: String,
    val artist: String,
    val artistId: String = "",
    val album: String = "",
    val artworkUrl: String = "",
    val streamUrl: String = "",
    val durationMs: Long = 0L,
    val genre: String = "",
    val moodTags: List<String> = emptyList(),
    val language: String = "en",
    val playCount: Long = 0L,
) : Parcelable {
    val durationSeconds: Long get() = durationMs / 1000

    fun formatDuration(): String {
        val totalSec = durationSeconds
        if (totalSec <= 0) return "0:00"
        val m = totalSec / 60
        val s = totalSec % 60
        return "%d:%02d".format(m, s)
    }
}

data class Artist(
    val id: String,
    val name: String,
    val artworkUrl: String = "",
    val trackCount: Int = 0,
)

data class Playlist(
    val id: String,
    val name: String,
    val description: String = "",
    val artworkUrl: String = "",
    val tracks: List<Track> = emptyList(),
    val createdAt: Long = System.currentTimeMillis(),
)

data class HomeSection(
    val title: String,
    val tracks: List<Track>,
    val style: SectionStyle = SectionStyle.GRID,
)

enum class SectionStyle { GRID, LIST, CAROUSEL }
