import {
  GENZ_RECOMMENDATION_SEEDS,
  INITIAL_TRACKS,
  LyricLine,
  SpotifyArtistAlbum,
  SpotifyArtistRemoteMeta,
  SpotifyChartCategory,
  SpotifyRelatedArtist,
  Track,
  buildFallbackSearchQueries,
  deduplicateTracks,
  getCanonicalSongTitleKey,
  getSpotifyDailyDateKey,
  mapSaavnTrackToDomain,
  normalizeApiSearchQuery,
  normalizeSearchText,
  parseLrcLyrics,
  rankDailySpotifyTracks,
  resolveFuzzyMusicQuery,
  scoreTrackSearchRelevance,
  selectDailySpotifyChartQueries,
  selectRandomGenZQueries,
  shuffleAndDiversifyGenZTracks,
  shuffleDailySpotifyTopSongs,
  validateLyricsCandidate,
} from '../domain/musicLogic';
import {
  CandidateSourceType,
  UserTasteProfile,
  buildFocusedRadioQueries,
  extractNormalizedTrackIdentity,
  generateRadio,
} from '../domain/radioEngine';
import {
  SessionVibeFeedback,
  buildVibeMatchedFallbackQueries,
  scoreVibeSimilarity,
} from '../domain/vibeEngine';
import {
  DynamicUserTasteProfile,
  PersonalizedRecommendationShelf,
  ScoredTrackRecommendation,
  SerializedUserTasteProfile,
  buildPersonalizedCandidateQueries,
  deserializeDynamicTasteProfile,
  generatePersonalizedHomeSections,
  rankAndDiversifyCandidates,
  serializeDynamicTasteProfile,
} from '../domain/recommendationEngine';

export type ProviderStatus =
  | 'success'
  | 'empty'
  | 'rate_limited'
  | 'network_error'
  | 'api_error';

export interface ProviderResult<T> {
  status: ProviderStatus;
  data: T;
  provider: string;
  errorMessage?: string;
  retryAfterSeconds?: number;
  usedFallbackQuery?: string;
}

export interface SpellcheckResult {
  originalQuery: string;
  correctedQuery: string;
  isCorrected: boolean;
  hint?: string;
  sources: Array<{ title: string; uri: string }>;
}

export interface LyricsLookupResult {
  status: 'synced' | 'plain' | 'unavailable' | 'rate_limited' | 'error';
  syncedLines: LyricLine[];
  plainText: string | null;
  source: string;
  errorMessage?: string;
}

// In-memory search & lyrics caches to prevent redundant API requests on recomposition
const searchResultCache = new Map<string, { timestamp: number; tracks: Track[] }>();
const lyricsCache = new Map<string, LyricsLookupResult>();
// Tracks used radio queries and their last fetched page so infinite replenishment never repeats cached page-1 queries
const usedRadioQueryPages = new Map<string, number>();
const usedRadioQuerySet = new Set<string>();
let searchRateLimitUntil = 0;
let lyricsRateLimitUntil = 0;

export function clearProviderRuntimeCaches(): void {
  searchResultCache.clear();
  lyricsCache.clear();
  usedRadioQueryPages.clear();
  usedRadioQuerySet.clear();
}

export function getProviderCacheStats(): { searchEntries: number; lyricsEntries: number } {
  return {
    searchEntries: searchResultCache.size,
    lyricsEntries: lyricsCache.size,
  };
}

/**
 * Calls our server-side Gemini `gemini-4-hydrogen` + Google Search Grounding endpoint
 * (`/api/search/spellcheck`) combined with local phonetic/Levenshtein spell guessing
 * to resolve misspelled song titles, artist names, or lyrics.
 */
export async function checkSearchSpellingWithGoogle(
  query: string,
  signal?: AbortSignal
): Promise<SpellcheckResult> {
  const clean = query.trim();
  const normalizedForSpell = normalizeApiSearchQuery(clean) || clean;
  const localFuzzy = resolveFuzzyMusicQuery(normalizedForSpell);

  if (!clean || clean.length < 3) {
    return {
      originalQuery: clean,
      correctedQuery: clean,
      isCorrected: false,
      sources: [],
    };
  }

  try {
    const response = await fetch('/api/search/spellcheck', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: normalizedForSpell }),
      signal,
    });

    if (response.ok) {
      const data = (await response.json()) as Partial<SpellcheckResult>;
      if (
        data &&
        typeof data.correctedQuery === 'string' &&
        data.correctedQuery.trim() &&
        data.isCorrected
      ) {
        return {
          originalQuery: clean,
          correctedQuery: data.correctedQuery.trim(),
          isCorrected: true,
          hint: data.hint || 'Grounded via Google Search',
          sources: Array.isArray(data.sources) ? data.sources : [],
        };
      }
    }
  } catch {
    // Fall back to instant phonetic/Levenshtein dictionary matcher
  }

  return {
    originalQuery: clean,
    correctedQuery: localFuzzy.correctedQuery,
    isCorrected: localFuzzy.isCorrected,
    hint: localFuzzy.isCorrected ? 'Smart spell correction' : undefined,
    sources: [],
  };
}

interface RawQueryOutcome {
  tracks: Track[];
  outcome: 'ok' | 'empty' | 'rate_limited' | 'network_error' | 'api_error';
  retryAfterSeconds?: number;
}

async function querySaavnCatalogWithStatus(
  query: string,
  limit: number,
  page = 1,
  signal?: AbortSignal,
  bypassCache = false
): Promise<RawQueryOutcome> {
  const apiQuery = normalizeApiSearchQuery(query) || normalizeSearchText(query);
  if (!apiQuery) {
    return { tracks: [], outcome: 'empty' };
  }

  const normKey = `saavn:${apiQuery}:${limit}:${page}`;
  if (!bypassCache) {
    const cached = searchResultCache.get(normKey);
    if (cached && Date.now() - cached.timestamp < 5 * 60 * 1000) {
      return {
        tracks: cached.tracks,
        outcome: cached.tracks.length > 0 ? 'ok' : 'empty',
      };
    }
  }

  if (Date.now() < searchRateLimitUntil) {
    return {
      tracks: [],
      outcome: 'rate_limited',
      retryAfterSeconds: Math.ceil((searchRateLimitUntil - Date.now()) / 1000),
    };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5500);
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort, { once: true });

    const url = `/api/saavn/search?q=${encodeURIComponent(apiQuery)}&limit=${limit}&page=${page}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onAbort);

    if (response.status === 429) {
      const payload = (await response.json().catch(() => ({}))) as {
        retryAfterSeconds?: number;
      };
      const waitSec = payload.retryAfterSeconds || 30;
      searchRateLimitUntil = Date.now() + waitSec * 1000;
      return {
        tracks: [],
        outcome: 'rate_limited',
        retryAfterSeconds: waitSec,
      };
    }

    if (response.status === 504) {
      return { tracks: [], outcome: 'network_error' };
    }

    if (!response.ok) {
      return { tracks: [], outcome: 'api_error' };
    }

    const payload = (await response.json()) as {
      status?: string;
      results?: Array<Record<string, unknown>>;
    };
    const rawList = Array.isArray(payload?.results) ? payload.results : [];
    const mapped = rawList
      .map((item) => mapSaavnTrackToDomain(item))
      .filter((item): item is Track => item !== null && Boolean(item.streamUrl));

    const deduped = deduplicateTracks(mapped, true);
    if (!bypassCache) {
      searchResultCache.set(normKey, { timestamp: Date.now(), tracks: deduped });
    }

    return {
      tracks: deduped,
      outcome: deduped.length > 0 ? 'ok' : 'empty',
    };
  } catch (err) {
    if (signal?.aborted) {
      return { tracks: [], outcome: 'empty' };
    }
    const isOffline =
      typeof navigator !== 'undefined' && navigator.onLine === false;
    return {
      tracks: [],
      outcome: isOffline || err instanceof Error ? 'network_error' : 'api_error',
    };
  }
}


/**
 * Fetches fresh, randomized Gen-Z tracks for the Front Page Recommendations section
 * on every new launch (or manual refresh) of the application.
 */
export async function fetchGenZRecommendations(
  limit = 8,
  signal?: AbortSignal
): Promise<ProviderResult<Track[]>> {
  try {
    const selectedQueries = selectRandomGenZQueries(
      GENZ_RECOMMENDATION_SEEDS,
      3,
      Math.random
    );

    const outcomes = await Promise.all(
      selectedQueries.map((q) => querySaavnCatalogWithStatus(q, 10, 1, signal))
    );

    if (signal?.aborted) {
      return { status: 'empty', data: [], provider: 'Saavn 320kbps' };
    }

    const rateLimited = outcomes.find((o) => o.outcome === 'rate_limited');
    if (rateLimited) {
      return {
        status: 'rate_limited',
        data: [],
        provider: 'Saavn 320kbps',
        retryAfterSeconds: rateLimited.retryAfterSeconds || 30,
        errorMessage: 'Recommendation service is temporarily rate-limited.',
      };
    }

    const combined = outcomes.flatMap((o) => o.tracks);
    const shuffledGenZ = shuffleAndDiversifyGenZTracks(
      combined.length >= 6 ? combined : [...combined, ...INITIAL_TRACKS],
      Math.random
    ).slice(0, limit);

    if (shuffledGenZ.length === 0) {
      const allNetErr = outcomes.every((o) => o.outcome === 'network_error');
      return {
        status: allNetErr ? 'network_error' : 'empty',
        data: [],
        provider: 'Saavn 320kbps',
        errorMessage: allNetErr
          ? 'Network connection unavailable. Check your connection and retry.'
          : undefined,
      };
    }

    return {
      status: 'success',
      data: shuffledGenZ,
      provider: 'Saavn 320kbps',
    };
  } catch {
    return {
      status: 'network_error',
      data: [],
      provider: 'Saavn 320kbps',
      errorMessage: 'Unable to load fresh Gen-Z recommendations.',
    };
  }
}

export interface PersonalizedHomePayload {
  primaryRecommended: ScoredTrackRecommendation[];
  sections: PersonalizedRecommendationShelf[];
}

/**
 * Fetches personalized Home recommendations & multi-shelf discovery sections
 * tailored to the user's `DynamicUserTasteProfile` (artist affinities, subgenres,
 * session search exploration, time-of-day patterns, and discovery balance).
 */
export async function fetchPersonalizedHomeRecommendations(
  profile: DynamicUserTasteProfile,
  existingCatalogue: readonly Track[] = [],
  limit = 10,
  signal?: AbortSignal
): Promise<ProviderResult<PersonalizedHomePayload>> {
  try {
    const queries = buildPersonalizedCandidateQueries(profile, 4);

    const outcomes = await Promise.all(
      queries.map((q) => querySaavnCatalogWithStatus(q, 12, 1, signal))
    );

    if (signal?.aborted) {
      return {
        status: 'empty',
        data: { primaryRecommended: [], sections: [] },
        provider: 'VYBE Hybrid Ranker',
      };
    }

    const fetchedTracks = outcomes.flatMap((o) => o.tracks);
    const combinedPool = deduplicateTracks(
      [...fetchedTracks, ...existingCatalogue, ...INITIAL_TRACKS],
      true
    );

    const homeResult = generatePersonalizedHomeSections(combinedPool, profile);
    const primaryRecommended =
      homeResult.primaryRecommended.length > 0
        ? homeResult.primaryRecommended.slice(0, limit)
        : rankAndDiversifyCandidates(combinedPool, {
            mode: 'personalized_home',
            profile,
            limit,
            maxPerArtist: 2,
          });

    return {
      status: primaryRecommended.length > 0 ? 'success' : 'empty',
      data: {
        primaryRecommended,
        sections: homeResult.shelves,
      },
      provider: 'VYBE Hybrid Ranker',
    };
  } catch {
    const homeFallback = generatePersonalizedHomeSections(
      [...existingCatalogue, ...INITIAL_TRACKS],
      profile
    );
    return {
      status: homeFallback.primaryRecommended.length > 0 ? 'success' : 'network_error',
      data: {
        primaryRecommended: homeFallback.primaryRecommended.slice(0, limit),
        sections: homeFallback.shelves,
      },
      provider: 'VYBE Hybrid Ranker',
    };
  }
}

/**
 * Persists a user's serialized taste profile to `/api/recommendations/profile` scoped by `userId`.
 */
export async function syncTasteProfileToServer(
  profile: DynamicUserTasteProfile
): Promise<void> {
  if (!profile || !profile.userId) return;
  try {
    const serialized = serializeDynamicTasteProfile(profile);
    await fetch('/api/recommendations/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-vybe-user-id': profile.userId,
      },
      body: JSON.stringify({ profile: serialized }),
    });
  } catch {
    // Offline or transient error — localStorage remains primary client store
  }
}

/**
 * Loads a user's serialized taste profile from `/api/recommendations/profile` scoped by `userId`.
 */
export async function fetchTasteProfileFromServer(
  userId: string
): Promise<DynamicUserTasteProfile | null> {
  if (!userId) return null;
  try {
    const res = await fetch(
      `/api/recommendations/profile?userId=${encodeURIComponent(userId)}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'x-vybe-user-id': userId,
        },
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      status?: string;
      profile?: SerializedUserTasteProfile | null;
    };
    if (data?.profile && data.profile.userId === userId) {
      return deserializeDynamicTasteProfile(data.profile, userId);
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Clears a user's server-side recommendation profile on `/api/recommendations/profile`.
 */
export async function clearTasteProfileOnServer(userId: string): Promise<void> {
  if (!userId) return;
  try {
    await fetch(`/api/recommendations/profile?userId=${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: {
        'x-vybe-user-id': userId,
      },
    });
  } catch {
    // Ignore network errors
  }
}

const SPOTIFY_DAILY_STORAGE_KEY = 'vybe.spotifyDailyCharts.v4';
const dailySpotifyChartMemoryCache = new Map<
  string,
  { dateKey: string; category: SpotifyChartCategory; tracks: Track[] }
>();

function readPersistedSpotifyDailyTracks(
  dateKey: string,
  category: SpotifyChartCategory
): Track[] | null {
  const cacheKey = `${dateKey}:${category}`;
  const inMem = dailySpotifyChartMemoryCache.get(cacheKey);
  if (inMem && inMem.dateKey === dateKey && inMem.tracks.length > 0) {
    return inMem.tracks;
  }

  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(SPOTIFY_DAILY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<
      string,
      { dateKey: string; category: SpotifyChartCategory; tracks: Track[] }
    >;
    const entry = parsed?.[cacheKey];
    if (
      entry &&
      entry.dateKey === dateKey &&
      Array.isArray(entry.tracks) &&
      entry.tracks.length > 0
    ) {
      dailySpotifyChartMemoryCache.set(cacheKey, entry);
      return entry.tracks;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writePersistedSpotifyDailyTracks(
  dateKey: string,
  category: SpotifyChartCategory,
  tracks: Track[]
): void {
  if (tracks.length === 0) return;
  const cacheKey = `${dateKey}:${category}`;
  const entry = { dateKey, category, tracks };
  dailySpotifyChartMemoryCache.set(cacheKey, entry);

  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }

  try {
    const raw = window.localStorage.getItem(SPOTIFY_DAILY_STORAGE_KEY);
    const parsed: Record<
      string,
      { dateKey: string; category: SpotifyChartCategory; tracks: Track[] }
    > = raw ? JSON.parse(raw) : {};
    // Prune entries from previous days so only today's Spotify Daily Charts remain cached
    for (const k of Object.keys(parsed)) {
      if (!k.startsWith(`${dateKey}:`)) {
        delete parsed[k];
      }
    }
    parsed[cacheKey] = entry;
    window.localStorage.setItem(SPOTIFY_DAILY_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota errors
  }
}

async function resolveDailySpotifyChartQueriesFromServer(
  dateKey: string,
  category: SpotifyChartCategory,
  signal?: AbortSignal
): Promise<string[]> {
  try {
    const res = await fetch(
      `/api/spotify/daily-charts?category=${encodeURIComponent(
        category
      )}&date=${encodeURIComponent(dateKey)}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      }
    );
    if (res.ok) {
      const payload = (await res.json()) as { queries?: string[] };
      if (Array.isArray(payload.queries) && payload.queries.length > 0) {
        return payload.queries;
      }
    }
  } catch {
    // Fall back to deterministic daily Spotify chart catalog
  }
  return selectDailySpotifyChartQueries(dateKey, category, 6);
}

/**
 * Fetches and locks Spotify Daily Chart tracks (`Trending`, `Popular`, `Punjabi`,
 * `Hindi`, `India`, `Global`) strictly once per calendar day (`YYYY-MM-DD`) from Spotify.
 */
export async function fetchSpotifyDailyChartTracks(
  category: SpotifyChartCategory,
  limit = 8,
  signal?: AbortSignal
): Promise<ProviderResult<Track[]>> {
  const dateKey = getSpotifyDailyDateKey();
  const cachedToday = readPersistedSpotifyDailyTracks(dateKey, category);
  if (cachedToday && cachedToday.length > 0) {
    return {
      status: 'success',
      data: cachedToday.slice(0, limit),
      provider: `VYBE Daily Research (${dateKey})`,
    };
  }

  try {
    const chosenQueries = await resolveDailySpotifyChartQueriesFromServer(
      dateKey,
      category,
      signal
    );

    const outcomes = await Promise.all(
      chosenQueries.map((q) => querySaavnCatalogWithStatus(q, 10, 1, signal))
    );

    if (signal?.aborted) {
      return { status: 'empty', data: [], provider: `VYBE Daily Research (${dateKey})` };
    }

    const rateLimited = outcomes.find((o) => o.outcome === 'rate_limited');
    if (rateLimited) {
      return {
        status: 'rate_limited',
        data: [],
        provider: `VYBE Daily Research (${dateKey})`,
        retryAfterSeconds: rateLimited.retryAfterSeconds || 30,
        errorMessage: 'Daily chart sync is temporarily rate-limited.',
      };
    }

    const combined = outcomes.flatMap((o) => o.tracks);
    const ranked = rankDailySpotifyTracks(
      combined.length >= 4 ? combined : [...combined, ...INITIAL_TRACKS],
      dateKey,
      category,
      Math.max(limit, 50)
    );

    if (ranked.length === 0) {
      const isNetErr = outcomes.every((o) => o.outcome === 'network_error');
      return {
        status: isNetErr ? 'network_error' : 'empty',
        data: [],
        provider: `VYBE Daily Research (${dateKey})`,
        errorMessage: isNetErr
          ? 'Unable to sync today’s daily charts due to a network connection issue.'
          : undefined,
      };
    }

    writePersistedSpotifyDailyTracks(dateKey, category, ranked);

    return {
      status: 'success',
      data: ranked.slice(0, limit),
      provider: `VYBE Daily Research (${dateKey})`,
    };
  } catch {
    return {
      status: 'network_error',
      data: [],
      provider: `VYBE Daily Research (${dateKey})`,
      errorMessage: 'Daily chart service is unreachable.',
    };
  }
}

/**
 * Fetches today's Spotify Daily Popular Songs (`Spotify Daily Top Songs`),
 * updated once per calendar day (`YYYY-MM-DD`) from Spotify only.
 */
export async function fetchDailyPopularSpotifyTracks(
  limit = 6,
  signal?: AbortSignal
): Promise<ProviderResult<Track[]>> {
  return fetchSpotifyDailyChartTracks('Popular', limit, signal);
}

/**
 * Fetches today's Spotify Daily Top Songs for Top Charts categories ('Punjabi', 'Hindi', 'India', 'Global'),
 * updated once per calendar day (`YYYY-MM-DD`) from Spotify only.
 */
export async function fetchChartCategoryTracks(
  category: 'Punjabi' | 'Hindi' | 'India' | 'Global',
  limit = 8,
  signal?: AbortSignal
): Promise<ProviderResult<Track[]>> {
  return fetchSpotifyDailyChartTracks(category, limit, signal);
}

/**
 * Immediately shuffles the daily-synced Spotify Top 50 tracks for `category`
 * while strictly maintaining the daily (`YYYY-MM-DD`) sync constraint.
 * Never fetches random tracks outside today's synced Spotify Daily Top 50 pool.
 */
export async function shuffleDailyTopSongsPool(
  category: 'Punjabi' | 'Hindi' | 'India' | 'Global',
  previousDisplayIds: ReadonlySet<string> = new Set(),
  displayLimit = 6,
  signal?: AbortSignal
): Promise<{
  dateKey: string;
  displayTracks: Track[];
  queueTracks: Track[];
  totalPoolSize: number;
}> {
  const dateKey = getSpotifyDailyDateKey();
  let dailyPool = readPersistedSpotifyDailyTracks(dateKey, category);

  if (!dailyPool || dailyPool.length === 0) {
    const synced = await fetchSpotifyDailyChartTracks(category, 50, signal);
    dailyPool =
      readPersistedSpotifyDailyTracks(dateKey, category) ||
      (synced.data.length > 0
        ? synced.data
        : rankDailySpotifyTracks(INITIAL_TRACKS, dateKey, category, 50));
  }

  const { displayTracks, queueTracks } = shuffleDailySpotifyTopSongs(
    dailyPool,
    previousDisplayIds,
    Math.random,
    displayLimit
  );

  return {
    dateKey,
    displayTracks,
    queueTracks,
    totalPoolSize: dailyPool.length,
  };
}

/**
 * Fetches today's Spotify Daily Trending Songs (`Spotify Viral 50`),
 * updated once per calendar day (`YYYY-MM-DD`) from Spotify only.
 */
export async function fetchAudiusTrending(
  limit = 10,
  signal?: AbortSignal
): Promise<ProviderResult<Track[]>> {
  return fetchSpotifyDailyChartTracks('Trending', limit, signal);
}

/**
 * MULTI-STAGE TOLERANT MUSIC SEARCH
 * - Stage A: Pre-API query normalization (`normalizeApiSearchQuery`) & Levenshtein fuzzy spell-correction (`resolveFuzzyMusicQuery`)
 * - Stage B: Queries official JioSaavn 320kbps catalog using normalized & fuzzy-corrected queries in parallel
 * - Stage C: Multi-signal relevance ranking (title + artist + Levenshtein edit distance)
 * - Stage D: Bounded fallback search (spell-corrected, deduplicated letters, split title/artist, page 2)
 */
export async function searchAudiusTracks(
  query: string,
  limit = 18,
  signal?: AbortSignal
): Promise<ProviderResult<Track[]>> {
  const normalizedInput = normalizeApiSearchQuery(query);
  const cleanQuery = normalizedInput || query.trim().replace(/\s+/g, ' ');
  if (!cleanQuery) {
    return { status: 'empty', data: [], provider: 'Saavn 320kbps' };
  }

  // Stage A: Pre-API Normalization & Levenshtein spell-check resolution
  const fuzzy = resolveFuzzyMusicQuery(cleanQuery);
  const primaryQuery = fuzzy.isCorrected
    ? normalizeApiSearchQuery(fuzzy.correctedQuery) || fuzzy.correctedQuery
    : cleanQuery;
  const hasDistinctRawQuery =
    fuzzy.isCorrected &&
    normalizeSearchText(cleanQuery) !== normalizeSearchText(primaryQuery);

  try {
    // Stage B: Primary Provider Search (official JioSaavn 320kbps studio catalog only)
    const [saavnPrimary, saavnRawLiteral] = await Promise.all([
      querySaavnCatalogWithStatus(primaryQuery, 18, 1, signal),
      hasDistinctRawQuery
        ? querySaavnCatalogWithStatus(cleanQuery, 10, 1, signal)
        : Promise.resolve({ tracks: [] as Track[], outcome: 'empty' as const }),
    ]);

    if (signal?.aborted) {
      return {
        status: 'empty',
        data: [],
        provider: 'Saavn 320kbps',
      };
    }

    if (saavnPrimary.outcome === 'rate_limited') {
      return {
        status: 'rate_limited',
        data: [],
        provider: 'Saavn 320kbps',
        retryAfterSeconds: saavnPrimary.retryAfterSeconds || 30,
        errorMessage:
          'Search is temporarily rate-limited by the provider. Please try again shortly.',
      };
    }

    const pool: Track[] = [
      ...saavnPrimary.tracks,
      ...saavnRawLiteral.tracks,
    ];
    let usedFallbackQuery: string | undefined = fuzzy.isCorrected
      ? fuzzy.correctedQuery
      : undefined;

    // Stage D: Fallback Search if primary results are empty or have weak relevance
    const fallbacks = buildFallbackSearchQueries(cleanQuery);
    const strongMatchesCount = pool.filter(
      (t) =>
        scoreTrackSearchRelevance(t, primaryQuery) >= 80 ||
        scoreTrackSearchRelevance(t, cleanQuery) >= 80
    ).length;

    if (strongMatchesCount < 3 && fallbacks.length > 0 && !signal?.aborted) {
      for (const fbQuery of fallbacks) {
        if (signal?.aborted) break;
        const normFb = normalizeApiSearchQuery(fbQuery) || normalizeSearchText(fbQuery);
        if (
          !normFb ||
          normFb === normalizeSearchText(primaryQuery) ||
          normFb === normalizeSearchText(cleanQuery)
        ) {
          continue;
        }
        const fbRes = await querySaavnCatalogWithStatus(normFb, 12, 1, signal);
        if (fbRes.tracks.length > 0) {
          pool.push(...fbRes.tracks);
          if (!usedFallbackQuery) {
            usedFallbackQuery = fbQuery;
          }
          const nowStrong = pool.filter(
            (t) =>
              scoreTrackSearchRelevance(t, fbQuery) >= 80 ||
              scoreTrackSearchRelevance(t, cleanQuery) >= 80
          ).length;
          if (nowStrong >= 4) break;
        }
      }
    }

    // If still sparse and primary query succeeded on page 1, inspect page 2 once
    if (
      pool.length > 0 &&
      pool.length < 4 &&
      saavnPrimary.outcome === 'ok' &&
      !signal?.aborted
    ) {
      const page2Res = await querySaavnCatalogWithStatus(primaryQuery, 10, 2, signal);
      if (!signal?.aborted && page2Res.tracks.length > 0) {
        pool.push(...page2Res.tracks);
      }
    }

    if (signal?.aborted) {
      return { status: 'empty', data: [], provider: 'Saavn 320kbps' };
    }

    // Stage C: Deduplicate & rank official studio tracks
    const deduped = deduplicateTracks(pool, true);
    const scored = deduped
      .map((track) => {
        const s1 = scoreTrackSearchRelevance(track, cleanQuery);
        const s2 =
          usedFallbackQuery && usedFallbackQuery !== cleanQuery
            ? scoreTrackSearchRelevance(track, usedFallbackQuery) * 0.96
            : 0;
        const studioBonus = track.origin === 'saavn' ? 45 : 0;
        const score = Math.max(s1, s2, 25) + studioBonus;
        return { track, score };
      })
      .sort((a, b) => b.score - a.score);

    const finalTracks = scored.slice(0, limit).map((item) => item.track);

    if (finalTracks.length === 0) {
      if (saavnPrimary.outcome === 'network_error') {
        return {
          status: 'network_error',
          data: [],
          provider: 'Saavn 320kbps',
          errorMessage:
            'Network error while searching. Check your connection and tap Retry.',
        };
      }
      if (saavnPrimary.outcome === 'api_error') {
        return {
          status: 'api_error',
          data: [],
          provider: 'Saavn 320kbps',
          errorMessage:
            'The music search service returned an unexpected error. Please retry.',
        };
      }
      return {
        status: 'empty',
        data: [],
        provider: 'Saavn 320kbps',
      };
    }

    return {
      status: 'success',
      data: finalTracks,
      provider: 'Saavn 320kbps',
      usedFallbackQuery,
    };
  } catch {
    return {
      status: 'network_error',
      data: [],
      provider: 'Saavn 320kbps',
      errorMessage:
        'Unable to reach the search service. Check your connection and retry.',
    };
  }
}

const STATIC_STARTUP_KEYS = new Set(
  INITIAL_TRACKS.flatMap((t) => [t.id, getCanonicalSongTitleKey(t)].filter(Boolean))
);

function getNextRadioPageForQuery(query: string): number {
  const norm = normalizeSearchText(query);
  const prevPage = usedRadioQueryPages.get(norm) || 0;
  // Cap at pages 1 and 2 so deep pages (3–5) with obscure self-uploads are never queried
  const nextPage = (prevPage % 2) + 1;
  usedRadioQueryPages.set(norm, nextPage);
  usedRadioQuerySet.add(norm);
  return nextPage;
}

/**
 * Queries JioSaavn's native song-recommendation endpoint (`/api/saavn/reco`, backed by `reco.getreco`)
 * for tracks genuinely related to `pid`.
 */
export async function querySaavnRecommendations(
  pid: string,
  language?: string | null,
  signal?: AbortSignal
): Promise<Track[]> {
  const cleanPid = (pid || '').trim();
  if (!cleanPid || Date.now() < searchRateLimitUntil) return [];

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort, { once: true });

    const langParam = language ? `&language=${encodeURIComponent(language)}` : '';
    const response = await fetch(
      `/api/saavn/reco?pid=${encodeURIComponent(cleanPid)}${langParam}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    );
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onAbort);

    if (!response.ok) return [];

    const payload = (await response.json()) as {
      status?: string;
      results?: Array<Record<string, unknown>>;
    };
    const rawList = Array.isArray(payload?.results) ? payload.results : [];
    const mapped = rawList
      .map((item) => {
        const track = mapSaavnTrackToDomain(item);
        if (track) {
          track.candidateSource = 'saavn-reco';
        }
        return track;
      })
      .filter((item): item is Track => item !== null && Boolean(item.streamUrl));

    return deduplicateTracks(mapped, true);
  } catch {
    return [];
  }
}

/**
 * Multi-Stage Song Radio & Infinite Queue Recommendation Service (Phases 3–12):
 * 1. Retrieves real related-track candidates from JioSaavn (`reco.getreco`) when `seedTrack` has a Saavn `pid`.
 * 2. Retrieves peer-artist, collaborator, seed-artist, and subgenre candidates via `buildFocusedRadioQueries`.
 * 3. Runs `generateRadio` from `src/domain/radioEngine.ts` to enforce hard pre-ranking filters,
 *    multi-dimensional musical similarity scoring, relevance thresholding, artist diversity,
 *    smooth transitions, and structured diagnostics.
 */
export async function fetchInfiniteQueueRecommendations(
  seedTrack: Track | null,
  existingQueue: readonly Track[],
  excludedKeys: Iterable<string> = [],
  signal?: AbortSignal,
  userTasteProfile?: UserTasteProfile,
  previouslyPlayedTracks: readonly Track[] = [],
  sessionVibeFeedback?: SessionVibeFeedback
): Promise<Track[]> {
  const effectiveSeed = seedTrack || existingQueue[0] || INITIAL_TRACKS[0];
  const seedIdentity = extractNormalizedTrackIdentity(effectiveSeed);

  const excludedSet = new Set<string>(STATIC_STARTUP_KEYS);
  for (const key of excludedKeys) {
    if (key) excludedSet.add(key);
  }
  excludedSet.add(effectiveSeed.id);
  for (const existing of existingQueue) {
    if (existing?.id) excludedSet.add(existing.id);
  }

  const querySpecs = buildFocusedRadioQueries(
    effectiveSeed,
    Math.random,
    usedRadioQuerySet
  );
  const wave1Specs = querySpecs.slice(0, 3);

  const canUseSaavnReco =
    effectiveSeed.origin === 'saavn' &&
    Boolean(effectiveSeed.providerTrackId) &&
    !effectiveSeed.providerTrackId.startsWith('seed-');

  // Only use a second-hop track if it shares a compatible vibe with the active seed
  // so an older loud/rap song in the queue can never contaminate a romantic/acoustic session
  const secondHopTrack = [...existingQueue]
    .reverse()
    .find(
      (t) =>
        t &&
        t.id !== effectiveSeed.id &&
        t.origin === 'saavn' &&
        Boolean(t.providerTrackId) &&
        !t.providerTrackId.startsWith('seed-') &&
        scoreVibeSimilarity(effectiveSeed, t, sessionVibeFeedback).isVibeCompatible
    );

  // Wave 1: Parallel candidate generation from Saavn related-tracks API (seed + vibe-matched 2nd hop) + focused peer/subgenre queries
  const [recoTracks, secondHopRecoTracks, ...wave1SearchOutcomes] = await Promise.all([
    canUseSaavnReco
      ? querySaavnRecommendations(
          effectiveSeed.providerTrackId,
          seedIdentity.language,
          signal
        )
      : Promise.resolve([] as Track[]),
    secondHopTrack
      ? querySaavnRecommendations(
          secondHopTrack.providerTrackId,
          seedIdentity.language,
          signal
        )
      : Promise.resolve([] as Track[]),
    ...wave1Specs.map((spec) => {
      const page = getNextRadioPageForQuery(spec.query);
      return querySaavnCatalogWithStatus(spec.query, 15, page, signal, true);
    }),
  ]);

  if (signal?.aborted) return [];

  const candidatePool: Array<{ track: Track; sourceType: CandidateSourceType }> = [];

  for (const track of recoTracks) {
    candidatePool.push({ track, sourceType: 'saavn-reco' });
  }
  for (const track of secondHopRecoTracks) {
    candidatePool.push({ track, sourceType: 'saavn-reco' });
  }

  wave1SearchOutcomes.forEach((outcome, idx) => {
    const sourceType = wave1Specs[idx]?.sourceType || 'style-mood-catalog';
    for (const track of outcome.tracks) {
      track.candidateSource = sourceType;
      candidatePool.push({ track, sourceType });
    }
  });

  let radioOutput = generateRadio({
    seedTrack: effectiveSeed,
    candidates: candidatePool,
    userTasteProfile,
    sessionVibeFeedback,
    currentQueue: existingQueue,
    previouslyPlayedTracks,
    excludedTrackIds: excludedSet,
    queueSize: 12,
  });

  // Wave 2 (Bounded Deep Refill): If Wave 1 yielded fewer than 6 high-confidence vibe-matched tracks,
  // query the next batch of focused queries so the radio station has a rich pool of relevant candidates
  if (radioOutput.recommendations.length < 6 && !signal?.aborted) {
    const wave2Specs =
      querySpecs.slice(3, 6).length > 0
        ? querySpecs.slice(3, 6)
        : buildFocusedRadioQueries(effectiveSeed, Math.random).slice(0, 3);

    const wave2Outcomes = await Promise.all(
      wave2Specs.map((spec) => {
        const page = getNextRadioPageForQuery(spec.query);
        return querySaavnCatalogWithStatus(spec.query, 18, page, signal, true);
      })
    );

    if (!signal?.aborted) {
      wave2Outcomes.forEach((outcome, idx) => {
        const sourceType = wave2Specs[idx]?.sourceType || 'style-mood-catalog';
        for (const track of outcome.tracks) {
          track.candidateSource = sourceType;
          candidatePool.push({ track, sourceType });
        }
      });

      radioOutput = generateRadio({
        seedTrack: effectiveSeed,
        candidates: candidatePool,
        userTasteProfile,
        sessionVibeFeedback,
        currentQueue: existingQueue,
        previouslyPlayedTracks,
        excludedTrackIds: excludedSet,
        queueSize: 12,
      });
    }
  }

  // Wave 3 (Strict Vibe-Locked Fallback): If still below 6 tracks (e.g. niche romantic/acoustic seed
  // or after aggressive early-skip pruning), fetch purely vibe-cluster-matched queries — never random hits
  if (radioOutput.recommendations.length < 6 && !signal?.aborted) {
    const vibeFallbackQueries = buildVibeMatchedFallbackQueries(effectiveSeed).slice(0, 3);
    const wave3Outcomes = await Promise.all(
      vibeFallbackQueries.map((q) => {
        const page = getNextRadioPageForQuery(q);
        return querySaavnCatalogWithStatus(q, 18, page, signal, true);
      })
    );

    if (!signal?.aborted) {
      wave3Outcomes.forEach((outcome) => {
        for (const track of outcome.tracks) {
          track.candidateSource = 'style-mood-catalog';
          candidatePool.push({ track, sourceType: 'style-mood-catalog' });
        }
      });

      radioOutput = generateRadio({
        seedTrack: effectiveSeed,
        candidates: candidatePool,
        userTasteProfile,
        sessionVibeFeedback,
        currentQueue: existingQueue,
        previouslyPlayedTracks,
        excludedTrackIds: excludedSet,
        queueSize: 12,
      });
    }
  }

  return radioOutput.recommendations;
}

/**
 * Queries LRCLIB via `/api/lyrics` for verified synchronized or plain lyrics.
 * Validates returned candidates against track title, artist, and duration,
 * caches results by `track.id`, and respects HTTP 429 Retry-After headers.
 */
export async function fetchLyricsForTrack(
  track: Track,
  signal?: AbortSignal
): Promise<LyricsLookupResult> {
  if (!track || !track.id) {
    return {
      status: 'unavailable',
      syncedLines: [],
      plainText: null,
      source: 'LRCLIB',
    };
  }

  const cached = lyricsCache.get(track.id);
  if (cached) {
    return cached;
  }

  if (Date.now() < lyricsRateLimitUntil) {
    const waitSec = Math.ceil((lyricsRateLimitUntil - Date.now()) / 1000);
    return {
      status: 'rate_limited',
      syncedLines: [],
      plainText: null,
      source: 'LRCLIB',
      errorMessage: `Lyrics service rate-limited. Retry in ${waitSec}s.`,
    };
  }

  const cleanTitle = track.title
    .replace(/\((from|feat|ft\.|official|video|audio)[^)]*\)/gi, '')
    .trim();
  const primaryArtist = (track.artist.split(',')[0] || track.artist).trim();

  try {
    const params = new URLSearchParams({
      track_name: cleanTitle || track.title,
      artist_name: primaryArtist,
      album_name: track.album || '',
      duration: String(Math.round(track.durationSeconds || 0)),
    });

    const response = await fetch(`/api/lyrics?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });

    if (response.status === 429) {
      const body = (await response.json().catch(() => ({}))) as {
        retryAfterSeconds?: number;
      };
      const waitSec = body.retryAfterSeconds || 30;
      lyricsRateLimitUntil = Date.now() + waitSec * 1000;
      return {
        status: 'rate_limited',
        syncedLines: [],
        plainText: null,
        source: 'LRCLIB',
        errorMessage: `Lyrics provider rate-limited. Please wait ${waitSec}s.`,
      };
    }

    if (!response.ok) {
      return {
        status: 'error',
        syncedLines: [],
        plainText: null,
        source: 'LRCLIB',
        errorMessage: 'Lyrics service temporarily unreachable.',
      };
    }

    const payload = (await response.json()) as {
      status?: string;
      candidates?: Array<Record<string, unknown>>;
    };
    const candidates = Array.isArray(payload?.candidates) ? payload.candidates : [];

    // Score and validate every candidate against the track metadata
    const validCandidates = candidates
      .map((cand) => ({
        cand,
        validation: validateLyricsCandidate(track, cand),
      }))
      .filter((item) => item.validation.isValid)
      .sort((a, b) => b.validation.score - a.validation.score);

    for (const { cand } of validCandidates) {
      if (typeof cand.syncedLyrics === 'string' && cand.syncedLyrics.trim()) {
        const parsedSynced = parseLrcLyrics(cand.syncedLyrics);
        if (parsedSynced.length >= 2) {
          const result: LyricsLookupResult = {
            status: 'synced',
            syncedLines: parsedSynced,
            plainText:
              typeof cand.plainLyrics === 'string' ? cand.plainLyrics.trim() : null,
            source: 'LRCLIB Verified Synced LRC',
          };
          lyricsCache.set(track.id, result);
          return result;
        }
      }
    }

    for (const { cand } of validCandidates) {
      if (typeof cand.plainLyrics === 'string' && cand.plainLyrics.trim()) {
        const result: LyricsLookupResult = {
          status: 'plain',
          syncedLines: [],
          plainText: cand.plainLyrics.trim(),
          source: 'LRCLIB Plain Lyrics',
        };
        lyricsCache.set(track.id, result);
        return result;
      }
    }

    const unavailableResult: LyricsLookupResult = {
      status: 'unavailable',
      syncedLines: [],
      plainText: null,
      source: 'LRCLIB',
    };
    lyricsCache.set(track.id, unavailableResult);
    return unavailableResult;
  } catch (err) {
    if (signal?.aborted) {
      return {
        status: 'unavailable',
        syncedLines: [],
        plainText: null,
        source: 'LRCLIB',
      };
    }
    return {
      status: 'error',
      syncedLines: [],
      plainText: null,
      source: 'LRCLIB',
      errorMessage:
        err instanceof Error ? err.message : 'Unable to load lyrics.',
    };
  }
}

export interface CompleteArtistProfileFetchResult {
  tracks: Track[];
  albums: SpotifyArtistAlbum[];
  meta?: SpotifyArtistRemoteMeta;
}

const artistProfileClientCache = new Map<string, CompleteArtistProfileFetchResult>();
const albumTracksClientCache = new Map<string, Track[]>();

/**
 * Fetches the complete artist profile from `/api/saavn/artist-profile`:
 * - Up to 80+ top and catalog songs by the artist
 * - All expanded multi-track Studio Albums & EPs with their full tracklists (`content.getAlbumDetails`)
 * - Official artist portrait, follower count, and similar artists
 */
export async function fetchArtistProfileComplete(
  artistName: string,
  signal?: AbortSignal
): Promise<CompleteArtistProfileFetchResult> {
  const cleanName = artistName.trim();
  const normKey = normalizeSearchText(cleanName);
  if (!normKey) {
    return { tracks: [], albums: [] };
  }

  const cached = artistProfileClientCache.get(normKey);
  if (cached) {
    return cached;
  }

  try {
    const response = await fetch(
      `/api/saavn/artist-profile?q=${encodeURIComponent(cleanName)}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      }
    );

    if (response.ok) {
      const data = (await response.json()) as {
        status?: string;
        artist?: {
          id?: string;
          name?: string;
          image?: string;
          followerCount?: number;
          subtitle?: string;
          dominantLanguage?: string;
        };
        topSongs?: Array<Record<string, unknown>>;
        albums?: Array<{
          albumid?: string;
          title?: string;
          year?: string;
          image?: string;
          primaryArtists?: string;
          isArtistPrimary?: boolean;
          songs?: Array<Record<string, unknown>>;
        }>;
        similarArtists?: Array<{ name?: string; image?: string }>;
      };

      const rawSongs = Array.isArray(data.topSongs) ? data.topSongs : [];
      const mappedSongs = deduplicateTracks(
        rawSongs
          .map((item) => mapSaavnTrackToDomain(item))
          .filter((item): item is Track => item !== null && Boolean(item.streamUrl)),
        true
      );

      const rawAlbums = Array.isArray(data.albums) ? data.albums : [];
      const mappedAlbums: SpotifyArtistAlbum[] = [];
      const allAlbumSongs: Track[] = [];

      rawAlbums.forEach((alb, idx) => {
        const albSongs = Array.isArray(alb.songs)
          ? deduplicateTracks(
              alb.songs
                .map((s) => mapSaavnTrackToDomain(s))
                .filter((s): s is Track => s !== null && Boolean(s.streamUrl)),
              true
            )
          : [];

        if (albSongs.length === 0) return;
        allAlbumSongs.push(...albSongs);

        const lead = albSongs[0];
        const title = (alb.title || lead.album || lead.title).trim();
        const isPrimary = alb.isArtistPrimary ?? true;
        const releaseType: 'Album' | 'Single & EP' | 'Appears On' = !isPrimary
          ? 'Appears On'
          : albSongs.length >= 2
          ? 'Album'
          : 'Single & EP';

        const subType: 'Album' | 'EP' | 'Single' | 'Appears On' = !isPrimary
          ? 'Appears On'
          : albSongs.length >= 6
          ? 'Album'
          : albSongs.length >= 2
          ? 'EP'
          : 'Single';

        mappedAlbums.push({
          id: `saavn-album:${alb.albumid || idx}`,
          saavnAlbumId: alb.albumid || undefined,
          title,
          artist: alb.primaryArtists || data.artist?.name || cleanName,
          artworkUrl: alb.image || lead.artworkUrl,
          ambientColors: lead.ambientColors,
          releaseType,
          subType,
          year: String(alb.year || lead.releaseYear || '2024'),
          tracks: albSongs,
          totalDurationSeconds: albSongs.reduce(
            (acc, t) => acc + (t.durationSeconds || 0),
            0
          ),
          isArtistPrimary: isPrimary,
        });
      });

      const relatedArtists: SpotifyRelatedArtist[] = Array.isArray(data.similarArtists)
        ? data.similarArtists
            .filter((s) => Boolean(s?.name))
            .map((s, i) => ({
              name: String(s.name).trim(),
              artworkUrl: s.image || undefined,
              ambientColors:
                i % 2 === 0
                  ? (['#3B1D7A', '#A78BFA'] as [string, string])
                  : (['#2E184A', '#C4B5FD'] as [string, string]),
              genre:
                data.artist?.dominantLanguage === 'hindi'
                  ? 'Hindi'
                  : data.artist?.dominantLanguage === 'english'
                  ? 'Global Pop'
                  : 'Punjabi',
            }))
        : [];

      const combinedTracks = deduplicateTracks(
        [...mappedSongs, ...allAlbumSongs],
        true
      );

      if (combinedTracks.length > 0 || mappedAlbums.length > 0) {
        const result: CompleteArtistProfileFetchResult = {
          tracks: combinedTracks,
          albums: mappedAlbums,
          meta: {
            name: data.artist?.name || cleanName,
            image: data.artist?.image || undefined,
            followerCount: data.artist?.followerCount || undefined,
            subtitle: data.artist?.subtitle || undefined,
            relatedArtists,
          },
        };
        artistProfileClientCache.set(normKey, result);
        return result;
      }
    }
  } catch {
    // Fall back to direct catalog search below
  }

  // Fallback if /api/saavn/artist-profile fails or returns empty
  const fallbackOutcome = await querySaavnCatalogWithStatus(cleanName, 30, 1, signal);
  return {
    tracks: fallbackOutcome.tracks,
    albums: [],
  };
}

/**
 * Fetches the full tracklist for an album on demand via `/api/saavn/album`.
 */
export async function fetchAlbumTracksById(
  saavnAlbumId: string | undefined,
  albumTitle: string,
  artistName: string,
  signal?: AbortSignal
): Promise<Track[]> {
  const cleanId = (saavnAlbumId || '').replace(/^saavn-album:/i, '').trim();
  const cacheKey = cleanId || `${normalizeSearchText(albumTitle)}:${normalizeSearchText(artistName)}`;
  const cached = albumTracksClientCache.get(cacheKey);
  if (cached && cached.length > 0) {
    return cached;
  }

  try {
    const params = new URLSearchParams();
    if (/^\d+$/.test(cleanId)) {
      params.set('albumid', cleanId);
    }
    params.set('q', `${albumTitle} ${artistName}`.trim());

    const res = await fetch(`/api/saavn/album?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });

    if (res.ok) {
      const payload = (await res.json()) as {
        songs?: Array<Record<string, unknown>>;
      };
      const rawSongs = Array.isArray(payload.songs) ? payload.songs : [];
      const mapped = deduplicateTracks(
        rawSongs
          .map((s) => mapSaavnTrackToDomain(s))
          .filter((s): s is Track => s !== null && Boolean(s.streamUrl)),
        true
      );
      if (mapped.length > 0) {
        albumTracksClientCache.set(cacheKey, mapped);
        return mapped;
      }
    }
  } catch {
    // Ignore error and return empty
  }

  return [];
}

