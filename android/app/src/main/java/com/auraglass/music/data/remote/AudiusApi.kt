package com.auraglass.music.data.remote

import com.auraglass.music.data.model.Track
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * Audius open music API client.
 * Discovery host is resolved once, then used for trending/search/stream.
 */
class AudiusApi {
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .build()

    @Volatile
    private var host: String? = null

    private suspend fun resolveHost(): String = withContext(Dispatchers.IO) {
        host?.let { return@withContext it }
        val req = Request.Builder().url("https://api.audius.co").build()
        client.newCall(req).execute().use { res ->
            val body = res.body?.string().orEmpty()
            val json = JSONObject(body)
            val data = json.optJSONArray("data")
            val chosen = (0 until (data?.length() ?: 0)).mapNotNull { data?.optString(it) }
                .firstOrNull { it.startsWith("https://") }
                ?: "https://discoveryprovider.audius.co"
            host = chosen
            chosen
        }
    }

    private fun appParam(): String = "appName=VYBE"

    suspend fun getTrending(limit: Int = 30): List<Track> = withContext(Dispatchers.IO) {
        try {
            val h = resolveHost()
            val url = "$h/v1/tracks/trending?limit=$limit&${appParam()}"
            val req = Request.Builder().url(url).build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@withContext emptyList()
                val body = res.body?.string().orEmpty()
                parseTracks(body)
            }
        } catch (e: Exception) {
            emptyList()
        }
    }

    suspend fun search(query: String, limit: Int = 25): List<Track> = withContext(Dispatchers.IO) {
        try {
            val clean = query.trim()
            if (clean.isEmpty()) return@withContext emptyList()
            val h = resolveHost()
            val encoded = java.net.URLEncoder.encode(clean, "UTF-8")
            val url = "$h/v1/tracks/search?query=$encoded&limit=$limit&${appParam()}"
            val req = Request.Builder().url(url).build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@withContext emptyList()
                val body = res.body?.string().orEmpty()
                parseTracks(body)
            }
        } catch (e: Exception) {
            emptyList()
        }
    }

    suspend fun getStreamUrl(trackId: String): String? = withContext(Dispatchers.IO) {
        try {
            val h = resolveHost()
            "$h/v1/tracks/$trackId/stream?${appParam()}"
        } catch (e: Exception) {
            null
        }
    }

    suspend fun getArtistTracks(artistId: String, limit: Int = 30): List<Track> =
        withContext(Dispatchers.IO) {
            try {
                val h = resolveHost()
                val url = "$h/v1/users/$artistId/tracks?limit=$limit&${appParam()}"
                val req = Request.Builder().url(url).build()
                client.newCall(req).execute().use { res ->
                    if (!res.isSuccessful) return@withContext emptyList()
                    parseTracks(res.body?.string().orEmpty())
                }
            } catch (e: Exception) {
                emptyList()
            }
        }

    private fun parseTracks(body: String): List<Track> {
        return try {
            val json = JSONObject(body)
            val data = json.optJSONArray("data") ?: return emptyList()
            (0 until data.length()).mapNotNull { i ->
                val t = data.optJSONObject(i) ?: return@mapNotNull null
                mapTrack(t)
            }.filter { it.streamUrl.isNotBlank() }
        } catch (e: Exception) {
            emptyList()
        }
    }

    private fun mapTrack(t: JSONObject): Track {
        val id = t.optString("id")
        val title = t.optString("title")
        val user = t.optJSONObject("user")
        val artist = user?.optString("name") ?: "Unknown"
        val artistId = user?.optString("id") ?: ""
        val artwork = t.optJSONObject("artwork")
        val artworkUrl = artwork?.optString("1000x1000")
            ?: artwork?.optString("480x480")
            ?: artwork?.optString("150x150")
            ?: ""
        val durationMs = t.optLong("duration", 0L) * 1000L
        val genre = t.optString("genre")
        val playCount = t.optLong("play_count", 0L)
        val streamUrl = "audius://stream/$id"
        return Track(
            id = id,
            title = title,
            artist = artist,
            artistId = artistId,
            album = t.optString("album", ""),
            artworkUrl = artworkUrl,
            streamUrl = streamUrl,
            durationMs = durationMs,
            genre = genre,
            playCount = playCount,
        )
    }

    companion object {
        val instance: AudiusApi by lazy { AudiusApi() }
    }
}
