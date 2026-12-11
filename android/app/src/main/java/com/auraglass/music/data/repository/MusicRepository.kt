package com.auraglass.music.data.repository

import android.content.Context
import androidx.room.Room
import com.auraglass.music.data.local.LikedTrackEntity
import com.auraglass.music.data.local.PlayHistoryEntity
import com.auraglass.music.data.local.PlaylistEntity
import com.auraglass.music.data.local.PlaylistTrackCrossRef
import com.auraglass.music.data.local.TrackEntity
import com.auraglass.music.data.local.VibeDatabase
import com.auraglass.music.data.model.HomeSection
import com.auraglass.music.data.model.Playlist
import com.auraglass.music.data.model.SectionStyle
import com.auraglass.music.data.model.Track
import com.auraglass.music.data.remote.AudiusApi
import java.util.UUID
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

class MusicRepository private constructor(context: Context) {
    private val db = Room.databaseBuilder(
        context.applicationContext,
        VibeDatabase::class.java,
        "vybe.db",
    ).fallbackToDestructiveMigration().build()

    private val api = AudiusApi.instance

    suspend fun getTrending(limit: Int = 30): List<Track> = api.getTrending(limit)

    suspend fun search(query: String, limit: Int = 25): List<Track> = api.search(query, limit)

    suspend fun getStreamUrl(trackId: String): String? = api.getStreamUrl(trackId)

    suspend fun getArtistTracks(artistId: String): List<Track> = api.getArtistTracks(artistId)

    suspend fun buildHomeSections(): List<HomeSection> {
        val trending = getTrending(30)
        if (trending.isEmpty()) return emptyList()
        val sections = mutableListOf<HomeSection>()
        sections += HomeSection("Trending Now", trending.take(10), SectionStyle.CAROUSEL)
        val byGenre = trending.groupBy { it.genre.ifBlank { "Other" } }
        byGenre.entries.sortedByDescending { it.value.size }.take(4).forEach { (genre, tracks) ->
            if (tracks.size >= 3) {
                sections += HomeSection(genre, tracks.take(10), SectionStyle.GRID)
            }
        }
        val byArtist = trending.groupBy { it.artist }
        val popularArtists = byArtist.entries.sortedByDescending { it.value.size }
            .filter { it.value.size >= 2 }.take(3)
        popularArtists.forEach { (artist, tracks) ->
            sections += HomeSection("More by $artist", tracks.take(8), SectionStyle.LIST)
        }
        if (sections.none { it.title == "Fresh Finds" }) {
            sections += HomeSection("Fresh Finds", trending.shuffled().take(10), SectionStyle.CAROUSEL)
        }
        return sections
    }

    suspend fun toggleLike(track: Track): Boolean {
        db.trackDao().upsert(TrackEntity.from(track))
        val liked = db.likedDao().isLiked(track.id)
        if (liked) db.likedDao().unlike(track.id) else db.likedDao().like(LikedTrackEntity(trackId = track.id))
        return !liked
    }

    fun isLiked(trackId: String): Flow<Boolean> = db.likedDao().isLikedFlow(trackId)

    fun getLikedTracks(): Flow<List<Track>> =
        db.likedDao().getLikedTracks().map { list -> list.map { it.toTrack() } }

    suspend fun recordPlay(track: Track) {
        db.trackDao().upsert(TrackEntity.from(track))
        db.historyDao().record(PlayHistoryEntity(trackId = track.id))
    }

    fun getRecentTracks(): Flow<List<Track>> =
        db.historyDao().getRecentTracks().map { list -> list.map { it.toTrack() } }

    suspend fun clearHistory() = db.historyDao().clear()

    fun getPlaylists(): Flow<List<Playlist>> =
        db.playlistDao().getAllPlaylists().map { list ->
            list.map { p ->
                Playlist(id = p.id, name = p.name, description = p.description, artworkUrl = p.artworkUrl)
            }
        }

    suspend fun createPlaylist(name: String, description: String = ""): String {
        val id = UUID.randomUUID().toString()
        db.playlistDao().upsertPlaylist(
            PlaylistEntity(id = id, name = name, description = description, artworkUrl = "")
        )
        return id
    }

    suspend fun deletePlaylist(id: String) {
        db.playlistDao().clearPlaylist(id)
        db.playlistDao().deletePlaylist(id)
    }

    suspend fun addTrackToPlaylist(playlistId: String, track: Track) {
        db.trackDao().upsert(TrackEntity.from(track))
        val tracks = db.playlistDao().getPlaylistTracks(playlistId).first()
        val nextPos = tracks.size
        db.playlistDao().addTrack(
            PlaylistTrackCrossRef(playlistId = playlistId, trackId = track.id, position = nextPos)
        )
    }

    suspend fun removeTrackFromPlaylist(playlistId: String, trackId: String) {
        db.playlistDao().removeTrack(playlistId, trackId)
    }

    fun getPlaylistTracks(playlistId: String): Flow<List<Track>> =
        db.playlistDao().getPlaylistTracks(playlistId).map { list -> list.map { it.toTrack() } }

    suspend fun getPlaylist(id: String): Playlist? {
        val p = db.playlistDao().getPlaylist(id) ?: return null
        return Playlist(id = p.id, name = p.name, description = p.description, artworkUrl = p.artworkUrl)
    }

    suspend fun cacheTracks(tracks: List<Track>) {
        db.trackDao().upsertAll(tracks.map { TrackEntity.from(it) })
    }

    companion object {
        @Volatile
        private var instance: MusicRepository? = null

        fun get(context: Context): MusicRepository =
            instance ?: synchronized(this) {
                instance ?: MusicRepository(context).also { instance = it }
            }
    }
}


