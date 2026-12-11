package com.auraglass.music.queue

import kotlin.math.abs

/**
 * Abstraction over the app's existing music API or local Room catalog so the
 * recommendation engine can fetch candidate related tracks for any seed song.
 */
interface RelatedTrackDataSource {
    suspend fun fetchRelatedCandidates(seed: TrackItem, limit: Int = 36): List<TrackItem>
}

/**
 * Scores and ranks related tracks using artist, genre, mood/tempo tags, language,
 * and dynamic session engagement signals (early skips within 15-30s vs completions/replays).
 */
class RelatedTrackRecommendationEngine {

    private var sessionSignals = SessionSignalProfile()

    fun getSessionSignals(): SessionSignalProfile = sessionSignals

    /**
     * Records session listening behavior:
     * - Skipping within the first 15s strongly deprioritizes artist, genre, and mood.
     * - Skipping between 15s and 30s moderately deprioritizes artist and genre.
     * - Completing (>= 80% or >= 120s) or replaying boosts artist, genre, mood, and language.
     */
    fun recordPlaybackOutcome(
        track: TrackItem,
        playedMs: Long,
        durationMs: Long,
        wasReplayed: Boolean = false,
    ) {
        val playedSec = playedMs / 1000f
        val completionRatio = if (durationMs > 0L) playedMs.toFloat() / durationMs.toFloat() else 0f

        val delta: Float = when {
            wasReplayed -> 1.35f
            completionRatio >= 0.80f || playedSec >= 120f -> 0.95f
            playedSec in 0.5f..15f -> -1.25f
            playedSec > 15f && playedSec <= 30f -> -0.75f
            else -> 0f
        }

        if (delta == 0f) return

        val artistKey = track.primaryArtistKey
        val genreKey = track.genre.trim().lowercase()
        val langKey = track.language.trim().lowercase()

        val nextArtists = sessionSignals.artistWeights.toMutableMap()
        if (artistKey.isNotEmpty()) {
            nextArtists[artistKey] = ((nextArtists[artistKey] ?: 0f) + delta).coerceIn(-3f, 3f)
        }

        val nextGenres = sessionSignals.genreWeights.toMutableMap()
        if (genreKey.isNotEmpty()) {
            nextGenres[genreKey] = ((nextGenres[genreKey] ?: 0f) + delta * 0.8f).coerceIn(-3f, 3f)
        }

        val nextMoods = sessionSignals.moodWeights.toMutableMap()
        track.moodTags.forEach { tag ->
            val key = tag.trim().lowercase()
            if (key.isNotEmpty()) {
                nextMoods[key] = ((nextMoods[key] ?: 0f) + delta * 0.6f).coerceIn(-3f, 3f)
            }
        }

        val nextLanguages = sessionSignals.languageWeights.toMutableMap()
        if (langKey.isNotEmpty()) {
            nextLanguages[langKey] = ((nextLanguages[langKey] ?: 0f) + delta * 0.5f).coerceIn(-2f, 2f)
        }

        sessionSignals = sessionSignals.copy(
            artistWeights = nextArtists,
            genreWeights = nextGenres,
            moodWeights = nextMoods,
            languageWeights = nextLanguages,
            replayedTrackIds = if (wasReplayed) {
                sessionSignals.replayedTrackIds + track.id
            } else {
                sessionSignals.replayedTrackIds
            },
            skippedEarlyTrackIds = if (delta < 0f) {
                sessionSignals.skippedEarlyTrackIds + track.id
            } else {
                sessionSignals.skippedEarlyTrackIds
            },
        )
    }

    /**
     * Scores candidate tracks against the current seed track and session signals,
     * filters out already played or queued tracks, and prevents back-to-back artist repetition.
     */
    fun rankRelatedTracks(
        seed: TrackItem,
        candidates: List<TrackItem>,
        excludedTrackIds: Set<String>,
        batchSize: Int = DEFAULT_BATCH_SIZE,
    ): List<TrackItem> {
        val scored = candidates
            .asSequence()
            .filter { it.id != seed.id && it.id !in excludedTrackIds }
            .distinctBy { "${it.title.trim().lowercase()}::${it.primaryArtistKey}" }
            .map { candidate -> candidate to scoreCandidate(seed, candidate) }
            .sortedByDescending { it.second }
            .map { it.first }
            .toList()

        // Diversity pass: avoid placing the exact same primary artist consecutively
        val diversified = mutableListOf<TrackItem>()
        val deferred = mutableListOf<TrackItem>()
        var lastArtist = seed.primaryArtistKey

        for (track in scored) {
            if (diversified.size >= batchSize) break
            if (track.primaryArtistKey.isNotEmpty() && track.primaryArtistKey == lastArtist) {
                deferred.add(track)
            } else {
                diversified.add(track)
                lastArtist = track.primaryArtistKey
            }
        }

        for (track in deferred) {
            if (diversified.size >= batchSize) break
            diversified.add(track)
        }

        return diversified
    }

    fun scoreCandidate(seed: TrackItem, candidate: TrackItem): Float {
        var score = 0f

        // 1. Artist affinity
        if (seed.primaryArtistKey.isNotEmpty() && candidate.primaryArtistKey == seed.primaryArtistKey) {
            score += 3.2f
        }

        // 2. Genre similarity
        val seedGenre = seed.genre.trim().lowercase()
        val candGenre = candidate.genre.trim().lowercase()
        if (seedGenre.isNotEmpty() && candGenre == seedGenre) {
            score += 2.6f
        }

        // 3. Mood tag overlap
        val seedMoods = seed.moodTags.map { it.trim().lowercase() }.toSet()
        val candMoods = candidate.moodTags.map { it.trim().lowercase() }.toSet()
        val sharedMoods = seedMoods.intersect(candMoods).size
        score += sharedMoods * 1.4f

        // 4. Tempo / BPM proximity
        if (seed.tempoBpm != null && candidate.tempoBpm != null) {
            val bpmDiff = abs(seed.tempoBpm - candidate.tempoBpm)
            score += when {
                bpmDiff <= 10 -> 1.8f
                bpmDiff <= 22 -> 0.9f
                bpmDiff >= 45 -> -0.6f
                else -> 0f
            }
        }

        // 5. Language match
        if (seed.language.equals(candidate.language, ignoreCase = true)) {
            score += 1.5f
        }

        // 6. Dynamic session weighting (early skips deprioritized, completions/replays boosted)
        score += (sessionSignals.artistWeights[candidate.primaryArtistKey] ?: 0f) * 2.2f
        score += (sessionSignals.genreWeights[candGenre] ?: 0f) * 1.4f
        candidate.moodTags.forEach { mood ->
            score += (sessionSignals.moodWeights[mood.trim().lowercase()] ?: 0f) * 0.8f
        }
        score += (sessionSignals.languageWeights[candidate.language.trim().lowercase()] ?: 0f) * 0.7f

        if (candidate.id in sessionSignals.skippedEarlyTrackIds) {
            score -= 5.0f
        }

        return score
    }

    companion object {
        const val REPLENISH_THRESHOLD = 3
        const val DEFAULT_BATCH_SIZE = 12
    }
}
