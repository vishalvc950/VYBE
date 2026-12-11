import {
  INITIAL_TRACKS,
  Track,
  deduplicateTracks,
  getCanonicalSongTitleKey,
  normalizeSearchText,
} from './musicLogic';
import {
  ArrangementStyle,
  CandidateSourceType,
  CanonicalMood,
  GenreHierarchyNode,
  NormalizedTrackIdentity,
  UserTasteProfile,
  computeArtistAffinity,
  computeGenreAndStyleSimilarity,
  computeMoodSimilarity,
  computeTempoAndEnergySimilarity,
  computeVocalAndArrangementSimilarity,
  doTracksShareAnyArtist,
  extractNormalizedTrackIdentity,
  filterRadioCandidate,
  generateRadio,
  isSameRecording,
} from './radioEngine';

// ============================================================================
// SECTION 3 — USER LISTENING BEHAVIOR TRACKING SYSTEM
// ============================================================================

export type ListeningEventType =
  | 'song_started'
  | 'song_completed'
  | 'song_skipped'
  | 'song_replayed'
  | 'song_paused'
  | 'song_resumed'
  | 'favorite_added'
  | 'favorite_removed'
  | 'disliked_added'
  | 'disliked_removed'
  | 'playlist_track_added'
  | 'playlist_track_removed'
  | 'played_from_search'
  | 'played_from_album'
  | 'played_from_artist'
  | 'played_from_recommendation'
  | 'played_from_radio'
  | 'played_from_recently_played'
  | 'played_from_queue'
  | 'recommendation_impression';

export type PlaybackSourceType =
  | 'search'
  | 'album'
  | 'artist_page'
  | 'recommendation'
  | 'song_radio'
  | 'recently_played'
  | 'playlist'
  | 'queue'
  | 'chart'
  | 'autoplay'
  | 'unknown';

export type TimeOfDayBucket = 'morning' | 'afternoon' | 'evening' | 'late_night';

export interface ListeningEventInput {
  userId?: string;
  sessionId: string;
  eventType: ListeningEventType;
  track: Track;
  timestampMs?: number;
  playbackDurationSec?: number;
  totalDurationSec?: number;
  source?: PlaybackSourceType;
  previousTrackId?: string | null;
  nextTrackId?: string | null;
  isManualSkip?: boolean;
  isReplay?: boolean;
  isNetworkOrCrashInterruption?: boolean;
  explicitFeedback?: 'liked' | 'disliked' | null;
}

export interface ListeningEventRecord {
  eventId: string;
  userId: string;
  sessionId: string;
  eventType: ListeningEventType;
  trackId: string;
  canonicalFingerprint: string;
  artistId: string;
  primaryArtistNorm: string;
  subgenre: GenreHierarchyNode;
  genreFamily: NormalizedTrackIdentity['genreFamily'];
  language: string | null;
  moods: CanonicalMood[];
  arrangementStyle: ArrangementStyle;
  timestampMs: number;
  timeOfDay: TimeOfDayBucket;
  dayOfWeek: number; // 0 (Sun) .. 6 (Sat)
  playbackDurationSec: number;
  totalDurationSec: number;
  listenRatio: number; // 0.0 .. 1.0
  source: PlaybackSourceType;
  previousTrackId: string | null;
  nextTrackId: string | null;
  isManualSkip: boolean;
  isReplay: boolean;
  isCompleted: boolean;
  isNetworkOrCrashInterruption: boolean;
  engagementWeight: number; // [-1.0 .. +1.0]
}

export interface EngagementEvaluation {
  listenRatio: number;
  isCompleted: boolean;
  isFastSkip: boolean;
  isPreviewOnly: boolean;
  isInterrupted: boolean;
  engagementWeight: number; // [-1.0 .. +1.0]
  classification:
    | 'strong_positive'
    | 'moderate_positive'
    | 'neutral_preview'
    | 'interrupted_ignored'
    | 'mild_negative'
    | 'strong_negative';
}

/**
 * Creates a stable, provider-independent normalized metadata fingerprint for a track
 * using base song title + normalized primary artist + variant type + duration bucket.
 * Never relies on song title alone.
 */
export function createNormalizedTrackFingerprint(track: Track): string {
  const identity = extractNormalizedTrackIdentity(track);
  const titleKey = identity.baseSongTitle || identity.normalizedTitle || normalizeSearchText(track.title);
  const artistKey = normalizeSearchText(identity.primaryArtist || track.artist);
  const durBucket = track.durationSeconds > 0 ? Math.round(track.durationSeconds / 5) * 5 : 0;
  return `fp:${titleKey}::${artistKey}::${identity.variantType}::${durBucket}`;
}

/**
 * Classifies time of day into 4 natural listening buckets based on local hour (0..23).
 */
export function getTimeOfDayBucket(timestampMs: number = Date.now()): TimeOfDayBucket {
  const hour = new Date(timestampMs).getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'late_night';
}

/**
 * Evaluates a playback or interaction event and computes a calibrated engagement weight in [-1.0, +1.0].
 * - Protects against network errors / crashes so interrupted streams are never penalized as skips.
 * - Distinguishes brief search/queue previews from genuine negative skips.
 * - Rewards high completion (>= 75%), replays, explicit likes, playlist additions, and intentional search-then-listen.
 */
export function evaluateListeningEngagement(input: ListeningEventInput): EngagementEvaluation {
  const totalSec = Math.max(
    1,
    Number(input.totalDurationSec ?? input.track?.durationSeconds) || 180
  );
  const playedSec = Math.max(0, Number(input.playbackDurationSec) || 0);
  const listenRatio = Math.min(1, Math.max(0, playedSec / totalSec));

  if (input.isNetworkOrCrashInterruption) {
    return {
      listenRatio,
      isCompleted: false,
      isFastSkip: false,
      isPreviewOnly: false,
      isInterrupted: true,
      engagementWeight: 0,
      classification: 'interrupted_ignored',
    };
  }

  switch (input.eventType) {
    case 'disliked_added':
      return {
        listenRatio,
        isCompleted: false,
        isFastSkip: false,
        isPreviewOnly: false,
        isInterrupted: false,
        engagementWeight: -1.0,
        classification: 'strong_negative',
      };
    case 'favorite_added':
      return {
        listenRatio,
        isCompleted: false,
        isFastSkip: false,
        isPreviewOnly: false,
        isInterrupted: false,
        engagementWeight: 0.95,
        classification: 'strong_positive',
      };
    case 'favorite_removed':
      return {
        listenRatio,
        isCompleted: false,
        isFastSkip: false,
        isPreviewOnly: false,
        isInterrupted: false,
        engagementWeight: -0.25,
        classification: 'mild_negative',
      };
    case 'playlist_track_added':
      return {
        listenRatio,
        isCompleted: false,
        isFastSkip: false,
        isPreviewOnly: false,
        isInterrupted: false,
        engagementWeight: 0.85,
        classification: 'strong_positive',
      };
    case 'playlist_track_removed':
      return {
        listenRatio,
        isCompleted: false,
        isFastSkip: false,
        isPreviewOnly: false,
        isInterrupted: false,
        engagementWeight: -0.15,
        classification: 'mild_negative',
      };
    case 'song_replayed':
      return {
        listenRatio: Math.max(listenRatio, 0.9),
        isCompleted: true,
        isFastSkip: false,
        isPreviewOnly: false,
        isInterrupted: false,
        engagementWeight: 0.9,
        classification: 'strong_positive',
      };
    case 'song_completed': {
      const intentionalBonus = input.source === 'search' ? 0.1 : 0;
      const weight = Math.min(1, (listenRatio >= 0.85 ? 0.82 : 0.68) + intentionalBonus);
      return {
        listenRatio: Math.max(listenRatio, 0.85),
        isCompleted: true,
        isFastSkip: false,
        isPreviewOnly: false,
        isInterrupted: false,
        engagementWeight: weight,
        classification: 'strong_positive',
      };
    }
    case 'song_skipped': {
      // If user listened to >= 65% before pressing Next, treat it as a positive partial listen, not a negative skip!
      if (listenRatio >= 0.65 || playedSec >= 90) {
        return {
          listenRatio,
          isCompleted: listenRatio >= 0.8,
          isFastSkip: false,
          isPreviewOnly: false,
          isInterrupted: false,
          engagementWeight: 0.45,
          classification: 'moderate_positive',
        };
      }
      // If user listened to >= 30s (or >= 30% of a short track), treat as neutral/mild preview
      if (listenRatio >= 0.30 || playedSec >= 30) {
        return {
          listenRatio,
          isCompleted: false,
          isFastSkip: false,
          isPreviewOnly: true,
          isInterrupted: false,
          engagementWeight: 0.05,
          classification: 'neutral_preview',
        };
      }
      // Very brief (< 4s) tap while rapidly browsing search results is a preview, not a strong dislike
      if (input.source === 'search' && playedSec < 4) {
        return {
          listenRatio,
          isCompleted: false,
          isFastSkip: false,
          isPreviewOnly: true,
          isInterrupted: false,
          engagementWeight: -0.08,
          classification: 'neutral_preview',
        };
      }
      // Genuine early skip within the first 15–30 seconds: deprioritize artist/genre in session
      return {
        listenRatio,
        isCompleted: false,
        isFastSkip: true,
        isPreviewOnly: false,
        isInterrupted: false,
        engagementWeight: playedSec < 15 ? -0.45 : -0.3,
        classification: 'mild_negative',
      };
    }
    case 'played_from_search':
      return {
        listenRatio,
        isCompleted: false,
        isFastSkip: false,
        isPreviewOnly: false,
        isInterrupted: false,
        engagementWeight: 0.35,
        classification: 'moderate_positive',
      };
    default:
      return {
        listenRatio,
        isCompleted: false,
        isFastSkip: false,
        isPreviewOnly: true,
        isInterrupted: false,
        engagementWeight: 0.1,
        classification: 'neutral_preview',
      };
  }
}

// ============================================================================
// SECTION 4 — DYNAMIC USER MUSIC TASTE PROFILE
// ============================================================================

export interface ArtistAffinityStats {
  artistName: string;
  normalizedName: string;
  affinityScore: number; // [-100 .. +100]
  completedPlays: number;
  partialPlays: number;
  fastSkips: number;
  replays: number;
  favoriteCount: number;
  playlistAddCount: number;
  totalListenSeconds: number;
  lastPlayedAtMs: number;
}

export interface GenreAffinityStats {
  subgenre: GenreHierarchyNode;
  genreFamily: NormalizedTrackIdentity['genreFamily'];
  affinityScore: number; // [-100 .. +100]
  completedPlays: number;
  fastSkips: number;
  totalListenSeconds: number;
  lastPlayedAtMs: number;
}

export interface LanguageAffinityStats {
  language: string;
  affinityScore: number; // [-100 .. +100]
  completedPlays: number;
  fastSkips: number;
  lastPlayedAtMs: number;
}

export interface TimeOfDayTastePattern {
  bucket: TimeOfDayBucket;
  subgenreCounts: Record<string, number>;
  moodCounts: Record<string, number>;
  sampleCount: number;
}

export interface SessionTrackSignal {
  trackId: string;
  canonicalFingerprint: string;
  title: string;
  primaryArtistNorm: string;
  subgenre: GenreHierarchyNode;
  genreFamily: NormalizedTrackIdentity['genreFamily'];
  language: string | null;
  moods: CanonicalMood[];
  arrangementStyle: ArrangementStyle;
  source: PlaybackSourceType;
  engagementWeight: number;
  timestampMs: number;
}

export interface DynamicUserTasteProfile {
  userId: string;
  personalizationEnabled: boolean;
  createdAtMs: number;
  updatedAtMs: number;
  totalMeaningfulEvents: number;
  // Explicit feedback sets
  likedTrackIds: Set<string>;
  dislikedTrackIds: Set<string>;
  playlistTrackIds: Set<string>;
  // Track-level engagement counters
  completedPlayCounts: Map<string, number>;
  fastSkipCounts: Map<string, number>;
  replayCounts: Map<string, number>;
  trackLastPlayedAt: Map<string, number>;
  // Multi-dimensional affinities
  artistAffinities: Map<string, ArtistAffinityStats>;
  genreAffinities: Map<GenreHierarchyNode, GenreAffinityStats>;
  languageAffinities: Map<string, LanguageAffinityStats>;
  moodAffinities: Map<CanonicalMood, number>; // [-100 .. +100]
  arrangementAffinities: Map<ArrangementStyle, number>; // [-100 .. +100]
  timeOfDayPatterns: Record<TimeOfDayBucket, TimeOfDayTastePattern>;
  // Short-term session context (kept separate from long-term taste!)
  sessionSignals: SessionTrackSignal[];
  recentHistoryWindow: string[]; // Last 50 distinct trackIds/fingerprints
  // Discovery vs Familiarity balance (0 = pure familiarity, 1 = pure discovery; default 0.35)
  discoveryRatio: number;
  // Deduplication state to ignore duplicate player callbacks
  lastEventDedupeKey: string | null;
  lastEventTimestampMs: number;
  recentEvents: ListeningEventRecord[];
}

export function createDynamicUserTasteProfile(
  userId = 'default-user',
  initialLikedIds: Iterable<string> = [],
  personalizationEnabled = true
): DynamicUserTasteProfile {
  const now = Date.now();
  const makeTimeBucket = (bucket: TimeOfDayBucket): TimeOfDayTastePattern => ({
    bucket,
    subgenreCounts: {},
    moodCounts: {},
    sampleCount: 0,
  });

  return {
    userId,
    personalizationEnabled,
    createdAtMs: now,
    updatedAtMs: now,
    totalMeaningfulEvents: 0,
    likedTrackIds: new Set(initialLikedIds),
    dislikedTrackIds: new Set(),
    playlistTrackIds: new Set(),
    completedPlayCounts: new Map(),
    fastSkipCounts: new Map(),
    replayCounts: new Map(),
    trackLastPlayedAt: new Map(),
    artistAffinities: new Map(),
    genreAffinities: new Map(),
    languageAffinities: new Map(),
    moodAffinities: new Map(),
    arrangementAffinities: new Map(),
    timeOfDayPatterns: {
      morning: makeTimeBucket('morning'),
      afternoon: makeTimeBucket('afternoon'),
      evening: makeTimeBucket('evening'),
      late_night: makeTimeBucket('late_night'),
    },
    sessionSignals: [],
    recentHistoryWindow: [],
    discoveryRatio: 0.35,
    lastEventDedupeKey: null,
    lastEventTimestampMs: 0,
    recentEvents: [],
  };
}

/**
 * Converts a `DynamicUserTasteProfile` into the legacy `UserTasteProfile` interface
 * consumed by `radioEngine.ts` so both engines stay 100% interoperable.
 */
export function toRadioUserTasteProfile(profile: DynamicUserTasteProfile): UserTasteProfile {
  const artistPlayCounts = new Map<string, number>();
  const artistSkipCounts = new Map<string, number>();
  const preferredLanguages = new Set<string>();

  for (const [normArtist, stats] of profile.artistAffinities.entries()) {
    if (stats.completedPlays > 0 || stats.favoriteCount > 0) {
      artistPlayCounts.set(
        normArtist,
        stats.completedPlays + stats.favoriteCount * 2 + stats.replays
      );
    }
    if (stats.fastSkips > 0) {
      artistSkipCounts.set(normArtist, stats.fastSkips);
    }
  }

  for (const [lang, stats] of profile.languageAffinities.entries()) {
    if (stats.affinityScore >= 15 || stats.completedPlays >= 1) {
      preferredLanguages.add(lang);
    }
  }

  return {
    likedTrackIds: new Set(profile.likedTrackIds),
    dislikedTrackIds: new Set(profile.dislikedTrackIds),
    fastSkipCounts: new Map(profile.fastSkipCounts),
    completedPlayCounts: new Map(profile.completedPlayCounts),
    artistPlayCounts,
    artistSkipCounts,
    preferredLanguages,
  };
}

/**
 * Computes exponential time-decay factor for an event or affinity timestamp.
 * Half-life defaults to 21 days so long-term preferences decay gradually without vanishing overnight.
 */
export function computeTimeDecayFactor(
  eventTimestampMs: number,
  nowMs: number = Date.now(),
  halfLifeDays = 21
): number {
  const ageMs = Math.max(0, nowMs - eventTimestampMs);
  const ageDays = ageMs / (1000 * 60 * 60 * 24);
  const lambda = Math.LN2 / Math.max(1, halfLifeDays);
  return Math.exp(-lambda * ageDays);
}

/**
 * Records a listening or feedback event into `DynamicUserTasteProfile` with:
 * - Strict callback deduplication (ignores duplicate callbacks within 1.5s for the same track & eventType)
 * - Accurate engagement classification (completion vs preview vs fast-skip vs crash interruption)
 * - Separate updates for short-term `sessionSignals` vs. long-term `artistAffinities` / `genreAffinities`
 * - Bounded negative signals so a single skip never permanently suppresses an artist or genre
 */
export function recordListeningBehaviorEvent(
  profile: DynamicUserTasteProfile,
  input: ListeningEventInput
): ListeningEventRecord | null {
  if (!input.track || !input.track.id) return null;
  const nowMs = input.timestampMs ?? Date.now();

  // Deduplicate rapid duplicate callbacks from HTMLAudioElement
  const dedupeKey = `${input.eventType}::${input.track.id}::${input.sessionId}`;
  if (
    profile.lastEventDedupeKey === dedupeKey &&
    Math.abs(nowMs - profile.lastEventTimestampMs) < 1500 &&
    input.eventType !== 'song_replayed'
  ) {
    return null;
  }
  profile.lastEventDedupeKey = dedupeKey;
  profile.lastEventTimestampMs = nowMs;

  const identity = extractNormalizedTrackIdentity(input.track);
  const evaluation = evaluateListeningEngagement(input);
  const canonicalFp = createNormalizedTrackFingerprint(input.track);
  const primaryArtistNorm = normalizeSearchText(identity.primaryArtist);
  const timeOfDay = getTimeOfDayBucket(nowMs);
  const dayOfWeek = new Date(nowMs).getDay();
  const source: PlaybackSourceType = input.source || 'unknown';

  const record: ListeningEventRecord = {
    eventId: `evt:${nowMs}:${Math.random().toString(36).slice(2, 8)}`,
    userId: profile.userId,
    sessionId: input.sessionId,
    eventType: input.eventType,
    trackId: input.track.id,
    canonicalFingerprint: canonicalFp,
    artistId: input.track.artistId || `artist:${primaryArtistNorm}`,
    primaryArtistNorm,
    subgenre: identity.subgenre,
    genreFamily: identity.genreFamily,
    language: identity.language,
    moods: identity.moods,
    arrangementStyle: identity.arrangementStyle,
    timestampMs: nowMs,
    timeOfDay,
    dayOfWeek,
    playbackDurationSec: Math.max(0, Number(input.playbackDurationSec) || 0),
    totalDurationSec: Math.max(1, Number(input.totalDurationSec ?? input.track.durationSeconds) || 180),
    listenRatio: evaluation.listenRatio,
    source,
    previousTrackId: input.previousTrackId ?? null,
    nextTrackId: input.nextTrackId ?? null,
    isManualSkip: Boolean(input.isManualSkip),
    isReplay: Boolean(input.isReplay || input.eventType === 'song_replayed'),
    isCompleted: evaluation.isCompleted,
    isNetworkOrCrashInterruption: evaluation.isInterrupted,
    engagementWeight: evaluation.engagementWeight,
  };

  profile.recentEvents = [record, ...profile.recentEvents].slice(0, 200);
  profile.updatedAtMs = nowMs;

  // If personalization is disabled by user privacy setting or stream was interrupted by crash/network, stop here
  if (!profile.personalizationEnabled || evaluation.isInterrupted) {
    return record;
  }

  // Handle explicit feedback sets
  if (input.eventType === 'favorite_added') {
    profile.likedTrackIds.add(input.track.id);
    profile.dislikedTrackIds.delete(input.track.id);
  } else if (input.eventType === 'favorite_removed') {
    profile.likedTrackIds.delete(input.track.id);
  } else if (input.eventType === 'disliked_added') {
    profile.dislikedTrackIds.add(input.track.id);
    profile.likedTrackIds.delete(input.track.id);
  } else if (input.eventType === 'disliked_removed') {
    profile.dislikedTrackIds.delete(input.track.id);
  } else if (input.eventType === 'playlist_track_added') {
    profile.playlistTrackIds.add(input.track.id);
  } else if (input.eventType === 'playlist_track_removed') {
    profile.playlistTrackIds.delete(input.track.id);
  }

  // Ignore pure impression or pause/resume events for taste profile mutation
  if (
    input.eventType === 'recommendation_impression' ||
    input.eventType === 'song_paused' ||
    input.eventType === 'song_resumed'
  ) {
    return record;
  }

  // Track recent history window (up to 50 distinct tracks) when a song is actually played or completed
  if (
    input.eventType === 'song_started' ||
    input.eventType === 'song_completed' ||
    input.eventType === 'song_replayed' ||
    input.eventType === 'played_from_search'
  ) {
    profile.trackLastPlayedAt.set(input.track.id, nowMs);
    profile.recentHistoryWindow = [
      input.track.id,
      ...profile.recentHistoryWindow.filter((id) => id !== input.track.id),
    ].slice(0, 50);
  }

  // Update short-term session context whenever user intentionally starts a track from search, radio, or completes a track
  if (
    input.eventType === 'played_from_search' ||
    input.eventType === 'song_completed' ||
    input.eventType === 'song_replayed' ||
    (input.eventType === 'song_started' && source === 'search') ||
    (input.eventType === 'song_skipped' && evaluation.isFastSkip)
  ) {
    profile.sessionSignals = [
      {
        trackId: input.track.id,
        canonicalFingerprint: canonicalFp,
        title: input.track.title,
        primaryArtistNorm,
        subgenre: identity.subgenre,
        genreFamily: identity.genreFamily,
        language: identity.language,
        moods: identity.moods,
        arrangementStyle: identity.arrangementStyle,
        source,
        engagementWeight:
          input.eventType === 'song_started' && source === 'search'
            ? 0.45
            : evaluation.engagementWeight,
        timestampMs: nowMs,
      },
      ...profile.sessionSignals,
    ].slice(0, 12);
  }

  // Do not inflate long-term artist/genre completion counts on a bare `song_started` event!
  // Wait for completion, replay, skip, favorite, playlist addition, or intentional search play.
  if (input.eventType === 'song_started') {
    return record;
  }

  profile.totalMeaningfulEvents += 1;

  // Update track-level counters
  if (evaluation.isCompleted) {
    profile.completedPlayCounts.set(
      input.track.id,
      (profile.completedPlayCounts.get(input.track.id) || 0) + 1
    );
  }
  if (input.eventType === 'song_replayed' || input.isReplay) {
    profile.replayCounts.set(
      input.track.id,
      (profile.replayCounts.get(input.track.id) || 0) + 1
    );
  }
  if (evaluation.isFastSkip) {
    profile.fastSkipCounts.set(
      input.track.id,
      (profile.fastSkipCounts.get(input.track.id) || 0) + 1
    );
  }

  // 1. Update Artist Affinity (for primary artist + featured artists with scaled weight)
  const creditedArtists =
    identity.artists.length > 0 ? identity.artists.slice(0, 3) : [identity.primaryArtist];
  creditedArtists.forEach((artistName, idx) => {
    const normArtist = normalizeSearchText(artistName);
    if (!normArtist || normArtist.length < 2) return;
    const roleMultiplier = idx === 0 ? 1.0 : 0.55;
    const existing: ArtistAffinityStats = profile.artistAffinities.get(normArtist) || {
      artistName,
      normalizedName: normArtist,
      affinityScore: 0,
      completedPlays: 0,
      partialPlays: 0,
      fastSkips: 0,
      replays: 0,
      favoriteCount: 0,
      playlistAddCount: 0,
      totalListenSeconds: 0,
      lastPlayedAtMs: nowMs,
    };

    if (evaluation.isCompleted) existing.completedPlays += 1;
    else if (evaluation.engagementWeight > 0) existing.partialPlays += 1;
    if (evaluation.isFastSkip) existing.fastSkips += 1;
    if (input.eventType === 'song_replayed' || input.isReplay) existing.replays += 1;
    if (input.eventType === 'favorite_added') existing.favoriteCount += 1;
    if (input.eventType === 'playlist_track_added') existing.playlistAddCount += 1;
    existing.totalListenSeconds += record.playbackDurationSec;
    existing.lastPlayedAtMs = nowMs;

    // Bounded delta so a single skip (-8 pts) never permanently wipes out a liked/listened artist
    let delta = evaluation.engagementWeight * 18 * roleMultiplier;
    if (evaluation.isFastSkip && existing.completedPlays >= 2) {
      delta = Math.max(-8, delta);
    }
    existing.affinityScore = Math.max(
      -85,
      Math.min(100, Math.round((existing.affinityScore * 0.92 + delta) * 10) / 10)
    );
    profile.artistAffinities.set(normArtist, existing);
  });

  // 2. Update Genre / Subgenre Affinity (distinguishing short-term search exploration from long-term preference)
  if (identity.subgenre !== 'unknown') {
    const existingGenre: GenreAffinityStats = profile.genreAffinities.get(identity.subgenre) || {
      subgenre: identity.subgenre,
      genreFamily: identity.genreFamily,
      affinityScore: 0,
      completedPlays: 0,
      fastSkips: 0,
      totalListenSeconds: 0,
      lastPlayedAtMs: nowMs,
    };

    if (evaluation.isCompleted) existingGenre.completedPlays += 1;
    if (evaluation.isFastSkip) existingGenre.fastSkips += 1;
    existingGenre.totalListenSeconds += record.playbackDurationSec;
    existingGenre.lastPlayedAtMs = nowMs;

    // Long-term genre affinity updates more gradually on single search plays (+6) vs completions (+14)
    const genreScale = input.eventType === 'played_from_search' ? 10 : 16;
    const genreDelta = evaluation.engagementWeight * genreScale;
    existingGenre.affinityScore = Math.max(
      -75,
      Math.min(100, Math.round((existingGenre.affinityScore * 0.94 + genreDelta) * 10) / 10)
    );
    profile.genreAffinities.set(identity.subgenre, existingGenre);
  }

  // 3. Update Language Preference (only from verified or high-confidence inferred language)
  if (identity.language && identity.languageConfidence !== 'unknown') {
    const lang = identity.language;
    const existingLang: LanguageAffinityStats = profile.languageAffinities.get(lang) || {
      language: lang,
      affinityScore: 0,
      completedPlays: 0,
      fastSkips: 0,
      lastPlayedAtMs: nowMs,
    };
    if (evaluation.isCompleted) existingLang.completedPlays += 1;
    if (evaluation.isFastSkip) existingLang.fastSkips += 1;
    existingLang.lastPlayedAtMs = nowMs;

    const langDelta = evaluation.engagementWeight * 15;
    existingLang.affinityScore = Math.max(
      -70,
      Math.min(100, Math.round((existingLang.affinityScore * 0.94 + langDelta) * 10) / 10)
    );
    profile.languageAffinities.set(lang, existingLang);
  }

  // 4. Update Mood & Arrangement Affinities + Time-of-Day Pattern
  for (const mood of identity.moods) {
    const prevMoodScore = profile.moodAffinities.get(mood) || 0;
    const nextMoodScore = Math.max(
      -70,
      Math.min(100, Math.round((prevMoodScore * 0.93 + evaluation.engagementWeight * 14) * 10) / 10)
    );
    profile.moodAffinities.set(mood, nextMoodScore);
  }

  if (identity.arrangementStyle !== 'unknown') {
    const prevArrScore = profile.arrangementAffinities.get(identity.arrangementStyle) || 0;
    const nextArrScore = Math.max(
      -70,
      Math.min(100, Math.round((prevArrScore * 0.93 + evaluation.engagementWeight * 14) * 10) / 10)
    );
    profile.arrangementAffinities.set(identity.arrangementStyle, nextArrScore);
  }

  if (evaluation.engagementWeight >= 0.4) {
    const bucketPattern = profile.timeOfDayPatterns[timeOfDay];
    bucketPattern.sampleCount += 1;
    if (identity.subgenre !== 'unknown') {
      bucketPattern.subgenreCounts[identity.subgenre] =
        (bucketPattern.subgenreCounts[identity.subgenre] || 0) + 1;
    }
    for (const mood of identity.moods) {
      bucketPattern.moodCounts[mood] = (bucketPattern.moodCounts[mood] || 0) + 1;
    }
  }

  return record;
}

// ============================================================================
// SECTION 5 & 6 — HYBRID RECOMMENDATION & CONFIGURABLE RANKING ENGINE
// ============================================================================

export type RecommendationSurfaceMode =
  | 'personalized_home'
  | 'daily_mix'
  | 'song_radio'
  | 'autoplay_next'
  | 'search_intent';

export interface HybridRankingWeights {
  userTasteSimilarity: number;
  artistAffinity: number;
  genreAffinity: number;
  sessionCompatibility: number;
  historicalEngagement: number;
  contentSimilarity: number;
  collaborativeScore: number;
  discoveryValue: number;
  freshness: number;
  popularity: number;
}

export const MODE_RANKING_WEIGHTS: Record<RecommendationSurfaceMode, HybridRankingWeights> = {
  personalized_home: {
    userTasteSimilarity: 0.24,
    artistAffinity: 0.16,
    genreAffinity: 0.14,
    sessionCompatibility: 0.10,
    historicalEngagement: 0.12,
    contentSimilarity: 0.08,
    collaborativeScore: 0.05,
    discoveryValue: 0.05,
    freshness: 0.03,
    popularity: 0.03,
  },
  daily_mix: {
    userTasteSimilarity: 0.25,
    artistAffinity: 0.18,
    genreAffinity: 0.18,
    sessionCompatibility: 0.06,
    historicalEngagement: 0.12,
    contentSimilarity: 0.10,
    collaborativeScore: 0.04,
    discoveryValue: 0.03,
    freshness: 0.02,
    popularity: 0.02,
  },
  song_radio: {
    userTasteSimilarity: 0.10,
    artistAffinity: 0.12,
    genreAffinity: 0.10,
    sessionCompatibility: 0.14,
    historicalEngagement: 0.06,
    contentSimilarity: 0.34,
    collaborativeScore: 0.06,
    discoveryValue: 0.04,
    freshness: 0.02,
    popularity: 0.02,
  },
  autoplay_next: {
    userTasteSimilarity: 0.16,
    artistAffinity: 0.12,
    genreAffinity: 0.12,
    sessionCompatibility: 0.24,
    historicalEngagement: 0.08,
    contentSimilarity: 0.16,
    collaborativeScore: 0.04,
    discoveryValue: 0.04,
    freshness: 0.02,
    popularity: 0.02,
  },
  search_intent: {
    userTasteSimilarity: 0.10,
    artistAffinity: 0.10,
    genreAffinity: 0.08,
    sessionCompatibility: 0.38,
    historicalEngagement: 0.06,
    contentSimilarity: 0.18,
    collaborativeScore: 0.04,
    discoveryValue: 0.03,
    freshness: 0.01,
    popularity: 0.02,
  },
};

export interface RecommendationExplanation {
  label: string;
  reasonType:
    | 'favorite_artist'
    | 'related_artist'
    | 'similar_to_recent'
    | 'genre_mood_match'
    | 'session_exploration'
    | 'time_of_day_vibe'
    | 'new_discovery'
    | 'popular_fallback';
  evidenceConfidence: number; // 0.0 .. 1.0
}

export interface HybridCandidateScoreBreakdown {
  trackId: string;
  normalizedScore0to1: number;
  normalizedScore0to100: number;
  userTasteSimilarity: number | null;
  artistAffinity: number | null;
  genreAffinity: number | null;
  sessionCompatibility: number | null;
  historicalEngagement: number | null;
  contentSimilarity: number | null;
  collaborativeScore: number | null;
  discoveryValue: number;
  freshness: number;
  popularity: number;
  repetitionPenalty: number;
  negativeFeedbackPenalty: number;
  explanation: RecommendationExplanation;
}

export interface ScoredTrackRecommendation {
  track: Track;
  identity: NormalizedTrackIdentity;
  score0to1: number;
  score0to100: number;
  explanation: RecommendationExplanation;
  breakdown: HybridCandidateScoreBreakdown;
}

/**
 * Privacy-preserving Item-Item Collaborative Co-Occurrence Matrix.
 * Records which normalized track identities or artists frequently co-occur in positive
 * listening sessions across users without exposing any individual user's history.
 */
export class CollaborativeCoOccurrenceStore {
  // artistNormA -> Map<artistNormB, coOccurrenceWeight>
  private artistCoMatrix = new Map<string, Map<string, number>>();
  // trackFpA -> Map<trackFpB, coOccurrenceWeight>
  private trackCoMatrix = new Map<string, Map<string, number>>();
  private totalSessionsRecorded = 0;

  recordPositiveSessionCoOccurrence(tracks: readonly Track[]): void {
    const deduped = deduplicateTracks(tracks, true);
    if (deduped.length < 2) return;
    this.totalSessionsRecorded += 1;

    const identities = deduped.map((t) => ({
      fp: createNormalizedTrackFingerprint(t),
      artistNorm: normalizeSearchText(extractNormalizedTrackIdentity(t).primaryArtist),
    }));

    for (let i = 0; i < identities.length; i++) {
      for (let j = i + 1; j < identities.length; j++) {
        const a = identities[i];
        const b = identities[j];
        if (a.artistNorm && b.artistNorm && a.artistNorm !== b.artistNorm) {
          this.incrementPair(this.artistCoMatrix, a.artistNorm, b.artistNorm, 1);
          this.incrementPair(this.artistCoMatrix, b.artistNorm, a.artistNorm, 1);
        }
        if (a.fp !== b.fp) {
          this.incrementPair(this.trackCoMatrix, a.fp, b.fp, 1);
          this.incrementPair(this.trackCoMatrix, b.fp, a.fp, 1);
        }
      }
    }
  }

  private incrementPair(
    matrix: Map<string, Map<string, number>>,
    keyA: string,
    keyB: string,
    delta: number
  ): void {
    const row = matrix.get(keyA) || new Map<string, number>();
    row.set(keyB, (row.get(keyB) || 0) + delta);
    matrix.set(keyA, row);
  }

  hasSufficientCollaborativeEvidence(): boolean {
    return this.totalSessionsRecorded >= 2;
  }

  /**
   * Returns a collaborative filtering score in [0, 100] if sufficient co-occurrence evidence
   * exists for the user's positive artists/tracks; otherwise returns `null` so the hybrid
   * ranker cleanly renormalizes weights to content + behavior signals (Section 5 Signal 1).
   */
  scoreCandidateForProfile(
    cand: NormalizedTrackIdentity,
    candFp: string,
    profile?: DynamicUserTasteProfile
  ): number | null {
    if (!profile || !this.hasSufficientCollaborativeEvidence()) {
      return null;
    }

    const likedArtists = Array.from(profile.artistAffinities.values())
      .filter((a) => a.affinityScore >= 20)
      .map((a) => a.normalizedName);

    if (likedArtists.length === 0) return null;

    const candArtistNorm = normalizeSearchText(cand.primaryArtist);
    let coWeight = 0;

    for (const userArtist of likedArtists) {
      const row = this.artistCoMatrix.get(userArtist);
      if (row && row.has(candArtistNorm)) {
        coWeight += row.get(candArtistNorm)! * 18;
      }
    }

    for (const sig of profile.sessionSignals.slice(0, 5)) {
      if (sig.engagementWeight > 0) {
        const tRow = this.trackCoMatrix.get(sig.canonicalFingerprint);
        if (tRow && tRow.has(candFp)) {
          coWeight += tRow.get(candFp)! * 25;
        }
      }
    }

    if (coWeight <= 0) return null;
    return Math.min(100, Math.round(45 + coWeight));
  }
}

export const globalCollaborativeStore = new CollaborativeCoOccurrenceStore();

/**
 * Checks whether a user profile has sufficient real behavioral evidence to personalize recommendations.
 */
export function getUserProfileConfidence(profile?: DynamicUserTasteProfile): number {
  if (!profile || !profile.personalizationEnabled) return 0;
  const eventCount =
    profile.totalMeaningfulEvents +
    profile.likedTrackIds.size * 2 +
    profile.playlistTrackIds.size +
    profile.sessionSignals.length;
  if (eventCount === 0) return 0;
  return Math.min(1, Math.round((eventCount / 8) * 100) / 100);
}

/**
 * Scores a single candidate track using the 6-signal hybrid recommendation formula.
 * Renormalizes weights across available signals so missing features never unfairly penalize a song.
 */
export function scoreCandidateTrackHybrid(
  candidate: Track,
  options: {
    mode: RecommendationSurfaceMode;
    profile?: DynamicUserTasteProfile;
    seedTrack?: Track | null;
    currentQueue?: readonly Track[];
    collaborativeStore?: CollaborativeCoOccurrenceStore;
    nowMs?: number;
    customWeights?: Partial<HybridRankingWeights>;
  }
): ScoredTrackRecommendation {
  const {
    mode,
    profile,
    seedTrack = null,
    currentQueue = [],
    collaborativeStore = globalCollaborativeStore,
    nowMs = Date.now(),
    customWeights,
  } = options;

  const baseWeights: HybridRankingWeights = {
    ...MODE_RANKING_WEIGHTS[mode],
    ...(customWeights || {}),
  };

  const candIdentity = extractNormalizedTrackIdentity(candidate);
  const seedIdentity = seedTrack ? extractNormalizedTrackIdentity(seedTrack) : null;
  const candArtistNorm = normalizeSearchText(candIdentity.primaryArtist);
  const candFp = createNormalizedTrackFingerprint(candidate);
  const profileConfidence = getUserProfileConfidence(profile);

  // -------------------------------------------------------------------------
  // 1. User Taste Similarity & Artist / Genre Affinity (Long-Term Profile)
  // -------------------------------------------------------------------------
  let artistAffinityScore: number | null = null;
  let genreAffinityScore: number | null = null;
  let userTasteSimilarityScore: number | null = null;
  let matchedFavoriteArtistName: string | null = null;
  let isRelatedToFavoriteArtist: string | null = null;

  if (profile && profile.personalizationEnabled && profileConfidence > 0) {
    // Artist affinity (direct + related peer artist graph)
    const directArtistStats = profile.artistAffinities.get(candArtistNorm);
    if (directArtistStats) {
      const decay = computeTimeDecayFactor(directArtistStats.lastPlayedAtMs, nowMs, 28);
      artistAffinityScore = Math.max(
        0,
        Math.min(100, Math.round(68 + directArtistStats.affinityScore * 0.4 * decay))
      );
      if (directArtistStats.affinityScore >= 20) {
        matchedFavoriteArtistName = directArtistStats.artistName;
      }
    } else {
      // Check if candidate's artist is a musical peer of one of the user's top favorite artists
      const topUserArtists = Array.from(profile.artistAffinities.values())
        .filter((a) => a.affinityScore >= 20)
        .sort((a, b) => b.affinityScore - a.affinityScore);

      for (const favArtist of topUserArtists.slice(0, 5)) {
        const favDummyId = extractNormalizedTrackIdentity({
          ...INITIAL_TRACKS[0],
          title: 'Peer Check',
          artist: favArtist.artistName,
        });
        const peerAff = computeArtistAffinity(favDummyId, candIdentity);
        if (peerAff >= 85) {
          artistAffinityScore = 82;
          isRelatedToFavoriteArtist = favArtist.artistName;
          break;
        }
      }
      if (artistAffinityScore === null && profile.artistAffinities.size > 0) {
        artistAffinityScore = 62; // Neutral unexplored artist baseline
      }
    }

    // Genre / Subgenre affinity
    if (candIdentity.subgenre !== 'unknown') {
      const directGenre = profile.genreAffinities.get(candIdentity.subgenre);
      if (directGenre) {
        const decay = computeTimeDecayFactor(directGenre.lastPlayedAtMs, nowMs, 30);
        genreAffinityScore = Math.max(
          0,
          Math.min(100, Math.round(68 + directGenre.affinityScore * 0.4 * decay))
        );
      } else if (profile.genreAffinities.size > 0) {
        // Check compatibility with user's top subgenre
        const topGenre = Array.from(profile.genreAffinities.values()).sort(
          (a, b) => b.affinityScore - a.affinityScore
        )[0];
        if (topGenre && topGenre.affinityScore > 15) {
          const dummyGenreSeed = {
            ...candIdentity,
            subgenre: topGenre.subgenre,
            genreFamily: topGenre.genreFamily,
          };
          const sim = computeGenreAndStyleSimilarity(dummyGenreSeed, candIdentity);
          genreAffinityScore = Math.round(sim * 0.82);
        }
      }
    }

    // Composite User Taste Similarity (Language + Mood + Arrangement + Time of Day)
    let tasteAccum = 68;
    let tasteFactors = 1;

    if (candIdentity.language && profile.languageAffinities.size > 0) {
      const langStats = profile.languageAffinities.get(candIdentity.language);
      if (langStats) {
        tasteAccum += Math.max(0, Math.min(100, 68 + langStats.affinityScore * 0.4));
        tasteFactors += 1;
      } else {
        // Penalize unrelated regional languages when user has strong established language preferences
        const hasStrongLang = Array.from(profile.languageAffinities.values()).some(
          (l) => l.affinityScore >= 25
        );
        if (hasStrongLang) {
          const isSouthOrRegional =
            candIdentity.genreFamily === 'south-indian' ||
            (candIdentity.language !== 'punjabi' &&
              candIdentity.language !== 'hindi' &&
              candIdentity.language !== 'english');
          tasteAccum += isSouthOrRegional ? 8 : 38;
          tasteFactors += 1;
        }
      }
    }

    if (candIdentity.moods.length > 0 && profile.moodAffinities.size > 0) {
      const moodScores = candIdentity.moods
        .map((m) => profile.moodAffinities.get(m))
        .filter((v): v is number => typeof v === 'number');
      if (moodScores.length > 0) {
        const avgMood = moodScores.reduce((a, b) => a + b, 0) / moodScores.length;
        tasteAccum += Math.max(0, Math.min(100, 68 + avgMood * 0.4));
        tasteFactors += 1;
      }
    }

    // Time-of-day contextual pattern (only used when >= 3 samples exist for this bucket)
    const currentBucket = getTimeOfDayBucket(nowMs);
    const bucketPattern = profile.timeOfDayPatterns[currentBucket];
    if (bucketPattern && bucketPattern.sampleCount >= 3 && candIdentity.subgenre !== 'unknown') {
      const bucketCount = bucketPattern.subgenreCounts[candIdentity.subgenre] || 0;
      if (bucketCount >= 2) {
        tasteAccum += 85;
        tasteFactors += 1;
      }
    }

    if (artistAffinityScore !== null) {
      tasteAccum += artistAffinityScore;
      tasteFactors += 1;
    }
    if (genreAffinityScore !== null) {
      tasteAccum += genreAffinityScore;
      tasteFactors += 1;
    }

    userTasteSimilarityScore = Math.round(tasteAccum / tasteFactors);
  }

  // -------------------------------------------------------------------------
  // 2. Session Context Compatibility (Short-Term Sliding Window & Search Intent)
  // -------------------------------------------------------------------------
  let sessionCompatibilityScore: number | null = null;
  let matchedSessionTitle: string | null = null;

  const positiveSessionSignals = (profile?.sessionSignals || []).filter(
    (s) => s.engagementWeight > 0 && nowMs - s.timestampMs < 2 * 60 * 60 * 1000
  );

  if (positiveSessionSignals.length > 0) {
    let weightedSessionSim = 0;
    let sessionWeightSum = 0;

    positiveSessionSignals.slice(0, 5).forEach((sig, idx) => {
      const recencyDecay = Math.pow(0.82, idx);
      const searchBoost = sig.source === 'search' ? 1.35 : 1.0;
      const w = recencyDecay * searchBoost * Math.max(0.25, sig.engagementWeight);

      const dummySessionIdentity: NormalizedTrackIdentity = {
        ...candIdentity,
        primaryArtist: sig.primaryArtistNorm,
        artists: [sig.primaryArtistNorm],
        subgenre: sig.subgenre,
        genreFamily: sig.genreFamily,
        language: sig.language,
        moods: sig.moods,
        arrangementStyle: sig.arrangementStyle,
      };

      const styleSim = computeGenreAndStyleSimilarity(dummySessionIdentity, candIdentity);
      const moodSim = computeMoodSimilarity(dummySessionIdentity, candIdentity) ?? styleSim;
      const artistSim = computeArtistAffinity(dummySessionIdentity, candIdentity);
      const combinedSigSim = 0.5 * styleSim + 0.3 * moodSim + 0.2 * artistSim;

      if (combinedSigSim >= 72 && !matchedSessionTitle) {
        matchedSessionTitle = sig.title;
      }

      weightedSessionSim += combinedSigSim * w;
      sessionWeightSum += w;
    });

    if (sessionWeightSum > 0) {
      sessionCompatibilityScore = Math.round(weightedSessionSim / sessionWeightSum);
    }
  } else if (seedIdentity) {
    sessionCompatibilityScore = computeGenreAndStyleSimilarity(seedIdentity, candIdentity);
  }

  // -------------------------------------------------------------------------
  // 3. Content-Based Similarity (Anchor / Seed or Recent Favorite Track)
  // -------------------------------------------------------------------------
  let contentSimilarityScore: number | null = null;
  if (seedIdentity) {
    const genreSim = computeGenreAndStyleSimilarity(seedIdentity, candIdentity);
    const moodSim = computeMoodSimilarity(seedIdentity, candIdentity) ?? genreSim;
    const arrSim = computeVocalAndArrangementSimilarity(seedIdentity, candIdentity);
    const tempoSim = computeTempoAndEnergySimilarity(seedIdentity, candIdentity);
    const artistSim = computeArtistAffinity(seedIdentity, candIdentity);

    contentSimilarityScore =
      tempoSim !== null
        ? Math.round(
            0.35 * genreSim + 0.25 * moodSim + 0.15 * arrSim + 0.15 * tempoSim + 0.1 * artistSim
          )
        : Math.round(0.42 * genreSim + 0.28 * moodSim + 0.18 * arrSim + 0.12 * artistSim);
  } else if (sessionCompatibilityScore !== null) {
    contentSimilarityScore = sessionCompatibilityScore;
  }

  // -------------------------------------------------------------------------
  // 4. Historical Engagement Signal
  // -------------------------------------------------------------------------
  let historicalEngagementScore: number | null = null;
  if (profile && profile.personalizationEnabled && profileConfidence > 0) {
    let engScore = 65;
    if (profile.likedTrackIds.has(candidate.id)) engScore += 30;
    if (profile.playlistTrackIds.has(candidate.id)) engScore += 22;
    const completions = profile.completedPlayCounts.get(candidate.id) || 0;
    const replays = profile.replayCounts.get(candidate.id) || 0;
    if (completions > 0) engScore += Math.min(24, completions * 8);
    if (replays > 0) engScore += Math.min(20, replays * 10);
    historicalEngagementScore = Math.max(0, Math.min(100, engScore));
  }

  // -------------------------------------------------------------------------
  // 5. Collaborative Filtering Signal
  // -------------------------------------------------------------------------
  const collaborativeScore = collaborativeStore.scoreCandidateForProfile(
    candIdentity,
    candFp,
    profile
  );

  // -------------------------------------------------------------------------
  // 6. Discovery Value, Freshness & Calibrated Popularity
  // -------------------------------------------------------------------------
  const hasPlayedTrackBefore = Boolean(
    profile &&
      ((profile.completedPlayCounts.get(candidate.id) || 0) > 0 ||
        profile.recentHistoryWindow.includes(candidate.id))
  );
  const hasPlayedArtistBefore = Boolean(
    profile && (profile.artistAffinities.get(candArtistNorm)?.completedPlays || 0) > 0
  );

  // Discovery rewards tracks not yet heard that come from compatible/related artists or styles
  let discoveryValue = !hasPlayedTrackBefore
    ? !hasPlayedArtistBefore
      ? 85
      : 68
    : 25;
  if (isRelatedToFavoriteArtist) {
    discoveryValue = Math.min(100, discoveryValue + 12);
  }

  // Freshness rewards recent releases (2023–2026) without penalizing timeless classics
  const currentYear = new Date(nowMs).getFullYear();
  const trackYear = candIdentity.releaseYear || 2023;
  const yearAge = Math.max(0, currentYear - trackYear);
  const freshness = yearAge <= 1 ? 92 : yearAge <= 3 ? 78 : yearAge <= 6 ? 62 : 48;

  // Popularity is log-scaled so mega-hits don't drown out personal relevance
  let popularity = 60;
  if (typeof candidate.playCount === 'number' && candidate.playCount > 0) {
    const logPlays = Math.log10(Math.max(1000, candidate.playCount));
    // 10^5 (100k) -> ~55, 10^6 (1M) -> ~72, 10^7 (10M+) -> ~90
    popularity = Math.max(25, Math.min(95, Math.round((logPlays - 3.5) * 18)));
  } else if (candidate.origin === 'saavn' || candidate.origin === 'studio-master') {
    popularity = 68;
  }

  // -------------------------------------------------------------------------
  // Renormalized Positive Score Combination
  // -------------------------------------------------------------------------
  let weightedSum = 0;
  let activeWeightSum = 0;

  const addSignal = (weight: number, value: number | null) => {
    if (value !== null && Number.isFinite(value)) {
      weightedSum += weight * value;
      activeWeightSum += weight;
    }
  };

  addSignal(baseWeights.userTasteSimilarity * profileConfidence, userTasteSimilarityScore);
  addSignal(baseWeights.artistAffinity * profileConfidence, artistAffinityScore);
  addSignal(baseWeights.genreAffinity * profileConfidence, genreAffinityScore);
  addSignal(baseWeights.sessionCompatibility, sessionCompatibilityScore);
  addSignal(baseWeights.historicalEngagement * profileConfidence, historicalEngagementScore);
  addSignal(baseWeights.contentSimilarity, contentSimilarityScore);
  addSignal(baseWeights.collaborativeScore, collaborativeScore);
  addSignal(baseWeights.discoveryValue, discoveryValue);
  addSignal(baseWeights.freshness, freshness);
  addSignal(baseWeights.popularity, popularity);

  const positiveScore = activeWeightSum > 0 ? weightedSum / activeWeightSum : 50;

  // -------------------------------------------------------------------------
  // Repetition Penalty & Negative Feedback Penalty
  // -------------------------------------------------------------------------
  let repetitionPenalty = 0;
  if (currentQueue.some((q) => q.id === candidate.id || isSameRecording(q, candidate))) {
    repetitionPenalty += 65;
  }

  if (profile) {
    const recentPos = profile.recentHistoryWindow.indexOf(candidate.id);
    if (recentPos !== -1) {
      // Stronger penalty for very recent plays (positions 0..10), decaying for older plays (11..50)
      const windowLimit = mode === 'personalized_home' ? 35 : 20;
      if (recentPos === 0) {
        repetitionPenalty += 55;
      } else if (recentPos < 5) {
        repetitionPenalty += 38;
      } else if (recentPos < windowLimit) {
        repetitionPenalty += Math.round(24 * (1 - recentPos / windowLimit));
      }
    }
  }

  let negativeFeedbackPenalty = 0;
  if (profile && profile.personalizationEnabled) {
    if (profile.dislikedTrackIds.has(candidate.id)) {
      negativeFeedbackPenalty += 90; // Explicit dislike receives strongest negative treatment
    }
    const trackSkips = profile.fastSkipCounts.get(candidate.id) || 0;
    const isLiked = profile.likedTrackIds.has(candidate.id);
    if (trackSkips === 1 && !isLiked) {
      negativeFeedbackPenalty += 14; // Single skip = mild penalty
    } else if (trackSkips === 2 && !isLiked) {
      negativeFeedbackPenalty += 32;
    } else if (trackSkips >= 3 && !isLiked) {
      negativeFeedbackPenalty += 60;
    }

    const artistStats = profile.artistAffinities.get(candArtistNorm);
    if (artistStats && !isLiked) {
      if (artistStats.fastSkips >= 3 && artistStats.completedPlays === 0) {
        negativeFeedbackPenalty += 30;
      } else if (artistStats.fastSkips === 2 && artistStats.completedPlays === 0) {
        negativeFeedbackPenalty += 15;
      }
      // Note: 1 artist skip applies 0 artist-wide penalty so a single skip never suppresses an artist!
    }
  }

  const finalScore100 = Math.max(
    0,
    Math.min(
      100,
      Math.round((positiveScore - repetitionPenalty - negativeFeedbackPenalty) * 10) / 10
    )
  );
  const finalScore0to1 = Math.round((finalScore100 / 100) * 1000) / 1000;

  // -------------------------------------------------------------------------
  // Evidence-Verified Recommendation Explanation (Section 13)
  // Never claims "Because you listen to..." unless real listening evidence exists!
  // -------------------------------------------------------------------------
  let explanation: RecommendationExplanation = {
    label: `${candIdentity.primaryArtist} · ${candIdentity.genreFamily === 'punjabi' ? 'Punjabi' : candIdentity.genreFamily === 'hindi-indian' ? 'Hindi' : 'Featured'}`,
    reasonType: 'popular_fallback',
    evidenceConfidence: 0.5,
  };

  if (profile && profile.personalizationEnabled && profileConfidence > 0) {
    const lastSearchSignal = positiveSessionSignals.find((s) => s.source === 'search');
    if (
      lastSearchSignal &&
      (mode === 'search_intent' || mode === 'autoplay_next') &&
      sessionCompatibilityScore !== null &&
      sessionCompatibilityScore >= 72
    ) {
      explanation = {
        label: `Inspired by your search for ${lastSearchSignal.title}`,
        reasonType: 'session_exploration',
        evidenceConfidence: 0.9,
      };
    } else if (matchedFavoriteArtistName) {
      explanation = {
        label: `Because you listen to ${matchedFavoriteArtistName}`,
        reasonType: 'favorite_artist',
        evidenceConfidence: 0.95,
      };
    } else if (isRelatedToFavoriteArtist) {
      explanation = {
        label: `Fans of ${isRelatedToFavoriteArtist} also like`,
        reasonType: 'related_artist',
        evidenceConfidence: 0.88,
      };
    } else if (matchedSessionTitle) {
      explanation = {
        label: `Similar to ${matchedSessionTitle}`,
        reasonType: 'similar_to_recent',
        evidenceConfidence: 0.85,
      };
    } else if (genreAffinityScore !== null && genreAffinityScore >= 68) {
      const readableGenre = candIdentity.subgenre
        .replace(/-/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
      explanation = {
        label: `Matches your ${readableGenre} taste`,
        reasonType: 'genre_mood_match',
        evidenceConfidence: 0.82,
      };
    } else if (!hasPlayedArtistBefore && finalScore100 >= 60) {
      explanation = {
        label: 'New artist matching your taste',
        reasonType: 'new_discovery',
        evidenceConfidence: 0.78,
      };
    }
  } else if (seedTrack && contentSimilarityScore !== null && contentSimilarityScore >= 68) {
    explanation = {
      label: `Similar to ${seedTrack.title}`,
      reasonType: 'similar_to_recent',
      evidenceConfidence: 0.85,
    };
  }

  return {
    track: candidate,
    identity: candIdentity,
    score0to1: finalScore0to1,
    score0to100: finalScore100,
    explanation,
    breakdown: {
      trackId: candidate.id,
      normalizedScore0to1: finalScore0to1,
      normalizedScore0to100: finalScore100,
      userTasteSimilarity: userTasteSimilarityScore,
      artistAffinity: artistAffinityScore,
      genreAffinity: genreAffinityScore,
      sessionCompatibility: sessionCompatibilityScore,
      historicalEngagement: historicalEngagementScore,
      contentSimilarity: contentSimilarityScore,
      collaborativeScore,
      discoveryValue,
      freshness,
      popularity,
      repetitionPenalty,
      negativeFeedbackPenalty,
      explanation,
    },
  };
}

/**
 * Ranks, filters, deduplicates, and diversifies a pool of candidate tracks for any recommendation surface.
 * Enforces:
 * - Playability & non-musical upload filtering
 * - Explicit dislike exclusion
 * - Normalized duplicate detection (preserving legitimate live/remix/acoustic variants when appropriate)
 * - Configurable per-artist caps and no back-to-back same-artist placement
 */
export function rankAndDiversifyCandidates(
  candidates: readonly Track[],
  options: {
    mode: RecommendationSurfaceMode;
    profile?: DynamicUserTasteProfile;
    seedTrack?: Track | null;
    currentQueue?: readonly Track[];
    limit?: number;
    maxPerArtist?: number;
    excludeTrackIds?: ReadonlySet<string>;
    collaborativeStore?: CollaborativeCoOccurrenceStore;
    nowMs?: number;
  }
): ScoredTrackRecommendation[] {
  const {
    mode,
    profile,
    seedTrack = null,
    currentQueue = [],
    limit = 10,
    maxPerArtist = 2,
    excludeTrackIds = new Set<string>(),
    collaborativeStore = globalCollaborativeStore,
    nowMs = Date.now(),
  } = options;

  // Stage 1 & 2: Remove unplayable, malformed, explicitly disliked, excluded, or duplicate recordings
  const validPool: Track[] = [];
  for (const cand of candidates) {
    if (
      !cand ||
      !cand.id ||
      !cand.title?.trim() ||
      !cand.artist?.trim() ||
      cand.streamAvailable === false ||
      !cand.streamUrl?.trim()
    ) {
      continue;
    }
    if (excludeTrackIds.has(cand.id)) continue;
    if (seedTrack && (cand.id === seedTrack.id || isSameRecording(seedTrack, cand))) {
      continue;
    }
    if (profile?.personalizationEnabled && profile.dislikedTrackIds.has(cand.id)) {
      continue;
    }
    const id = extractNormalizedTrackIdentity(cand);
    if (!id.isMusicTrack) continue;

    // Block unrelated South Indian film tracks when user hasn't opted into South Indian languages
    const userLikesCandLang = Boolean(
      id.language &&
        profile?.personalizationEnabled &&
        (profile.languageAffinities.get(id.language)?.affinityScore || 0) >= 15
    );
    if (
      id.genreFamily === 'south-indian' &&
      !userLikesCandLang &&
      (!seedTrack || extractNormalizedTrackIdentity(seedTrack).genreFamily !== 'south-indian')
    ) {
      continue;
    }

    if (validPool.some((existing) => isSameRecording(existing, cand))) {
      continue;
    }
    validPool.push(cand);
  }

  // Stage 3: Score all valid candidates
  const scored = validPool
    .map((track) =>
      scoreCandidateTrackHybrid(track, {
        mode,
        profile,
        seedTrack,
        currentQueue,
        collaborativeStore,
        nowMs,
      })
    )
    .sort((a, b) => b.score0to100 - a.score0to100);

  // Stage 4 & 5: Diversify with configurable artist caps & no consecutive same primary artist
  const selected: ScoredTrackRecommendation[] = [];
  const remaining = [...scored];
  const artistCounts = new Map<string, number>();
  let lastArtistNorm = '';

  while (selected.length < limit && remaining.length > 0) {
    let chosenIdx = remaining.findIndex((item) => {
      const aNorm = normalizeSearchText(item.identity.primaryArtist);
      const count = artistCounts.get(aNorm) || 0;
      return aNorm !== lastArtistNorm && count < maxPerArtist;
    });

    // Graceful relaxation when candidate pool is small (Section 8)
    if (chosenIdx === -1) {
      chosenIdx = remaining.findIndex((item) => {
        const aNorm = normalizeSearchText(item.identity.primaryArtist);
        return aNorm !== lastArtistNorm;
      });
    }
    if (chosenIdx === -1) {
      chosenIdx = 0;
    }

    const [picked] = remaining.splice(chosenIdx, 1);
    const aNorm = normalizeSearchText(picked.identity.primaryArtist);
    artistCounts.set(aNorm, (artistCounts.get(aNorm) || 0) + 1);
    lastArtistNorm = aNorm;
    selected.push(picked);
  }

  return selected;
}

// ============================================================================
// SECTION 7 — PERSONALIZED HOME SECTIONS, DAILY MIXES & SEARCH ADAPTATION
// ============================================================================

export interface PersonalizedRecommendationShelf {
  id: string;
  title: string;
  subtitle: string;
  category:
    | 'made_for_you'
    | 'because_you_listen'
    | 'recent_favorites'
    | 'discover_new'
    | 'daily_mix'
    | 'session_vibe';
  items: ScoredTrackRecommendation[];
}

/**
 * Generates adaptive search queries tailored to the user's `DynamicUserTasteProfile`
 * and active session signals so candidate retrieval pulls tracks matching the user's real taste.
 */
export function buildPersonalizedCandidateQueries(
  profile?: DynamicUserTasteProfile,
  maxQueries = 5
): string[] {
  const queries: string[] = [];
  const seen = new Set<string>();
  const addQ = (q: string) => {
    const clean = q.trim();
    const norm = normalizeSearchText(clean);
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    queries.push(clean);
  };

  if (profile && profile.personalizationEnabled && getUserProfileConfidence(profile) > 0) {
    // 1. Recent positive session signal (e.g. user searched for rock or a specific artist)
    for (const sig of profile.sessionSignals.slice(0, 2)) {
      if (sig.engagementWeight >= 0.3 && sig.primaryArtistNorm) {
        addQ(sig.primaryArtistNorm);
      }
    }

    // 2. Top favorite artists + their musical peers
    const topArtists = Array.from(profile.artistAffinities.values())
      .filter((a) => a.affinityScore >= 15)
      .sort((a, b) => b.affinityScore - a.affinityScore);

    for (const art of topArtists.slice(0, 3)) {
      addQ(art.artistName);
    }

    // 3. Top subgenres
    const topGenres = Array.from(profile.genreAffinities.values())
      .filter((g) => g.affinityScore >= 15)
      .sort((a, b) => b.affinityScore - a.affinityScore);

    for (const g of topGenres.slice(0, 2)) {
      if (g.subgenre === 'punjabi-romantic-melodic') addQ('Amrinder Gill PropheC');
      else if (g.subgenre === 'punjabi-hiphop') addQ('Karan Aujla Shubh');
      else if (g.subgenre === 'hindi-romantic-ballad') addQ('Arijit Singh Vishal Mishra');
      else if (g.subgenre === 'hindi-indie-acoustic') addQ('Anuv Jain Aditya Rikhari');
      else if (g.subgenre === 'global-rock-anthemic') addQ('Imagine Dragons Coldplay Linkin Park');
      else if (g.subgenre === 'global-pop') addQ('The Weeknd Ed Sheeran One Direction');
    }
  }

  // Cold-start diverse fallback queries
  const fallbacks = [
    'Karan Aujla Softly',
    'Shubh Still Rollin',
    'Talwiinder Wishes',
    'Diljit Dosanjh Lover',
    'Anuv Jain Husn',
    'Arijit Singh Sajni',
  ];
  for (const fb of fallbacks) {
    if (queries.length >= maxQueries) break;
    addQ(fb);
  }

  return queries.slice(0, maxQueries);
}

/**
 * Builds distinct, non-overlapping personalized Home sections and Daily Mixes (Section 7A & 7B).
 * Only emits a section when sufficient relevant candidates exist, and never duplicates the same
 * small group of songs across every shelf.
 */
export function generatePersonalizedHomeSections(
  candidatePool: readonly Track[],
  profile?: DynamicUserTasteProfile,
  nowMs: number = Date.now()
): {
  primaryRecommended: ScoredTrackRecommendation[];
  shelves: PersonalizedRecommendationShelf[];
} {
  const usedAcrossShelves = new Set<string>();
  const primaryRecommended = rankAndDiversifyCandidates(candidatePool, {
    mode: 'personalized_home',
    profile,
    limit: 8,
    maxPerArtist: 2,
    nowMs,
  });

  const shelves: PersonalizedRecommendationShelf[] = [];
  const confidence = getUserProfileConfidence(profile);

  if (!profile || !profile.personalizationEnabled || confidence === 0) {
    return { primaryRecommended, shelves };
  }

  // Reserve top 4 primary IDs so secondary shelves show fresh variety
  for (const item of primaryRecommended.slice(0, 4)) {
    usedAcrossShelves.add(item.track.id);
  }

  // Shelf 1: "Because You Listen to [Top Artist]"
  const topArtist = Array.from(profile.artistAffinities.values())
    .filter((a) => a.affinityScore >= 20 && (a.completedPlays >= 1 || a.favoriteCount >= 1))
    .sort((a, b) => b.affinityScore - a.affinityScore)[0];

  if (topArtist) {
    const dummySeed: Track = {
      ...INITIAL_TRACKS[0],
      id: `seed-artist:${topArtist.normalizedName}`,
      title: topArtist.artistName,
      artist: topArtist.artistName,
    };
    const artistCluster = rankAndDiversifyCandidates(candidatePool, {
      mode: 'daily_mix',
      profile,
      seedTrack: dummySeed,
      limit: 6,
      maxPerArtist: 2,
      excludeTrackIds: usedAcrossShelves,
      nowMs,
    }).filter((item) => item.score0to100 >= 52);

    if (artistCluster.length >= 3) {
      artistCluster.forEach((i) => usedAcrossShelves.add(i.track.id));
      shelves.push({
        id: `shelf-because-${topArtist.normalizedName}`,
        title: `Because You Listen to ${topArtist.artistName}`,
        subtitle: `Tracks by ${topArtist.artistName} and musical peers matching your taste`,
        category: 'because_you_listen',
        items: artistCluster,
      });
    }
  }

  // Shelf 2: Session Exploration / "Inspired by Your Recent Listening"
  const recentSearchSig = profile.sessionSignals.find(
    (s) => s.engagementWeight >= 0.3 && nowMs - s.timestampMs < 2 * 60 * 60 * 1000
  );
  if (recentSearchSig) {
    const sessionSeed: Track = {
      ...INITIAL_TRACKS[0],
      id: recentSearchSig.trackId,
      title: recentSearchSig.title,
      artist: recentSearchSig.primaryArtistNorm,
      language: recentSearchSig.language || undefined,
    };
    const sessionItems = rankAndDiversifyCandidates(candidatePool, {
      mode: 'search_intent',
      profile,
      seedTrack: sessionSeed,
      limit: 6,
      maxPerArtist: 2,
      excludeTrackIds: usedAcrossShelves,
      nowMs,
    }).filter((item) => item.score0to100 >= 50);

    if (sessionItems.length >= 3) {
      sessionItems.forEach((i) => usedAcrossShelves.add(i.track.id));
      shelves.push({
        id: 'shelf-session-vibe',
        title: `Inspired by ${recentSearchSig.title}`,
        subtitle: 'Adapted to your current listening session',
        category: 'session_vibe',
        items: sessionItems,
      });
    }
  }

  // Shelf 3: "Discover Something New" (Unexplored artists matching user's preferred language/genre)
  const unexploredCandidates = candidatePool.filter((cand) => {
    const id = extractNormalizedTrackIdentity(cand);
    const normArt = normalizeSearchText(id.primaryArtist);
    return (
      !usedAcrossShelves.has(cand.id) &&
      !profile.recentHistoryWindow.includes(cand.id) &&
      !profile.artistAffinities.has(normArt)
    );
  });

  if (unexploredCandidates.length >= 3) {
    const discoveryItems = rankAndDiversifyCandidates(unexploredCandidates, {
      mode: 'personalized_home',
      profile,
      limit: 6,
      maxPerArtist: 1,
      excludeTrackIds: usedAcrossShelves,
      nowMs,
    }).filter((item) => item.score0to100 >= 48);

    if (discoveryItems.length >= 3) {
      shelves.push({
        id: 'shelf-discover-new',
        title: 'Discover Something New',
        subtitle: 'Fresh artists and tracks aligned with your listening profile',
        category: 'discover_new',
        items: discoveryItems,
      });
    }
  }

  return { primaryRecommended, shelves };
}

// ============================================================================
// SECTION 15 — RECOMMENDATION EVALUATION & METRICS SYSTEM
// ============================================================================

export interface RecommendationEvaluationMetrics {
  impressionsCount: number;
  recommendedPlaysCount: number;
  clickThroughRate: number; // 0..1
  averageListenDurationSec: number;
  completionRate: number; // 0..1
  skipRate: number; // 0..1
  favoriteRate: number; // 0..1
  playlistAdditionRate: number; // 0..1
  repeatListeningRate: number; // 0..1
  catalogCoverage: number; // 0..1
  artistDiversity: number; // 0..1 (unique artists / total recommended)
  trackDiversity: number; // 0..1 (unique tracks / total recommended)
  duplicateRate: number; // 0..1
  playableRate: number; // 0..1
  radioContextMatchRate: number; // 0..1
}

export class RecommendationEvaluationTracker {
  private impressedTrackIds = new Set<string>();
  private allRecommendedList: Track[] = [];
  private recommendedPlayEvents: ListeningEventRecord[] = [];
  private radioContextMatches = 0;
  private radioContextTotal = 0;

  recordImpressions(tracks: readonly Track[], seedTrack?: Track | null): void {
    const seedId = seedTrack ? extractNormalizedTrackIdentity(seedTrack) : null;
    for (const t of tracks) {
      if (!t || !t.id) continue;
      this.impressedTrackIds.add(t.id);
      this.allRecommendedList.push(t);
      if (seedId) {
        this.radioContextTotal += 1;
        const candId = extractNormalizedTrackIdentity(t);
        const sim = computeGenreAndStyleSimilarity(seedId, candId);
        if (sim >= 58 || doTracksShareAnyArtist(seedTrack!, t)) {
          this.radioContextMatches += 1;
        }
      }
    }
  }

  recordEvent(event: ListeningEventRecord): void {
    if (
      event.source === 'recommendation' ||
      event.source === 'song_radio' ||
      event.source === 'autoplay' ||
      this.impressedTrackIds.has(event.trackId)
    ) {
      this.recommendedPlayEvents.push(event);
    }
  }

  computeMetrics(totalCatalogSize = 100): RecommendationEvaluationMetrics {
    const impressionsCount = this.impressedTrackIds.size;
    const playStarts = this.recommendedPlayEvents.filter(
      (e) =>
        e.eventType === 'song_completed' ||
        e.eventType === 'song_skipped' ||
        e.eventType === 'song_replayed' ||
        e.eventType === 'played_from_recommendation' ||
        e.eventType === 'played_from_radio'
    );
    const playedTrackIds = new Set(playStarts.map((e) => e.trackId));
    const recommendedPlaysCount = playedTrackIds.size;

    const clickThroughRate =
      impressionsCount > 0
        ? Math.min(1, Math.round((recommendedPlaysCount / impressionsCount) * 100) / 100)
        : 0;

    const totalListenSec = playStarts.reduce((acc, e) => acc + e.playbackDurationSec, 0);
    const averageListenDurationSec =
      playStarts.length > 0 ? Math.round((totalListenSec / playStarts.length) * 10) / 10 : 0;

    const completions = playStarts.filter((e) => e.isCompleted).length;
    const skips = playStarts.filter(
      (e) => e.eventType === 'song_skipped' && !e.isCompleted && e.engagementWeight < 0
    ).length;
    const favorites = this.recommendedPlayEvents.filter(
      (e) => e.eventType === 'favorite_added'
    ).length;
    const playlistAdds = this.recommendedPlayEvents.filter(
      (e) => e.eventType === 'playlist_track_added'
    ).length;
    const replays = this.recommendedPlayEvents.filter(
      (e) => e.eventType === 'song_replayed' || e.isReplay
    ).length;

    const denom = Math.max(1, playStarts.length);
    const uniqueRecTrackIds = new Set(this.allRecommendedList.map((t) => t.id));
    const uniqueRecArtists = new Set(
      this.allRecommendedList.map((t) =>
        normalizeSearchText(extractNormalizedTrackIdentity(t).primaryArtist)
      )
    );

    let duplicateCount = 0;
    for (let i = 0; i < this.allRecommendedList.length; i++) {
      for (let j = i + 1; j < this.allRecommendedList.length; j++) {
        if (isSameRecording(this.allRecommendedList[i], this.allRecommendedList[j])) {
          duplicateCount += 1;
          break;
        }
      }
    }

    const playableCount = this.allRecommendedList.filter(
      (t) => t.streamAvailable !== false && Boolean(t.streamUrl?.trim())
    ).length;
    const recLen = Math.max(1, this.allRecommendedList.length);

    return {
      impressionsCount,
      recommendedPlaysCount,
      clickThroughRate,
      averageListenDurationSec,
      completionRate: Math.round((completions / denom) * 100) / 100,
      skipRate: Math.round((skips / denom) * 100) / 100,
      favoriteRate: Math.round((favorites / denom) * 100) / 100,
      playlistAdditionRate: Math.round((playlistAdds / denom) * 100) / 100,
      repeatListeningRate: Math.round((replays / denom) * 100) / 100,
      catalogCoverage: Math.min(
        1,
        Math.round((uniqueRecTrackIds.size / Math.max(1, totalCatalogSize)) * 100) / 100
      ),
      artistDiversity: Math.round((uniqueRecArtists.size / recLen) * 100) / 100,
      trackDiversity: Math.round((uniqueRecTrackIds.size / recLen) * 100) / 100,
      duplicateRate: Math.round((duplicateCount / recLen) * 100) / 100,
      playableRate: Math.round((playableCount / recLen) * 100) / 100,
      radioContextMatchRate:
        this.radioContextTotal > 0
          ? Math.round((this.radioContextMatches / this.radioContextTotal) * 100) / 100
          : 1,
    };
  }
}

export const globalRecommendationEvaluator = new RecommendationEvaluationTracker();

// ============================================================================
// PERSISTENCE & USER ISOLATION HELPERS (LOCAL + SERVER SYNC)
// ============================================================================

export interface SerializedUserTasteProfile {
  userId: string;
  personalizationEnabled: boolean;
  createdAtMs: number;
  updatedAtMs: number;
  totalMeaningfulEvents: number;
  likedTrackIds: string[];
  dislikedTrackIds: string[];
  playlistTrackIds: string[];
  completedPlayCounts: Array<[string, number]>;
  fastSkipCounts: Array<[string, number]>;
  replayCounts: Array<[string, number]>;
  trackLastPlayedAt: Array<[string, number]>;
  artistAffinities: Array<[string, ArtistAffinityStats]>;
  genreAffinities: Array<[GenreHierarchyNode, GenreAffinityStats]>;
  languageAffinities: Array<[string, LanguageAffinityStats]>;
  moodAffinities: Array<[CanonicalMood, number]>;
  arrangementAffinities: Array<[ArrangementStyle, number]>;
  timeOfDayPatterns: Record<TimeOfDayBucket, TimeOfDayTastePattern>;
  sessionSignals: SessionTrackSignal[];
  recentHistoryWindow: string[];
  discoveryRatio: number;
  recentEvents: ListeningEventRecord[];
}

export function serializeDynamicTasteProfile(
  profile: DynamicUserTasteProfile
): SerializedUserTasteProfile {
  return {
    userId: profile.userId,
    personalizationEnabled: profile.personalizationEnabled,
    createdAtMs: profile.createdAtMs,
    updatedAtMs: profile.updatedAtMs,
    totalMeaningfulEvents: profile.totalMeaningfulEvents,
    likedTrackIds: Array.from(profile.likedTrackIds),
    dislikedTrackIds: Array.from(profile.dislikedTrackIds),
    playlistTrackIds: Array.from(profile.playlistTrackIds),
    completedPlayCounts: Array.from(profile.completedPlayCounts.entries()),
    fastSkipCounts: Array.from(profile.fastSkipCounts.entries()),
    replayCounts: Array.from(profile.replayCounts.entries()),
    trackLastPlayedAt: Array.from(profile.trackLastPlayedAt.entries()),
    artistAffinities: Array.from(profile.artistAffinities.entries()),
    genreAffinities: Array.from(profile.genreAffinities.entries()),
    languageAffinities: Array.from(profile.languageAffinities.entries()),
    moodAffinities: Array.from(profile.moodAffinities.entries()),
    arrangementAffinities: Array.from(profile.arrangementAffinities.entries()),
    timeOfDayPatterns: profile.timeOfDayPatterns,
    sessionSignals: profile.sessionSignals.slice(0, 12),
    recentHistoryWindow: profile.recentHistoryWindow.slice(0, 50),
    discoveryRatio: profile.discoveryRatio,
    recentEvents: profile.recentEvents.slice(0, 30),
  };
}

export function deserializeDynamicTasteProfile(
  raw: Partial<SerializedUserTasteProfile> | null | undefined,
  expectedUserId = 'default-user'
): DynamicUserTasteProfile {
  const base = createDynamicUserTasteProfile(expectedUserId);
  if (!raw || typeof raw !== 'object') return base;
  // Enforce strict user isolation: never hydrate another user's serialized profile!
  if (raw.userId && raw.userId !== expectedUserId) {
    return base;
  }

  base.personalizationEnabled = raw.personalizationEnabled ?? true;
  base.createdAtMs = Number(raw.createdAtMs) || base.createdAtMs;
  base.updatedAtMs = Number(raw.updatedAtMs) || base.updatedAtMs;
  base.totalMeaningfulEvents = Number(raw.totalMeaningfulEvents) || 0;
  base.likedTrackIds = new Set(Array.isArray(raw.likedTrackIds) ? raw.likedTrackIds : []);
  base.dislikedTrackIds = new Set(Array.isArray(raw.dislikedTrackIds) ? raw.dislikedTrackIds : []);
  base.playlistTrackIds = new Set(Array.isArray(raw.playlistTrackIds) ? raw.playlistTrackIds : []);
  base.completedPlayCounts = new Map(
    Array.isArray(raw.completedPlayCounts) ? raw.completedPlayCounts : []
  );
  base.fastSkipCounts = new Map(Array.isArray(raw.fastSkipCounts) ? raw.fastSkipCounts : []);
  base.replayCounts = new Map(Array.isArray(raw.replayCounts) ? raw.replayCounts : []);
  base.trackLastPlayedAt = new Map(
    Array.isArray(raw.trackLastPlayedAt) ? raw.trackLastPlayedAt : []
  );
  base.artistAffinities = new Map(
    Array.isArray(raw.artistAffinities) ? raw.artistAffinities : []
  );
  base.genreAffinities = new Map(Array.isArray(raw.genreAffinities) ? raw.genreAffinities : []);
  base.languageAffinities = new Map(
    Array.isArray(raw.languageAffinities) ? raw.languageAffinities : []
  );
  base.moodAffinities = new Map(Array.isArray(raw.moodAffinities) ? raw.moodAffinities : []);
  base.arrangementAffinities = new Map(
    Array.isArray(raw.arrangementAffinities) ? raw.arrangementAffinities : []
  );
  if (raw.timeOfDayPatterns && typeof raw.timeOfDayPatterns === 'object') {
    base.timeOfDayPatterns = {
      ...base.timeOfDayPatterns,
      ...raw.timeOfDayPatterns,
    };
  }
  base.sessionSignals = Array.isArray(raw.sessionSignals) ? raw.sessionSignals : [];
  base.recentHistoryWindow = Array.isArray(raw.recentHistoryWindow) ? raw.recentHistoryWindow : [];
  base.discoveryRatio = typeof raw.discoveryRatio === 'number' ? raw.discoveryRatio : 0.35;
  base.recentEvents = Array.isArray(raw.recentEvents) ? raw.recentEvents : [];

  return base;
}

export { filterRadioCandidate, generateRadio };
