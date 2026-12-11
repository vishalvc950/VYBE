/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Home,
  Search,
  Library,
  Settings,
  Play,
  Pause,
  Heart,
  RefreshCw,
  X,
  FolderOpen,
  Disc3,
  Clock,
  AlertCircle,
  Sparkles,
  ExternalLink,
  Shuffle,
  Check,
  CheckCircle2,
  PlusCircle,
  WifiOff,
} from 'lucide-react';
import {
  INITIAL_PLAYLISTS,
  INITIAL_TRACKS,
  Playlist,
  RepeatMode,
  SpotifyArtistAlbum,
  SpotifyArtistRemoteMeta,
  Track,
  appendInfiniteRecommendationsToQueue,
  appendToQueue,
  areSameSongTitle,
  buildSpotifyArtistProfileData,
  classifyTrackToneProfile,
  createArtworkDataUri,
  createCanonicalTrackKey,
  createShuffledOrder,
  deduplicateTracks,
  filterAndSortTracks,
  formatDuration,
  getCanonicalSongTitleKey,
  getSpotifyDailyDateKey,
  insertPlayNext,
  normalizeSearchText,
  parseArtistNames,
  rankDailySpotifyTracks,
  removeQueueIndex,
  reorderQueue,
  resolveFuzzyMusicQuery,
  resolveKeyboardShortcutAction,
  scoreTrackSearchRelevance,
  shuffleAndDiversifyGenZTracks,
  shuffleTracksWithToneWeight,
} from './domain/musicLogic';
import {
  UserTasteProfile,
} from './domain/radioEngine';
import {
  DynamicUserTasteProfile,
  PersonalizedRecommendationShelf,
  PlaybackSourceType,
  ScoredTrackRecommendation,
  SerializedUserTasteProfile,
  createDynamicUserTasteProfile,
  deserializeDynamicTasteProfile,
  getUserProfileConfidence,
  rankAndDiversifyCandidates,
  recordListeningBehaviorEvent,
  scoreCandidateTrackHybrid,
  serializeDynamicTasteProfile,
  toRadioUserTasteProfile,
} from './domain/recommendationEngine';
import {
  AUTOPLAY_BATCH_SIZE,
  AUTOPLAY_REPLENISH_THRESHOLD,
  QueueTier,
  TwoTierQueueState,
  addTrackToManualQueue,
  advanceTwoTierQueue,
  appendAutoplayRecommendations,
  clearAllUpcomingTiers,
  clearManualQueueOnly,
  createTwoTierQueueState,
  flattenTwoTierQueue,
  moveTrackInTwoTierQueue,
  playNextInManualQueue,
  pruneAndRerankAutoplayForVibe,
  removeTrackFromTier,
  rerankAutoplayQueueWithSessionSignals,
  selectTrackFromTier,
  shouldReplenishAutoplay,
  stepBackTwoTierQueue,
} from './domain/twoTierQueue';
import {
  EARLY_SKIP_THRESHOLD_SEC,
  SessionVibeFeedback,
  createSessionVibeFeedback,
  hasVibeBucketChanged,
  recordEarlySkipVibeSignal,
  recordPositiveSessionTrack,
} from './domain/vibeEngine';
import {
  computeCrossfadeWindow,
  getNextUpcomingTrack,
} from './domain/playbackTransition';
import { getOrCreateTrackWavUrl } from './utils/audioEngine';
import {
  OfflineTrackRecord,
  downloadTrackForOffline,
  getCachedOfflineBlobUrlSync,
  hydrateOfflineAudioStore,
  loadOfflineManifestSync,
  removeTrackFromOffline,
} from './utils/offlineStorage';
import {
  LyricsLookupResult,
  ProviderStatus,
  SpellcheckResult,
  checkSearchSpellingWithGoogle,
  clearProviderRuntimeCaches,
  clearTasteProfileOnServer,
  fetchArtistProfileComplete,
  fetchAudiusTrending,
  fetchChartCategoryTracks,
  fetchDailyPopularSpotifyTracks,
  fetchGenZRecommendations,
  fetchInfiniteQueueRecommendations,
  fetchLyricsForTrack,
  fetchPersonalizedHomeRecommendations,
  fetchTasteProfileFromServer,
  searchAudiusTracks,
  shuffleDailyTopSongsPool,
  syncTasteProfileToServer,
} from './services/audiusProvider';
import {
  AmbientGlow,
  ArtworkImage,
  ClickableArtistNames,
  EqualizerGlyph,
  GlassIconButton,
  GlassSurface,
} from './components/GlassComponents';
import { ArtistProfileView } from './components/ArtistProfileView';
import { DesktopSpotifyPlayerBar, FloatingMiniPlayer, NowPlayingCanvas } from './components/NowPlayingCanvas';
import { LibraryAndPlaylistsView } from './components/LibraryAndPlaylistsView';
import { AppSettings, SettingsAndAndroidView } from './components/SettingsAndAndroidView';
import {
  applySettingsUpdate,
  getProfileInitial,
  normalizeAppSettings,
} from './domain/settingsLogic';
import { TrackActionsMenu } from './components/TrackActionsMenu';

type ActiveScreen = 'discover' | 'search' | 'library' | 'settings';
type SearchScope = 'all' | 'songs' | 'artists' | 'albums' | 'playlists';
type ChartCategory = 'Punjabi' | 'Hindi' | 'India' | 'Global';

const STORAGE_KEYS = {
  USER_ID: 'vybe.userId.v1',
  TASTE_PROFILE_PREFIX: 'vybe.tasteProfile.v2:',
  LIKED: 'vybe.likedTrackIds.v3',
  PLAYLISTS: 'vybe.playlists.v3',
  HISTORY: 'vybe.historyIds.v3',
  RECENT_SEARCHES: 'vybe.recentSearches.v4',
  SETTINGS: 'vybe.settings.v4',
  LAST_SESSION: 'vybe.lastSession.v1',
  FOLLOWED_ARTISTS: 'vybe.followedArtists.v1',
};

function getOrCreateCurrentUserId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_KEYS.USER_ID);
    if (existing && /^[a-zA-Z0-9._:-]{4,128}$/.test(existing)) {
      return existing;
    }
    const generated = `vybe-user-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    localStorage.setItem(STORAGE_KEYS.USER_ID, generated);
    return generated;
  } catch {
    return 'vybe-user-local';
  }
}

const DISCOVERY_SUGGESTIONS = [
  'Shubh',
  'Karan Aujla',
  'Talwiinder',
  'Anuv Jain',
  'AP Dhillon',
  'Diljit Dosanjh',
  'Mitraz',
  'The Weeknd',
];

function loadJsonFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  // Navigation state
  const [activeScreen, setActiveScreen] = useState<ActiveScreen>('discover');
  const previousScreenRef = useRef<ActiveScreen>('discover');
  const [isFullScreenPlayerOpen, setIsFullScreenPlayerOpen] = useState(false);
  const [homeContentTab, setHomeContentTab] = useState<'All' | 'Music' | 'Podcasts'>('All');
  const [showAllJumpBackIn, setShowAllJumpBackIn] = useState(false);

  const navigateToScreen = useCallback((next: ActiveScreen) => {
    setSelectedArtistName(null);
    setActiveScreen((curr) => {
      if (next === 'settings' && curr !== 'settings') {
        previousScreenRef.current = curr;
      }
      return next;
    });
  }, []);

  // Settings state (normalized with Spotify Settings fields + preserved VYBE fields)
  const [settings, setSettings] = useState<AppSettings>(() =>
    normalizeAppSettings(loadJsonFromStorage<Partial<AppSettings>>(STORAGE_KEYS.SETTINGS, {}))
  );

  // Freshly shuffled Gen-Z initial seed on every launch so no two launches start identically
  const [launchSeedTracks] = useState<Track[]>(() =>
    shuffleAndDiversifyGenZTracks(INITIAL_TRACKS, Math.random)
  );

  // Catalogue & Online Gen-Z Discovery state
  const [catalogue, setCatalogue] = useState<Track[]>(launchSeedTracks);
  const [recommendedFeed, setRecommendedFeed] = useState<Track[]>(launchSeedTracks);
  const [isLoadingRecommended, setIsLoadingRecommended] = useState(false);
  const [popularSpotifyTracks, setPopularSpotifyTracks] = useState<Track[]>(() =>
    rankDailySpotifyTracks(INITIAL_TRACKS, getSpotifyDailyDateKey(), 'Popular', 6)
  );
  const [audiusTrending, setAudiusTrending] = useState<Track[]>(() =>
    rankDailySpotifyTracks(INITIAL_TRACKS, getSpotifyDailyDateKey(), 'Trending', 6)
  );
  const [isLoadingTrending, setIsLoadingTrending] = useState(false);
  const [providerNotice, setProviderNotice] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [genreSearchTracks, setGenreSearchTracks] = useState<Track[]>([]);
  const [isLoadingGenre, setIsLoadingGenre] = useState(false);
  const [recommendedViewMode, setRecommendedViewMode] = useState<'list' | 'grid'>('list');

  // Top Songs (Spotify Daily Charts) state
  const [chartCategory, setChartCategory] = useState<ChartCategory>('Punjabi');
  const [chartTracks, setChartTracks] = useState<Track[]>(() =>
    rankDailySpotifyTracks(INITIAL_TRACKS, getSpotifyDailyDateKey(), 'Punjabi', 6)
  );
  const [isLoadingCharts, setIsLoadingCharts] = useState(false);
  const [isShufflingTopSongs, setIsShufflingTopSongs] = useState(false);
  const [isTopSongsShuffled, setIsTopSongsShuffled] = useState(false);
  const [chartError, setChartError] = useState<string | null>(null);

  // Search state (debounced + multi-stage + stale request cancellation)
  const [searchQuery, setSearchQuery] = useState('');
  const [forceLiteralQuery, setForceLiteralQuery] = useState(false);
  const [searchScope, setSearchScope] = useState<SearchScope>('all');
  const [remoteSearchResults, setRemoteSearchResults] = useState<Track[]>([]);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);
  const [searchStatus, setSearchStatus] = useState<ProviderStatus>('empty');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [spellSuggestion, setSpellSuggestion] = useState<SpellcheckResult | null>(null);
  const [searchRetryTick, setSearchRetryTick] = useState(0);

  // Authentic user search history (starts empty or from user's saved searches)
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    loadJsonFromStorage<string[]>(STORAGE_KEYS.RECENT_SEARCHES, [])
  );

  // Durable Library state (Liked, Playlists, Genuine Playback History)
  const [likedTrackIds, setLikedTrackIds] = useState<string[]>(() =>
    loadJsonFromStorage<string[]>(STORAGE_KEYS.LIKED, [INITIAL_TRACKS[0].id])
  );
  const [playlists, setPlaylists] = useState<Playlist[]>(() =>
    loadJsonFromStorage<Playlist[]>(STORAGE_KEYS.PLAYLISTS, INITIAL_PLAYLISTS)
  );
  // Genuine playback history — only recorded when the user actually plays a track
  const [recentlyPlayedIds, setRecentlyPlayedIds] = useState<string[]>(() =>
    loadJsonFromStorage<string[]>(STORAGE_KEYS.HISTORY, [])
  );

  // Offline Streaming Downloads (IndexedDB + localStorage manifest)
  const [offlineRecords, setOfflineRecords] = useState<OfflineTrackRecord[]>(() =>
    loadOfflineManifestSync()
  );
  const [downloadingTrackIds, setDownloadingTrackIds] = useState<string[]>([]);

  // Spotify Artist Profile View State
  const [selectedArtistName, setSelectedArtistName] = useState<string | null>(null);
  const [artistRemoteTracks, setArtistRemoteTracks] = useState<Track[]>([]);
  const [artistRemoteAlbums, setArtistRemoteAlbums] = useState<SpotifyArtistAlbum[]>([]);
  const [artistRemoteMeta, setArtistRemoteMeta] = useState<SpotifyArtistRemoteMeta | undefined>(
    undefined
  );
  const [isLoadingArtistProfile, setIsLoadingArtistProfile] = useState<boolean>(false);
  const [followedArtists, setFollowedArtists] = useState<string[]>(() =>
    loadJsonFromStorage<string[]>(STORAGE_KEYS.FOLLOWED_ARTISTS, ['Talwiinder', 'Shubh', 'Karan Aujla'])
  );

  // Single Authoritative Two-Tier Playback Queue Controller State
  const [twoTierQueue, setTwoTierQueue] = useState<TwoTierQueueState>(() =>
    createTwoTierQueueState(launchSeedTracks, 'Gen-Z Mix', true)
  );
  const [queueSource, setQueueSource] = useState<string>('Gen-Z Mix');
  const [queueEnded, setQueueEnded] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(
    launchSeedTracks[0]?.durationSeconds || INITIAL_TRACKS[0].durationSeconds
  );
  const [volume, setVolume] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [shuffle, setShuffle] = useState<boolean>(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(settings.defaultRepeatMode);
  const [audioStatusNote, setAudioStatusNote] = useState<string | null>(null);
  const [isRadioMode, setIsRadioMode] = useState<boolean>(false);
  const [isStartingRadio, setIsStartingRadio] = useState<boolean>(false);
  const [isReplenishingAutoplay, setIsReplenishingAutoplay] = useState<boolean>(false);

  // LRCLIB Synchronized Lyrics State (Part 4)
  const [lyricsLoading, setLyricsLoading] = useState<boolean>(false);
  const [lyricsResult, setLyricsResult] = useState<LyricsLookupResult | null>(null);
  const [lyricsRetryTick, setLyricsRetryTick] = useState<number>(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const deckARef = useRef<HTMLAudioElement | null>(null);
  const deckBRef = useRef<HTMLAudioElement | null>(null);
  const activeDeckIdRef = useRef<'A' | 'B'>('A');
  const preloadedStandbyTrackIdRef = useRef<string | null>(null);
  const skipNextSrcReloadForTrackIdRef = useRef<string | null>(null);
  const crossfadeStateRef = useRef<{
    active: boolean;
    incomingTrackId: string | null;
    incomingTrack: Track | null;
    handoffCompleted: boolean;
  }>({
    active: false,
    incomingTrackId: null,
    incomingTrack: null,
    handoffCompleted: false,
  });
  const sessionVibeFeedbackRef = useRef<SessionVibeFeedback>(createSessionVibeFeedback());
  const quickImportInputRef = useRef<HTMLInputElement | null>(null);
  const consecutiveErrorCountRef = useRef<number>(0);
  const searchSeqRef = useRef<number>(0);
  const isRefillingQueueRef = useRef<boolean>(false);
  const inFlightReplenishRef = useRef<Promise<Track[]> | null>(null);
  const replenishGenRef = useRef<number>(0);
  const hasUserInteractedRef = useRef<boolean>(false);
  const twoTierQueueRef = useRef<TwoTierQueueState>(twoTierQueue);
  const { queue, currentIndex } = useMemo(
    () => flattenTwoTierQueue(twoTierQueue),
    [twoTierQueue]
  );
  const queueRef = useRef<Track[]>(queue);
  const currentIndexRef = useRef<number>(currentIndex);
  const recentlyPlayedIdsRef = useRef<string[]>(recentlyPlayedIds);

  // Session-wide sets to guarantee no track (or same-titled song from another uploader) is ever queued or played twice
  const playedAndSeenKeysRef = useRef<Set<string>>(
    new Set(
      INITIAL_TRACKS.flatMap((t) => [t.id, getCanonicalSongTitleKey(t)].filter(Boolean))
    )
  );
  const playedSessionKeysRef = useRef<Set<string>>(new Set());
  const sessionPlayedTracksRef = useRef<Track[]>([]);
  // Persistent seed anchor for Song Radio so subsequent queue refills never drift away from the original seed track
  const radioSeedTrackRef = useRef<Track | null>(null);
  const currentUserIdRef = useRef<string>(getOrCreateCurrentUserId());
  const sessionIdRef = useRef<string>(`sess-${Date.now().toString(36)}`);

  // Dynamic User Music Taste Profile (persisted per-user in localStorage & synced to /api/recommendations/profile)
  const dynamicTasteProfileRef = useRef<DynamicUserTasteProfile>(
    (() => {
      const uid = currentUserIdRef.current;
      const raw = loadJsonFromStorage<SerializedUserTasteProfile | null>(
        `${STORAGE_KEYS.TASTE_PROFILE_PREFIX}${uid}`,
        null
      );
      const prof = raw
        ? deserializeDynamicTasteProfile(raw, uid)
        : createDynamicUserTasteProfile(uid, likedTrackIds, settings.personalizationEnabled ?? true);
      prof.personalizationEnabled = settings.personalizationEnabled ?? true;
      return prof;
    })()
  );
  const userTasteProfileRef = useRef<UserTasteProfile>(
    toRadioUserTasteProfile(dynamicTasteProfileRef.current)
  );
  const [tasteProfileVersion, setTasteProfileVersion] = useState<number>(0);
  const [personalizedHomeSections, setPersonalizedHomeSections] = useState<
    PersonalizedRecommendationShelf[]
  >([]);
  const [dislikedTrackIds, setDislikedTrackIds] = useState<string[]>(() =>
    Array.from(dynamicTasteProfileRef.current.dislikedTrackIds)
  );

  // Real playback duration tracker so skips (<15s), previews, and completions (>=75% or >=180s) are measured accurately
  const activePlaybackTrackerRef = useRef<{
    track: Track | null;
    startedAtMs: number;
    maxPositionSec: number;
    source: PlaybackSourceType;
    completedRecorded: boolean;
  }>({
    track: null,
    startedAtMs: 0,
    maxPositionSec: 0,
    source: 'unknown',
    completedRecorded: false,
  });

  const persistDynamicTasteProfile = useCallback(() => {
    const prof = dynamicTasteProfileRef.current;
    userTasteProfileRef.current = toRadioUserTasteProfile(prof);
    setDislikedTrackIds(Array.from(prof.dislikedTrackIds));
    setTasteProfileVersion((v) => v + 1);
    try {
      const serialized = serializeDynamicTasteProfile(prof);
      localStorage.setItem(
        `${STORAGE_KEYS.TASTE_PROFILE_PREFIX}${prof.userId}`,
        JSON.stringify(serialized)
      );
    } catch {
      // Ignore storage quota errors
    }
    void syncTasteProfileToServer(prof);
  }, []);

  twoTierQueueRef.current = twoTierQueue;
  queueRef.current = queue;
  currentIndexRef.current = currentIndex;
  recentlyPlayedIdsRef.current = recentlyPlayedIds;

  const currentTrack: Track | null = twoTierQueue.currentTrack;

  // Map UI sourceLabel to structured PlaybackSourceType
  const mapLabelToPlaybackSource = useCallback((sourceLabel?: string): PlaybackSourceType => {
    if (!sourceLabel) return 'unknown';
    const lower = sourceLabel.toLowerCase();
    if (lower === 'search') return 'search';
    if (lower.includes('radio')) return 'song_radio';
    if (lower.includes('recommended') || lower.includes('mix') || lower.includes('because')) {
      return 'recommendation';
    }
    if (lower.includes('recently played')) return 'recently_played';
    if (lower.includes('artist')) return 'artist_page';
    if (lower.includes('album')) return 'album';
    if (lower.includes('chart') || lower.includes('popular') || lower.includes('trending')) {
      return 'chart';
    }
    return 'playlist';
  }, []);

  // Record genuine playback start into Recently Played, session-wide non-repeat sets, and playback tracker
  // Note: Completion counts are only incremented when actual playback reaches >=75% or natural end!
  const recordGenuinePlay = useCallback(
    (track: Track, sourceLabel?: string) => {
      if (!track) return;
      const titleKey = getCanonicalSongTitleKey(track);
      playedSessionKeysRef.current.add(track.id);
      playedAndSeenKeysRef.current.add(track.id);
      if (titleKey) {
        playedSessionKeysRef.current.add(titleKey);
        playedAndSeenKeysRef.current.add(titleKey);
      }
      if (!sessionPlayedTracksRef.current.some((t) => t.id === track.id)) {
        sessionPlayedTracksRef.current.push(track);
      }

      const playbackSource = mapLabelToPlaybackSource(sourceLabel);
      const prevTracker = activePlaybackTrackerRef.current;
      const isSameTrackReplay =
        prevTracker.track?.id === track.id && prevTracker.maxPositionSec >= 25;

      activePlaybackTrackerRef.current = {
        track,
        startedAtMs: Date.now(),
        maxPositionSec: 0,
        source: playbackSource,
        completedRecorded: false,
      };

      const prof = dynamicTasteProfileRef.current;
      recordListeningBehaviorEvent(prof, {
        sessionId: sessionIdRef.current,
        eventType: isSameTrackReplay
          ? 'song_replayed'
          : playbackSource === 'search'
          ? 'played_from_search'
          : 'song_started',
        track,
        playbackDurationSec: isSameTrackReplay ? prevTracker.maxPositionSec : 0,
        totalDurationSec: track.durationSeconds || 180,
        source: playbackSource,
        isReplay: isSameTrackReplay,
      });
      persistDynamicTasteProfile();

      setRecentlyPlayedIds((prev) => {
        if (prev[0] === track.id) return prev;
        const filtered = prev.filter((id) => id !== track.id);
        return [track.id, ...filtered].slice(0, 20);
      });
    },
    [mapLabelToPlaybackSource, persistDynamicTasteProfile]
  );

  // Save search term to recent history when user explicitly selects a result or presses Enter
  const recordSearchHistoryTerm = useCallback((term: string) => {
    const clean = term.trim().replace(/\s+/g, ' ');
    if (clean.length < 2) return;
    setRecentSearches((prev) =>
      [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 8)
    );
  }, []);

  // Persist durable library & settings changes and sync likedTrackIds to DynamicUserTasteProfile
  useEffect(() => {
    dynamicTasteProfileRef.current.likedTrackIds = new Set(likedTrackIds);
    userTasteProfileRef.current.likedTrackIds = new Set(likedTrackIds);
    try {
      localStorage.setItem(STORAGE_KEYS.LIKED, JSON.stringify(likedTrackIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [likedTrackIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PLAYLISTS, JSON.stringify(playlists));
    } catch {
      // Ignore storage quota errors
    }
  }, [playlists]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(recentlyPlayedIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [recentlyPlayedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.RECENT_SEARCHES, JSON.stringify(recentSearches));
    } catch {
      // Ignore storage quota errors
    }
  }, [recentSearches]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.FOLLOWED_ARTISTS, JSON.stringify(followedArtists));
    } catch {
      // Ignore storage quota errors
    }
  }, [followedArtists]);

  // Hydrate offline audio blobs from IndexedDB on startup so downloaded songs stream immediately offline
  useEffect(() => {
    hydrateOfflineAudioStore().then((records) => {
      setOfflineRecords(records);
      if (records.length > 0) {
        const cachedTracks = records.map((r) => r.track);
        setCatalogue((prev) => deduplicateTracks([...prev, ...cachedTracks], false));
      }
    });
  }, []);

  // Fetch full artist discography, studio albums & all songs when user opens a Spotify Artist Profile
  useEffect(() => {
    if (!selectedArtistName) {
      setArtistRemoteTracks([]);
      setArtistRemoteAlbums([]);
      setArtistRemoteMeta(undefined);
      setIsLoadingArtistProfile(false);
      return;
    }

    const controller = new AbortController();
    setIsLoadingArtistProfile(true);
    setArtistRemoteTracks([]);
    setArtistRemoteAlbums([]);
    setArtistRemoteMeta(undefined);

    fetchArtistProfileComplete(selectedArtistName, controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      setIsLoadingArtistProfile(false);
      setArtistRemoteTracks(res.tracks);
      setArtistRemoteAlbums(res.albums);
      setArtistRemoteMeta(res.meta);
      if (res.tracks.length > 0) {
        setCatalogue((prev) => deduplicateTracks([...prev, ...res.tracks], false));
      }
    });

    return () => controller.abort();
  }, [selectedArtistName]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
    const root = document.documentElement;
    const prefersLight =
      settings.theme === 'light' ||
      (settings.theme === 'system' &&
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: light)').matches);
    if (prefersLight) {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
    const opacity = (0.35 + (settings.glassIntensity / 100) * 0.48).toFixed(2);
    const blurPx = `${Math.round(8 + (settings.glassIntensity / 100) * 28)}px`;
    root.style.setProperty('--glass-opacity', opacity);
    root.style.setProperty('--glass-blur', blurPx);
  }, [settings]);

  // Load Personalized Home Recommendations (adapting to DynamicUserTasteProfile or cold-start discovery)
  const loadGenZRecommendations = useCallback(async (refreshSpotlightQueue = false) => {
    setIsLoadingRecommended(true);
    const prof = dynamicTasteProfileRef.current;
    prof.personalizationEnabled = settings.personalizationEnabled ?? true;

    const [personalizedRes, genzRes] = await Promise.all([
      fetchPersonalizedHomeRecommendations(prof, catalogue, 10),
      fetchGenZRecommendations(8),
    ]);
    setIsLoadingRecommended(false);

    const rankedTracks =
      personalizedRes.status === 'success' &&
      personalizedRes.data.primaryRecommended.length > 0
        ? personalizedRes.data.primaryRecommended.map((item) => item.track)
        : genzRes.data;

    if (personalizedRes.data.sections.length > 0) {
      setPersonalizedHomeSections(personalizedRes.data.sections);
    }

    if (rankedTracks.length > 0) {
      setRecommendedFeed(rankedTracks);
      setCatalogue((prev) =>
        deduplicateTracks([...rankedTracks, ...genzRes.data, ...prev], false)
      );

      // On fresh app launch (before user manually starts playback), refresh the Hero Spotlight & Autoplay Queue too
      if (refreshSpotlightQueue && !hasUserInteractedRef.current) {
        for (const t of rankedTracks) {
          playedAndSeenKeysRef.current.add(t.id);
          const tk = getCanonicalSongTitleKey(t);
          if (tk) playedAndSeenKeysRef.current.add(tk);
        }
        const rawInitialTwoTier = createTwoTierQueueState(rankedTracks, 'Gen-Z Mix', true);
        const { state: initialTwoTier } = pruneAndRerankAutoplayForVibe(
          rawInitialTwoTier,
          rankedTracks[0],
          dynamicTasteProfileRef.current,
          sessionVibeFeedbackRef.current
        );
        radioSeedTrackRef.current = rankedTracks[0];
        twoTierQueueRef.current = initialTwoTier;
        setTwoTierQueue(initialTwoTier);
        setDuration(rankedTracks[0].durationSeconds);
      }
    }
  }, [catalogue, settings.personalizationEnabled]);

  // Load Spotify Daily Popular Songs (locked per YYYY-MM-DD calendar day from Spotify)
  const loadPopularFromSpotifyDaily = useCallback(async () => {
    const res = await fetchDailyPopularSpotifyTracks(6);
    if (res.status === 'success' && res.data.length > 0) {
      setPopularSpotifyTracks(res.data);
      setCatalogue((prev) => deduplicateTracks([...prev, ...res.data], false));
    }
  }, []);

  // Load Spotify Daily Trending Songs (locked per YYYY-MM-DD calendar day from Spotify)
  const loadTrendingFromAudius = useCallback(async () => {
    setIsLoadingTrending(true);
    setProviderNotice(null);
    const res = await fetchAudiusTrending(8);
    setIsLoadingTrending(false);

    if (res.status === 'success' && res.data.length > 0) {
      setAudiusTrending(res.data);
      setCatalogue((prev) => deduplicateTracks([...prev, ...res.data], false));
    } else if (res.errorMessage) {
      setProviderNotice(res.errorMessage);
    }
  }, []);

  // Hydrate server-side user taste profile on launch & load initial feeds
  useEffect(() => {
    clearProviderRuntimeCaches();
    const uid = currentUserIdRef.current;
    fetchTasteProfileFromServer(uid).then((remoteProf) => {
      if (
        remoteProf &&
        remoteProf.totalMeaningfulEvents >
          dynamicTasteProfileRef.current.totalMeaningfulEvents
      ) {
        remoteProf.personalizationEnabled = settings.personalizationEnabled ?? true;
        dynamicTasteProfileRef.current = remoteProf;
        userTasteProfileRef.current = toRadioUserTasteProfile(remoteProf);
        setDislikedTrackIds(Array.from(remoteProf.dislikedTrackIds));
        setTasteProfileVersion((v) => v + 1);
      }
    });
    void loadGenZRecommendations(true);
    void loadPopularFromSpotifyDaily();
    void loadTrendingFromAudius();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load Top Charts when chartCategory changes
  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingCharts(true);
    setIsTopSongsShuffled(false);
    setChartError(null);

    fetchChartCategoryTracks(chartCategory, 6, controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      setIsLoadingCharts(false);
      if (res.status === 'success') {
        setChartTracks(res.data);
        setCatalogue((prev) => deduplicateTracks([...prev, ...res.data], false));
      } else if (res.errorMessage) {
        setChartError(res.errorMessage);
      }
    });

    return () => controller.abort();
  }, [chartCategory]);

  // Immediately shuffle today's daily-synced Spotify Top 50 tracks for the active region
  // while strictly preserving the daily (YYYY-MM-DD) Spotify sync constraint
  const handleShuffleAllTopSongs = useCallback(async () => {
    hasUserInteractedRef.current = true;
    setIsShufflingTopSongs(true);
    setChartError(null);

    try {
      const currentDisplayIds = new Set(chartTracks.map((t) => t.id));
      const { dateKey, displayTracks, queueTracks } = await shuffleDailyTopSongsPool(
        chartCategory,
        currentDisplayIds,
        6
      );

      if (displayTracks.length > 0) {
        setChartTracks(displayTracks);
        setIsTopSongsShuffled(true);
        setCatalogue((prev) => deduplicateTracks([...prev, ...queueTracks], false));

        const activeQueue = queueTracks.length > 0 ? queueTracks : displayTracks;
        const leadTrack = activeQueue[0];
        recordGenuinePlay(leadTrack);
        for (const t of activeQueue) {
          playedAndSeenKeysRef.current.add(t.id);
          const tk = getCanonicalSongTitleKey(t);
          if (tk) playedAndSeenKeysRef.current.add(tk);
        }

        radioSeedTrackRef.current = leadTrack;
        setIsRadioMode(false);
        setShuffle(true);
        const shuffledState: TwoTierQueueState = {
          history: [],
          currentTrack: leadTrack,
          manualQueue: twoTierQueueRef.current.manualQueue.filter((t) => t.id !== leadTrack.id),
          contextQueue: activeQueue.slice(1),
          autoplayQueue: [],
          contextSourceLabel: `Top 50 · ${chartCategory}`,
        };
        twoTierQueueRef.current = shuffledState;
        setTwoTierQueue(shuffledState);
        setQueueSource(`Top 50 · ${chartCategory} (Shuffled)`);
        setQueueEnded(false);
        setIsPlaying(true);
        setAudioStatusNote(
          `Shuffled Top 50 · ${chartCategory}`
        );
        setTimeout(() => setAudioStatusNote(null), 3500);
      }
    } finally {
      setIsShufflingTopSongs(false);
    }
  }, [chartCategory, chartTracks, recordGenuinePlay]);

  // Load Gen-Z genre-specific tracks when user clicks a genre pill on Home
  useEffect(() => {
    if (categoryFilter === 'All') {
      setGenreSearchTracks([]);
      setIsLoadingGenre(false);
      return;
    }
    const controller = new AbortController();
    setIsLoadingGenre(true);
    const genZCategoryQueryMap: Record<string, string> = {
      Punjabi: 'Shubh Karan Aujla AP Dhillon Diljit Dosanjh Talwiinder',
      Hindi: 'Anuv Jain Aditya Rikhari Mitraz Seedhe Maut Krsna',
      Pop: 'Diljit Dosanjh Kinni Kinni Karan Aujla Softly AP Dhillon With You',
      'Hip-Hop': 'Shubh King Shit Navaan Sandhu Arjan Dhillon MXRCI Seedhe Maut',
      Chill: 'Talwiinder Anuv Jain Husn Mitraz Prateek Kuhad',
      Electronic: 'Karan Aujla Ikky AP Dhillon Brown Munde Diljit Dosanjh',
      Indie: 'Anuv Jain Talwiinder Aditya Rikhari Mitraz Prateek Kuhad',
    };
    const targetQuery = genZCategoryQueryMap[categoryFilter] || `${categoryFilter} Gen Z hits`;
    searchAudiusTracks(targetQuery, 10, controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      setIsLoadingGenre(false);
      if (res.status === 'success') {
        const shuffledGenre = shuffleAndDiversifyGenZTracks(res.data, Math.random);
        setGenreSearchTracks(shuffledGenre);
        setCatalogue((prev) => deduplicateTracks([...prev, ...shuffledGenre], false));
      }
    });
    return () => controller.abort();
  }, [categoryFilter]);

  // Lookup synchronized lyrics on LRCLIB when currentTrack changes (Part 4)
  useEffect(() => {
    if (!currentTrack) {
      setLyricsResult(null);
      setLyricsLoading(false);
      return;
    }

    const controller = new AbortController();
    setLyricsLoading(true);

    fetchLyricsForTrack(currentTrack, controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      setLyricsResult(res);
      setLyricsLoading(false);
    });

    return () => controller.abort();
  }, [currentTrack?.id, lyricsRetryTick]);

  // Global keyboard shortcuts are registered below with latest playback handlers ref

  // Multi-Stage Debounced Search + Google Search Grounding spell-check
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setRemoteSearchResults([]);
      setIsSearchingRemote(false);
      setSearchStatus('empty');
      setSearchError(null);
      setSpellSuggestion(null);
      return;
    }

    const requestSeq = ++searchSeqRef.current;
    const instantFuzzy = resolveFuzzyMusicQuery(trimmed);

    if (!forceLiteralQuery && instantFuzzy.isCorrected) {
      setSpellSuggestion({
        originalQuery: trimmed,
        correctedQuery: instantFuzzy.correctedQuery,
        isCorrected: true,
        hint: 'Smart spell-correction',
        sources: [],
      });
    } else if (forceLiteralQuery) {
      setSpellSuggestion(null);
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearchingRemote(true);
      setSearchError(null);

      const queryToRun = forceLiteralQuery ? trimmed : trimmed;
      const [res, spellRes] = await Promise.all([
        searchAudiusTracks(queryToRun, 16, controller.signal),
        forceLiteralQuery
          ? Promise.resolve<SpellcheckResult>({
              originalQuery: trimmed,
              correctedQuery: trimmed,
              isCorrected: false,
              sources: [],
            })
          : checkSearchSpellingWithGoogle(trimmed, controller.signal),
      ]);

      if (controller.signal.aborted || requestSeq !== searchSeqRef.current) return;

      let mergedRemote: Track[] = res.status === 'success' ? res.data : [];
      let finalStatus: ProviderStatus = res.status;
      let finalError = res.errorMessage || null;

      if (
        !forceLiteralQuery &&
        spellRes.isCorrected &&
        spellRes.correctedQuery &&
        normalizeSearchText(spellRes.correctedQuery) !== normalizeSearchText(trimmed)
      ) {
        if (
          normalizeSearchText(spellRes.correctedQuery) !==
          normalizeSearchText(instantFuzzy.correctedQuery)
        ) {
          const correctedSearch = await searchAudiusTracks(
            spellRes.correctedQuery,
            12,
            controller.signal
          );
          if (
            !controller.signal.aborted &&
            requestSeq === searchSeqRef.current &&
            correctedSearch.status === 'success'
          ) {
            mergedRemote = deduplicateTracks(
              [...correctedSearch.data, ...mergedRemote],
              true
            );
            finalStatus = 'success';
            finalError = null;
          }
        }
        // Only display spell correction banner when results genuinely support it
        if (mergedRemote.length > 0) {
          setSpellSuggestion(spellRes);
        }
      } else if (
        !forceLiteralQuery &&
        res.usedFallbackQuery &&
        normalizeSearchText(res.usedFallbackQuery) !== normalizeSearchText(trimmed) &&
        mergedRemote.length > 0
      ) {
        setSpellSuggestion({
          originalQuery: trimmed,
          correctedQuery: res.usedFallbackQuery,
          isCorrected: true,
          hint: 'Matched closest spelling',
          sources: [],
        });
      } else if (mergedRemote.length === 0) {
        setSpellSuggestion(null);
      }

      if (controller.signal.aborted || requestSeq !== searchSeqRef.current) return;
      setIsSearchingRemote(false);
      setSearchStatus(mergedRemote.length > 0 ? 'success' : finalStatus);
      setSearchError(mergedRemote.length > 0 ? null : finalError);

      if (mergedRemote.length > 0) {
        setRemoteSearchResults(mergedRemote);
        setCatalogue((prev) => deduplicateTracks([...prev, ...mergedRemote], false));
      } else {
        setRemoteSearchResults([]);
      }
    }, 320);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, forceLiteralQuery, searchRetryTick]);

  const getActiveAudio = useCallback((): HTMLAudioElement | null => {
    const active = activeDeckIdRef.current === 'A' ? deckARef.current : deckBRef.current;
    audioRef.current = active;
    return active;
  }, []);

  const getStandbyAudio = useCallback((): HTMLAudioElement | null => {
    return activeDeckIdRef.current === 'A' ? deckBRef.current : deckARef.current;
  }, []);

  const getBaseOutputVolume = useCallback((): number => {
    const normalizedGain = settings.audioNormalization ? 0.92 : 1.0;
    return isMuted ? 0 : Math.max(0, Math.min(1, volume * normalizedGain));
  }, [isMuted, volume, settings.audioNormalization]);

  const cancelActiveCrossfade = useCallback(() => {
    const standby = getStandbyAudio();
    const active = getActiveAudio();
    if (crossfadeStateRef.current.active) {
      if (standby) {
        standby.pause();
        standby.currentTime = 0;
        standby.volume = 0;
      }
      crossfadeStateRef.current = {
        active: false,
        incomingTrackId: null,
        incomingTrack: null,
        handoffCompleted: false,
      };
    }
    if (active) {
      active.volume = getBaseOutputVolume();
    }
  }, [getActiveAudio, getStandbyAudio, getBaseOutputVolume]);

  // Preload the next upcoming track on the standby deck for Gapless Playback & Smooth Crossfade
  useEffect(() => {
    if (!settings.gaplessPlayback && settings.crossfadeSeconds <= 0) return;
    if (crossfadeStateRef.current.active) return;

    const standby = getStandbyAudio();
    if (!standby) return;

    const upcoming = getNextUpcomingTrack(twoTierQueue, {
      repeatMode,
      shuffle,
      autoplayEnabled: settings.autoplayRecommendations,
      isRadioMode,
    });

    if (!upcoming || upcoming.id === currentTrack?.id) return;

    const cachedOfflineBlobUrl = getCachedOfflineBlobUrlSync(upcoming.id);
    const targetSrc = cachedOfflineBlobUrl
      ? cachedOfflineBlobUrl
      : upcoming.streamUrl
      ? upcoming.streamUrl
      : getOrCreateTrackWavUrl(upcoming);

    if (preloadedStandbyTrackIdRef.current !== upcoming.id || standby.src !== targetSrc) {
      standby.pause();
      standby.src = targetSrc;
      standby.volume = 0;
      standby.playbackRate = playbackSpeed;
      standby.preload = 'auto';
      try {
        standby.load();
      } catch {
        // Ignore browser load errors on preloaded standby deck
      }
      preloadedStandbyTrackIdRef.current = upcoming.id;
    }
  }, [
    twoTierQueue,
    currentTrack?.id,
    repeatMode,
    shuffle,
    settings.autoplayRecommendations,
    settings.gaplessPlayback,
    settings.crossfadeSeconds,
    isRadioMode,
    playbackSpeed,
    getStandbyAudio,
  ]);

  // Synchronize HTMLAudioElement source when currentTrack changes (prioritizing IndexedDB offline blob URLs)
  useEffect(() => {
    const audio = getActiveAudio();
    if (!audio || !currentTrack) return;

    // If a dual-deck crossfade or gapless swap already promoted the playing deck for this track,
    // preserve continuous audio playback without reloading `src` or resetting `currentTime`!
    if (skipNextSrcReloadForTrackIdRef.current === currentTrack.id) {
      skipNextSrcReloadForTrackIdRef.current = null;
      audio.playbackRate = playbackSpeed;
      audio.volume = getBaseOutputVolume();
      setDuration(
        audio.duration && Number.isFinite(audio.duration) && audio.duration > 30
          ? Math.round(audio.duration)
          : currentTrack.durationSeconds
      );
      if ('mediaSession' in navigator) {
        try {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: currentTrack.title,
            artist: currentTrack.artist,
            album: currentTrack.album,
          });
        } catch {
          // Ignore unsupported MediaMetadata environments
        }
      }
      return;
    }

    cancelActiveCrossfade();

    const cachedOfflineBlobUrl = getCachedOfflineBlobUrlSync(currentTrack.id);
    const targetSrc = cachedOfflineBlobUrl
      ? cachedOfflineBlobUrl
      : currentTrack.streamUrl
      ? currentTrack.streamUrl
      : getOrCreateTrackWavUrl(currentTrack);

    if (audio.src !== targetSrc) {
      audio.src = targetSrc;
      audio.playbackRate = playbackSpeed;
      audio.volume = getBaseOutputVolume();
      setCurrentTime(0);
      setDuration(currentTrack.durationSeconds);
    }

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: currentTrack.title,
          artist: currentTrack.artist,
          album: currentTrack.album,
        });
      } catch {
        // Ignore unsupported MediaMetadata environments
      }
    }

    if (isPlaying) {
      recordGenuinePlay(currentTrack);
      audio
        .play()
        .then(() => {
          consecutiveErrorCountRef.current = 0;
        })
        .catch((err: unknown) => {
          // Ignore AbortError when user rapidly switches tracks so we never fall back to cached WAV synth
          if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
            return;
          }
          const fallbackWav = getOrCreateTrackWavUrl(currentTrack);
          if (audio.src !== fallbackWav) {
            audio.src = fallbackWav;
            setAudioStatusNote('Playing via internal stereo engine.');
            audio.play().catch(() => {
              setIsPlaying(false);
            });
          }
        });
    }
  }, [currentTrack?.id]);

  // Sync volume & normalization changes to active audio element
  useEffect(() => {
    const audio = getActiveAudio();
    if (!audio || crossfadeStateRef.current.active) return;
    audio.volume = getBaseOutputVolume();
  }, [volume, isMuted, settings.audioNormalization, getActiveAudio, getBaseOutputVolume]);

  useEffect(() => {
    const active = getActiveAudio();
    const standby = getStandbyAudio();
    if (active) active.playbackRate = playbackSpeed;
    if (standby) standby.playbackRate = playbackSpeed;
  }, [playbackSpeed, getActiveAudio, getStandbyAudio]);

  // Playback control handlers
  const handleTogglePlayPause = () => {
    hasUserInteractedRef.current = true;
    const audio = getActiveAudio();
    if (!audio || !currentTrack) return;

    if (isPlaying) {
      cancelActiveCrossfade();
      audio.pause();
      setIsPlaying(false);
    } else {
      if (queueEnded) {
        setQueueEnded(false);
        audio.currentTime = 0;
        setCurrentTime(0);
      }
      if (!audio.src) {
        const cachedBlob = getCachedOfflineBlobUrlSync(currentTrack.id);
        audio.src = cachedBlob || currentTrack.streamUrl || getOrCreateTrackWavUrl(currentTrack);
      }
      recordGenuinePlay(currentTrack);
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          setAudioStatusNote(null);
        })
        .catch((err: unknown) => {
          if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
            return;
          }
          const fallbackWav = getOrCreateTrackWavUrl(currentTrack);
          audio.src = fallbackWav;
          audio
            .play()
            .then(() => {
              setIsPlaying(true);
            })
            .catch(() => {
              setIsPlaying(false);
            });
        });
    }
  };

  /**
   * Multi-Stage Two-Tier Autoplay & Song Radio Replenisher:
   * Fetches a fresh batch of 10–15 (target 12) related tracks matched to artist, genre, mood,
   * tempo, language, and session signals, appending strictly to `autoplayQueue` WITHOUT
   * ever touching `manualQueue` ("Next in Queue") or `contextQueue`.
   */
  const replenishInfiniteQueue = useCallback(
    async (
      seed: Track | null,
      options?: { replaceAutoplay?: boolean; sourcePrefix?: string; force?: boolean }
    ): Promise<Track[]> => {
      const replaceAutoplay = Boolean(options?.replaceAutoplay);
      if (!options?.force && !settings.autoplayRecommendations && !isRadioMode) {
        return [];
      }
      if (isRefillingQueueRef.current && !replaceAutoplay && inFlightReplenishRef.current) {
        return inFlightReplenishRef.current;
      }
      isRefillingQueueRef.current = true;
      setIsReplenishingAutoplay(true);
      const myGen = replaceAutoplay ? ++replenishGenRef.current : replenishGenRef.current;

      const task = (async (): Promise<Track[]> => {
        try {
          const snapshot = twoTierQueueRef.current;
          const flattened = flattenTwoTierQueue(snapshot).queue;
          // Anchor to persistent radio seed or current playing track
          const effectiveSeed =
            (replaceAutoplay ? seed : radioSeedTrackRef.current || seed) ||
            snapshot.currentTrack ||
            flattened[flattened.length - 1] ||
            null;
          const existingForDedup = replaceAutoplay
            ? [
                ...snapshot.history,
                ...(snapshot.currentTrack ? [snapshot.currentTrack] : []),
                ...snapshot.manualQueue,
                ...snapshot.contextQueue,
              ]
            : flattened;

          const freshOnline = await fetchInfiniteQueueRecommendations(
            effectiveSeed,
            existingForDedup,
            playedAndSeenKeysRef.current,
            undefined,
            userTasteProfileRef.current,
            sessionPlayedTracksRef.current,
            sessionVibeFeedbackRef.current
          );

          if (myGen !== replenishGenRef.current) {
            return [];
          }

          if (freshOnline.length > 0) {
            const latestState = twoTierQueueRef.current;
            const baseState: TwoTierQueueState = replaceAutoplay
              ? { ...latestState, autoplayQueue: [] }
              : latestState;

            const { state: withBatch, addedTracks } = appendAutoplayRecommendations(
              baseState,
              freshOnline,
              playedSessionKeysRef.current,
              AUTOPLAY_BATCH_SIZE
            );

            // Prune any vibe-clashing / early-skipped tracks & re-score by Vibe Similarity + Session Signals
            const { state: rerankedState } = pruneAndRerankAutoplayForVibe(
              withBatch,
              effectiveSeed,
              dynamicTasteProfileRef.current,
              sessionVibeFeedbackRef.current
            );

            for (const t of addedTracks) {
              playedAndSeenKeysRef.current.add(t.id);
              const titleKey = getCanonicalSongTitleKey(t);
              if (titleKey) {
                playedAndSeenKeysRef.current.add(titleKey);
              }
            }

            twoTierQueueRef.current = rerankedState;
            setCatalogue((prev) => deduplicateTracks([...prev, ...freshOnline], false));
            setTwoTierQueue(rerankedState);

            if (effectiveSeed && options?.sourcePrefix) {
              const cleanSeedTitle =
                effectiveSeed.title
                  .replace(/\((?:from|official|full|lyric)[^)]*\)/gi, '')
                  .trim() || effectiveSeed.title;
              if (options.sourcePrefix === 'Song Radio') {
                setQueueSource(`Radio based on ${cleanSeedTitle}`);
              } else {
                const profile = classifyTrackToneProfile(effectiveSeed);
                setQueueSource(`${options.sourcePrefix} · ${profile.label}`);
              }
            }
            return addedTracks;
          }
          return [];
        } finally {
          if (myGen === replenishGenRef.current) {
            isRefillingQueueRef.current = false;
            inFlightReplenishRef.current = null;
            setIsReplenishingAutoplay(false);
          }
        }
      })();

      inFlightReplenishRef.current = task;
      return task;
    },
    [isRadioMode, settings.autoplayRecommendations]
  );

  // Automatic Queue Replenishment Monitor:
  // When Autoplay is enabled and user plays a single track OR remaining unplayed tracks drop below 3,
  // automatically fetch and append a batch of 12 related tracks into `autoplayQueue`.
  useEffect(() => {
    if (
      !isRefillingQueueRef.current &&
      shouldReplenishAutoplay(
        twoTierQueue,
        settings.autoplayRecommendations || isRadioMode,
        AUTOPLAY_REPLENISH_THRESHOLD
      )
    ) {
      void replenishInfiniteQueue(radioSeedTrackRef.current || twoTierQueue.currentTrack, {
        replaceAutoplay: false,
      });
    }
  }, [
    twoTierQueue.currentTrack?.id,
    twoTierQueue.manualQueue.length,
    twoTierQueue.contextQueue.length,
    twoTierQueue.autoplayQueue.length,
    settings.autoplayRecommendations,
    isRadioMode,
    replenishInfiniteQueue,
  ]);

  // Helper to permanently exclude search-result list items so playing a searched song
  // never plays the other songs that appeared underneath it in the search results list
  const excludeSearchListPeersFromAutoQueue = useCallback(
    (selectedTrack: Track, peerLists: ReadonlyArray<readonly Track[]>) => {
      for (const list of peerLists) {
        for (const peer of list) {
          if (!peer || peer.id === selectedTrack.id) continue;
          playedAndSeenKeysRef.current.add(peer.id);
          const peerKey = getCanonicalSongTitleKey(peer);
          if (peerKey) {
            playedAndSeenKeysRef.current.add(peerKey);
          }
        }
      }
    },
    []
  );

  /**
   * Starts playback of `track` in our Two-Tier Queue:
   * - Preserves any user-added `manualQueue` tracks (excluding `track` itself)
   * - Explicit playlists/albums populate `contextQueue`; single-track plays start with empty `contextQueue`
   *   and immediately replenish `autoplayQueue` (12 related songs) when Autoplay is enabled.
   */
  const handlePlayFromContext = (
    track: Track,
    contextTracks: Track[],
    sourceLabel: string
  ) => {
    hasUserInteractedRef.current = true;
    const toneProfile = classifyTrackToneProfile(track);
    const isExplicitCollection =
      sourceLabel !== 'Search' &&
      sourceLabel !== 'Recently Played' &&
      sourceLabel !== 'Recommended' &&
      sourceLabel !== 'Popular Songs' &&
      sourceLabel !== 'Trending Now' &&
      sourceLabel !== 'Trending Songs' &&
      !sourceLabel.startsWith('Top Charts') &&
      !sourceLabel.endsWith('Chart');

    recordGenuinePlay(track, sourceLabel);

    const prevAnchor = radioSeedTrackRef.current || twoTierQueueRef.current.currentTrack;
    const vibeBucketChanged = hasVibeBucketChanged(prevAnchor, track);

    if (!isExplicitCollection || vibeBucketChanged) {
      radioSeedTrackRef.current = track;
      if (!isExplicitCollection) {
        excludeSearchListPeersFromAutoQueue(track, [contextTracks, remoteSearchResults]);
      }
    } else {
      radioSeedTrackRef.current = null;
    }

    let nextContextTracks: Track[] = [];
    if (isExplicitCollection && contextTracks.length > 1) {
      const collectionPeers = deduplicateTracks(contextTracks, true).filter((cand) => {
        const candKey = getCanonicalSongTitleKey(cand);
        return (
          cand.id !== track.id &&
          !areSameSongTitle(track, cand) &&
          !playedSessionKeysRef.current.has(cand.id) &&
          (!candKey || !playedSessionKeysRef.current.has(candKey))
        );
      });
      nextContextTracks = shuffleTracksWithToneWeight(track, collectionPeers, Math.random);
      for (const peer of nextContextTracks) {
        playedAndSeenKeysRef.current.add(peer.id);
        const pk = getCanonicalSongTitleKey(peer);
        if (pk) playedAndSeenKeysRef.current.add(pk);
      }
    }

    const cleanSeedTitle =
      track.title.replace(/\((?:from|official|full|lyric)[^)]*\)/gi, '').trim() ||
      track.title;

    const preservedManual = twoTierQueueRef.current.manualQueue.filter(
      (t) => t.id !== track.id && !areSameSongTitle(t, track)
    );
    const prevCurrent = twoTierQueueRef.current.currentTrack;
    const nextHistory =
      prevCurrent && prevCurrent.id !== track.id
        ? [...twoTierQueueRef.current.history, prevCurrent].slice(-50)
        : twoTierQueueRef.current.history;

    const nextSourceLabel = !isExplicitCollection
      ? `Radio based on ${cleanSeedTitle}`
      : `${sourceLabel} · ${toneProfile.label}`;

    const nextState: TwoTierQueueState = {
      history: nextHistory,
      currentTrack: track,
      manualQueue: preservedManual,
      contextQueue: nextContextTracks,
      autoplayQueue: [],
      contextSourceLabel: isExplicitCollection ? sourceLabel : 'Autoplay',
    };

    setIsRadioMode(!isExplicitCollection && settings.autoplayRecommendations);
    twoTierQueueRef.current = nextState;
    setTwoTierQueue(nextState);
    setQueueSource(nextSourceLabel);
    setQueueEnded(false);
    setIsPlaying(true);

    // Immediately populate fresh vibe-locked Autoplay tier when enabled and single track,
    // remaining upcoming tracks < 3, OR the new song's vibe bucket changed from the previous seed.
    if (
      settings.autoplayRecommendations &&
      (!isExplicitCollection ||
        vibeBucketChanged ||
        nextContextTracks.length < AUTOPLAY_REPLENISH_THRESHOLD)
    ) {
      void replenishInfiniteQueue(track, {
        replaceAutoplay: true,
        sourcePrefix: !isExplicitCollection ? 'Song Radio' : sourceLabel,
        force: true,
      });
    }
  };

  /**
   * Dedicated Song Radio launcher:
   * Immediately builds and starts a fresh station of songs musically similar to `seedTrack`,
   * preserving any manually queued songs in Tier 1 while refreshing Tier 2 (`autoplayQueue`).
   */
  const handleStartSongRadio = useCallback(
    async (seedTrack?: Track) => {
      const target = seedTrack || twoTierQueueRef.current.currentTrack || INITIAL_TRACKS[0];
      if (!target) return;

      hasUserInteractedRef.current = true;
      radioSeedTrackRef.current = target;
      setIsRadioMode(true);
      setIsStartingRadio(true);

      const cleanSeedTitle =
        target.title.replace(/\((?:from|official|full|lyric)[^)]*\)/gi, '').trim() ||
        target.title;
      recordGenuinePlay(target, 'Song Radio');
      excludeSearchListPeersFromAutoQueue(target, [remoteSearchResults]);

      const preservedManual = twoTierQueueRef.current.manualQueue.filter(
        (t) => t.id !== target.id && !areSameSongTitle(t, target)
      );
      const nextState: TwoTierQueueState = {
        history: twoTierQueueRef.current.history,
        currentTrack: target,
        manualQueue: preservedManual,
        contextQueue: [],
        autoplayQueue: [],
        contextSourceLabel: `Radio based on ${cleanSeedTitle}`,
      };
      twoTierQueueRef.current = nextState;
      setTwoTierQueue(nextState);
      setQueueSource(`Radio based on ${cleanSeedTitle}`);
      setQueueEnded(false);
      setIsPlaying(true);
      setAudioStatusNote(`Radio based on "${cleanSeedTitle}" active`);
      setTimeout(() => setAudioStatusNote(null), 3500);

      try {
        await replenishInfiniteQueue(target, {
          replaceAutoplay: true,
          sourcePrefix: 'Song Radio',
          force: true,
        });
      } finally {
        setIsStartingRadio(false);
      }
    },
    [excludeSearchListPeersFromAutoQueue, recordGenuinePlay, remoteSearchResults, replenishInfiniteQueue]
  );

  const handleNextTrack = async (manualAdvance = true, alreadySwappedDeck = false) => {
    if (!alreadySwappedDeck) {
      cancelActiveCrossfade();
    }
    const snapshot = twoTierQueueRef.current;
    const activeTrack = snapshot.currentTrack || currentTrack || INITIAL_TRACKS[0];

    // Record real listening behavior (completion vs early 15-20s skip) using actual listened duration
    const tracker = activePlaybackTrackerRef.current;
    const activeAudio = getActiveAudio();
    const actualListenedSec = Math.max(
      tracker.track?.id === activeTrack?.id ? tracker.maxPositionSec : 0,
      !alreadySwappedDeck && activeAudio ? activeAudio.currentTime : 0
    );
    const totalDur = activeTrack?.durationSeconds || duration || 180;
    let shouldRerankAutoplay = false;
    let earlySkipTriggeredRefresh = false;

    if (activeTrack) {
      if (!manualAdvance) {
        recordPositiveSessionTrack(sessionVibeFeedbackRef.current, activeTrack);
        if (!tracker.completedRecorded) {
          tracker.completedRecorded = true;
          recordListeningBehaviorEvent(dynamicTasteProfileRef.current, {
            sessionId: sessionIdRef.current,
            eventType: 'song_completed',
            track: activeTrack,
            playbackDurationSec: totalDur,
            totalDurationSec: totalDur,
            source: tracker.source,
            isManualSkip: false,
          });
          persistDynamicTasteProfile();
          shouldRerankAutoplay = true;
        }
      } else {
        recordListeningBehaviorEvent(dynamicTasteProfileRef.current, {
          sessionId: sessionIdRef.current,
          eventType: 'song_skipped',
          track: activeTrack,
          playbackDurationSec: actualListenedSec,
          totalDurationSec: totalDur,
          source: tracker.source,
          isManualSkip: true,
        });
        persistDynamicTasteProfile();

        // Treat any skip within the first 15–20 seconds as a strong negative genre/vibe signal
        // for the rest of the session and immediately purge & refresh upcoming autoplay tracks!
        if (actualListenedSec <= EARLY_SKIP_THRESHOLD_SEC) {
          const skipSignal = recordEarlySkipVibeSignal(
            sessionVibeFeedbackRef.current,
            activeTrack,
            actualListenedSec,
            radioSeedTrackRef.current
          );
          if (skipSignal.triggered) {
            earlySkipTriggeredRefresh = true;
            shouldRerankAutoplay = true;
          }
        } else if (actualListenedSec < 30) {
          shouldRerankAutoplay = true;
        }
      }
    }

    const vibeAnchorSeed = radioSeedTrackRef.current || activeTrack;

    // Prune clashing / early-skipped genres & re-score unplayed Autoplay queue before advancing
    let workingState = twoTierQueueRef.current;
    if (earlySkipTriggeredRefresh) {
      const pruned = pruneAndRerankAutoplayForVibe(
        workingState,
        vibeAnchorSeed,
        dynamicTasteProfileRef.current,
        sessionVibeFeedbackRef.current
      );
      workingState = pruned.state;
    } else if (shouldRerankAutoplay) {
      workingState = rerankAutoplayQueueWithSessionSignals(
        workingState,
        vibeAnchorSeed,
        dynamicTasteProfileRef.current,
        Date.now(),
        sessionVibeFeedbackRef.current
      );
    }

    const autoplayActive = settings.autoplayRecommendations || isRadioMode;

    // Advance using strict Two-Tier priority: manualQueue -> contextQueue -> autoplayQueue
    let advanceRes = advanceTwoTierQueue(workingState, {
      manualAdvance,
      repeatMode,
      shuffle,
      autoplayEnabled: autoplayActive,
      isRadioMode,
    });

    // Handle Repeat One on natural track end
    if (advanceRes.consumedTier === 'repeat_one' && activeAudio) {
      if (activeTrack) {
        recordListeningBehaviorEvent(dynamicTasteProfileRef.current, {
          sessionId: sessionIdRef.current,
          eventType: 'song_replayed',
          track: activeTrack,
          playbackDurationSec: totalDur,
          totalDurationSec: totalDur,
          source: tracker.source,
          isReplay: true,
        });
        persistDynamicTasteProfile();
        const boostedState = rerankAutoplayQueueWithSessionSignals(
          workingState,
          activeTrack,
          dynamicTasteProfileRef.current,
          Date.now(),
          sessionVibeFeedbackRef.current
        );
        twoTierQueueRef.current = boostedState;
        setTwoTierQueue(boostedState);
      }
      activeAudio.currentTime = 0;
      setCurrentTime(0);
      if (isPlaying) {
        activeAudio.play().catch(() => {});
      }
      return;
    }

    // If no upcoming tracks were available right now and Autoplay is enabled, await/fetch a fresh 12-track batch
    if (!advanceRes.advanced && autoplayActive) {
      if (inFlightReplenishRef.current) {
        await inFlightReplenishRef.current;
      } else {
        await replenishInfiniteQueue(radioSeedTrackRef.current || activeTrack, {
          replaceAutoplay: false,
          force: true,
        });
      }
      advanceRes = advanceTwoTierQueue(twoTierQueueRef.current, {
        manualAdvance,
        repeatMode,
        shuffle,
        autoplayEnabled: true,
        isRadioMode,
      });
    }

    if (advanceRes.advanced && advanceRes.state.currentTrack) {
      const nextTrack = advanceRes.state.currentTrack;
      const vibeShifted = hasVibeBucketChanged(radioSeedTrackRef.current || activeTrack, nextTrack);

      let finalNextState = advanceRes.state;
      if (vibeShifted) {
        // Fresh Queue Generation on Vibe Change: replace stale Autoplay items while preserving manualQueue
        radioSeedTrackRef.current = nextTrack;
        finalNextState = {
          ...advanceRes.state,
          autoplayQueue: [],
        };
      }

      twoTierQueueRef.current = finalNextState;
      setTwoTierQueue(finalNextState);
      setQueueEnded(false);
      setIsPlaying(true);
      recordGenuinePlay(
        nextTrack,
        advanceRes.consumedTier === 'autoplay' ? 'Autoplay' : queueSource
      );

      // Proactively replenish when vibe changed, remaining unplayed tracks drop below 3, or after early (<20s) skip
      if (
        (vibeShifted || advanceRes.needsReplenishment || earlySkipTriggeredRefresh) &&
        autoplayActive
      ) {
        void replenishInfiniteQueue(vibeShifted ? nextTrack : radioSeedTrackRef.current || nextTrack, {
          replaceAutoplay:
            vibeShifted ||
            (earlySkipTriggeredRefresh &&
              finalNextState.autoplayQueue.length < AUTOPLAY_REPLENISH_THRESHOLD),
          force: vibeShifted || earlySkipTriggeredRefresh,
        });
      }
    } else {
      // Autoplay is disabled and manual/context queue finished cleanly
      setIsPlaying(false);
      setQueueEnded(true);
      setAudioStatusNote('Queue finished · Enable Autoplay to keep similar songs playing.');
      setTimeout(() => setAudioStatusNote(null), 4000);
    }
  };

  const handlePreviousTrack = () => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 4) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const res = stepBackTwoTierQueue(twoTierQueueRef.current);
    if (res.steppedBack) {
      twoTierQueueRef.current = res.state;
      setTwoTierQueue(res.state);
      setQueueEnded(false);
      setIsPlaying(true);
    } else if (audio) {
      audio.currentTime = 0;
      setCurrentTime(0);
    }
  };

  // Global Desktop Keyboard Shortcuts (Space: Play/Pause, ArrowRight: Next, ArrowLeft: Previous, M: Mute, F: Fullscreen Toggle, Escape: Close Fullscreen)
  const shortcutHandlersRef = useRef({
    onTogglePlayPause: handleTogglePlayPause,
    onNextTrack: () => handleNextTrack(true),
    onPreviousTrack: handlePreviousTrack,
    onToggleMute: () => setIsMuted((m) => !m),
    onToggleFullScreen: () => setIsFullScreenPlayerOpen((open) => !open),
    onCloseFullScreen: () => setIsFullScreenPlayerOpen(false),
  });
  shortcutHandlersRef.current = {
    onTogglePlayPause: handleTogglePlayPause,
    onNextTrack: () => handleNextTrack(true),
    onPreviousTrack: handlePreviousTrack,
    onToggleMute: () => setIsMuted((m) => !m),
    onToggleFullScreen: () => setIsFullScreenPlayerOpen((open) => !open),
    onCloseFullScreen: () => setIsFullScreenPlayerOpen(false),
  };

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const action = resolveKeyboardShortcutAction({
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        repeat: e.repeat,
        targetTagName: target?.tagName || null,
        targetRole: target?.getAttribute?.('role') || null,
        isContentEditable: Boolean(target?.isContentEditable),
      });

      if (!action) return;

      if (action === 'toggle_play_pause') {
        e.preventDefault();
        shortcutHandlersRef.current.onTogglePlayPause();
      } else if (action === 'next_track') {
        e.preventDefault();
        shortcutHandlersRef.current.onNextTrack();
      } else if (action === 'previous_track') {
        e.preventDefault();
        shortcutHandlersRef.current.onPreviousTrack();
      } else if (action === 'toggle_mute') {
        e.preventDefault();
        shortcutHandlersRef.current.onToggleMute();
      } else if (action === 'toggle_fullscreen') {
        e.preventDefault();
        shortcutHandlersRef.current.onToggleFullScreen();
      } else if (action === 'close_fullscreen') {
        shortcutHandlersRef.current.onCloseFullScreen();
      }
    };

    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, []);

  const handleSeek = (newSeconds: number) => {
    cancelActiveCrossfade();
    const safeTarget = Math.max(0, Math.min(duration || 180, newSeconds));
    setCurrentTime(safeTarget);
    setQueueEnded(false);
    const audio = getActiveAudio();
    if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
      if (audio.duration > 30) {
        audio.currentTime = Math.min(audio.duration - 0.1, Math.max(0, safeTarget));
      } else {
        const mapped = (safeTarget / Math.max(1, duration)) * audio.duration;
        audio.currentTime = Math.min(audio.duration - 0.1, Math.max(0, mapped));
      }
    }
  };

  const handleToggleShuffle = () => {
    setShuffle((prev) => !prev);
  };

  const handleCycleRepeatMode = () => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  };

  const handleCyclePlaybackSpeed = () => {
    const speeds = [0.75, 1.0, 1.25, 1.5];
    const next = speeds[(speeds.indexOf(playbackSpeed) + 1) % speeds.length] || 1.0;
    setPlaybackSpeed(next);
  };

  const handleToggleLike = (trackId: string) => {
    const targetTrack =
      catalogue.find((t) => t.id === trackId) ||
      queue.find((t) => t.id === trackId) ||
      recommendedFeed.find((t) => t.id === trackId) ||
      null;
    const wasLiked = likedTrackIds.includes(trackId);
    setLikedTrackIds((prev) =>
      prev.includes(trackId) ? prev.filter((id) => id !== trackId) : [trackId, ...prev]
    );
    if (targetTrack) {
      recordListeningBehaviorEvent(dynamicTasteProfileRef.current, {
        sessionId: sessionIdRef.current,
        eventType: wasLiked ? 'favorite_removed' : 'favorite_added',
        track: targetTrack,
        playbackDurationSec: 0,
        totalDurationSec: targetTrack.durationSeconds || 180,
      });
      persistDynamicTasteProfile();
    }
  };

  // Explicit Dislike / "Not Interested" handler on recommended songs
  const handleDislikeTrack = useCallback(
    (track: Track) => {
      if (!track) return;
      recordListeningBehaviorEvent(dynamicTasteProfileRef.current, {
        sessionId: sessionIdRef.current,
        eventType: 'disliked_added',
        track,
        playbackDurationSec: 0,
        totalDurationSec: track.durationSeconds || 180,
      });
      persistDynamicTasteProfile();
      setRecommendedFeed((prev) => prev.filter((t) => t.id !== track.id));
      setAudioStatusNote(`Hidden "${track.title}". Future recommendations updated.`);
      setTimeout(() => setAudioStatusNote(null), 3200);
    },
    [persistDynamicTasteProfile]
  );

  // Reset DynamicUserTasteProfile & Disliked Tracks from Settings
  const handleResetTasteProfile = useCallback(() => {
    const uid = currentUserIdRef.current;
    const fresh = createDynamicUserTasteProfile(
      uid,
      likedTrackIds,
      settings.personalizationEnabled ?? true
    );
    dynamicTasteProfileRef.current = fresh;
    userTasteProfileRef.current = toRadioUserTasteProfile(fresh);
    setDislikedTrackIds([]);
    setPersonalizedHomeSections([]);
    setTasteProfileVersion((v) => v + 1);
    try {
      localStorage.removeItem(`${STORAGE_KEYS.TASTE_PROFILE_PREFIX}${uid}`);
    } catch {
      // Ignore storage errors
    }
    void clearTasteProfileOnServer(uid);
    void loadGenZRecommendations(false);
  }, [likedTrackIds, loadGenZRecommendations, settings.personalizationEnabled]);

  const offlineTrackIdSet = useMemo(
    () => new Set(offlineRecords.map((r) => r.id)),
    [offlineRecords]
  );
  const offlineTrackIds = useMemo(
    () => offlineRecords.map((r) => r.id),
    [offlineRecords]
  );
  const downloadingTrackIdSet = useMemo(
    () => new Set(downloadingTrackIds),
    [downloadingTrackIds]
  );

  // Toggle offline download for a single track (caches binary audio in IndexedDB for offline streaming)
  const handleToggleOfflineDownload = useCallback(
    async (track: Track) => {
      if (!track) return;
      if (offlineTrackIdSet.has(track.id)) {
        await removeTrackFromOffline(track.id);
        setOfflineRecords(loadOfflineManifestSync());
        setAudioStatusNote(`Removed "${track.title}" from offline downloads.`);
        setTimeout(() => setAudioStatusNote(null), 3000);
        return;
      }

      if (downloadingTrackIdSet.has(track.id)) return;
      setDownloadingTrackIds((prev) => [...prev, track.id]);
      setAudioStatusNote(`Downloading "${track.title}" for offline streaming...`);

      try {
        await downloadTrackForOffline(track);
        const updated = loadOfflineManifestSync();
        setOfflineRecords(updated);
        setCatalogue((prev) => deduplicateTracks([track, ...prev], false));
        setAudioStatusNote(`"${track.title}" saved for offline streaming.`);
        setTimeout(() => setAudioStatusNote(null), 3200);
      } finally {
        setDownloadingTrackIds((prev) => prev.filter((id) => id !== track.id));
      }
    },
    [offlineTrackIdSet, downloadingTrackIdSet]
  );

  // Batch download top tracks on an Artist Profile for offline streaming
  const handleDownloadBatchOffline = useCallback(
    async (tracksToDownload: Track[]) => {
      const pending = tracksToDownload.filter((t) => !offlineTrackIdSet.has(t.id));
      if (pending.length === 0) return;

      const ids = pending.map((t) => t.id);
      setDownloadingTrackIds((prev) => Array.from(new Set([...prev, ...ids])));
      setAudioStatusNote(`Downloading ${pending.length} songs for offline streaming...`);

      try {
        for (const t of pending) {
          await downloadTrackForOffline(t);
        }
        setOfflineRecords(loadOfflineManifestSync());
        setCatalogue((prev) => deduplicateTracks([...pending, ...prev], false));
        setAudioStatusNote(`Saved ${pending.length} songs for offline streaming.`);
        setTimeout(() => setAudioStatusNote(null), 3500);
      } finally {
        setDownloadingTrackIds((prev) => prev.filter((id) => !ids.includes(id)));
      }
    },
    [offlineTrackIdSet]
  );

  // Open Spotify Artist Profile for any clicked artist name
  const handleOpenArtistProfile = useCallback((artistName: string) => {
    const primary = parseArtistNames(artistName)[0] || artistName.trim();
    if (!primary) return;
    setSelectedArtistName(primary);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleToggleFollowArtist = useCallback((artistName: string) => {
    setFollowedArtists((prev) => {
      const exists = prev.some((a) => a.toLowerCase() === artistName.toLowerCase());
      if (exists) {
        return prev.filter((a) => a.toLowerCase() !== artistName.toLowerCase());
      }
      return [artistName, ...prev];
    });
  }, []);

  const activeArtistProfile = useMemo(() => {
    if (!selectedArtistName) return null;
    return buildSpotifyArtistProfileData(
      selectedArtistName,
      artistRemoteTracks,
      catalogue,
      artistRemoteAlbums,
      artistRemoteMeta
    );
  }, [selectedArtistName, artistRemoteTracks, catalogue, artistRemoteAlbums, artistRemoteMeta]);

  const handlePlayNextInQueue = (track: Track) => {
    const nextState = playNextInManualQueue(twoTierQueueRef.current, track);
    twoTierQueueRef.current = nextState;
    setTwoTierQueue(nextState);
    setQueueEnded(false);
    setAudioStatusNote(`Queued "${track.title}" to play next.`);
    setTimeout(() => setAudioStatusNote(null), 3000);
  };

  const handleAddToQueue = (track: Track) => {
    const { state: nextState, alreadyInManualQueue } = addTrackToManualQueue(
      twoTierQueueRef.current,
      track
    );
    if (alreadyInManualQueue) {
      setAudioStatusNote(`"${track.title}" is already in Next in Queue.`);
      setTimeout(() => setAudioStatusNote(null), 3000);
      return;
    }
    twoTierQueueRef.current = nextState;
    setTwoTierQueue(nextState);
    setQueueEnded(false);
    setAudioStatusNote(`Added "${track.title}" to Next in Queue.`);
    setTimeout(() => setAudioStatusNote(null), 3000);
  };

  const handleSelectTierItem = (tier: QueueTier, index: number) => {
    const prevAnchor = radioSeedTrackRef.current || twoTierQueueRef.current.currentTrack;
    const selectedState = selectTrackFromTier(twoTierQueueRef.current, tier, index);
    const chosen = selectedState.currentTrack;
    const vibeShifted = hasVibeBucketChanged(prevAnchor, chosen);

    let nextState = selectedState;
    if (chosen && vibeShifted) {
      // Fresh Queue Generation on Vibe Change: replace Autoplay items while preserving manualQueue
      radioSeedTrackRef.current = chosen;
      nextState = {
        ...selectedState,
        autoplayQueue: [],
      };
    } else if (chosen && selectedState.autoplayQueue.length > 0) {
      nextState = pruneAndRerankAutoplayForVibe(
        selectedState,
        radioSeedTrackRef.current || chosen,
        dynamicTasteProfileRef.current,
        sessionVibeFeedbackRef.current
      ).state;
    }

    twoTierQueueRef.current = nextState;
    setTwoTierQueue(nextState);
    setQueueEnded(false);
    setIsPlaying(true);
    if (chosen) {
      recordGenuinePlay(chosen, tier === 'autoplay' ? 'Autoplay' : queueSource);
      if (vibeShifted && (settings.autoplayRecommendations || isRadioMode)) {
        void replenishInfiniteQueue(chosen, {
          replaceAutoplay: true,
          sourcePrefix: 'Song Radio',
          force: true,
        });
      }
    }
  };

  const handleMoveTierItem = (
    fromTier: QueueTier,
    fromIndex: number,
    toTier: QueueTier,
    toIndex: number
  ) => {
    const nextState = moveTrackInTwoTierQueue(
      twoTierQueueRef.current,
      fromTier,
      fromIndex,
      toTier,
      toIndex
    );
    twoTierQueueRef.current = nextState;
    setTwoTierQueue(nextState);
  };

  const handleRemoveTierItem = (tier: QueueTier, index: number) => {
    const nextState = removeTrackFromTier(twoTierQueueRef.current, tier, index);
    twoTierQueueRef.current = nextState;
    setTwoTierQueue(nextState);
  };

  const handleClearManualQueue = () => {
    const nextState = clearManualQueueOnly(twoTierQueueRef.current);
    twoTierQueueRef.current = nextState;
    setTwoTierQueue(nextState);
    setAudioStatusNote('Cleared user-added queue. Autoplay preserved.');
    setTimeout(() => setAudioStatusNote(null), 2600);
  };

  const handleToggleAutoplaySimilar = () => {
    const nextVal = !settings.autoplayRecommendations;
    setSettings((prev) => ({
      ...prev,
      autoplayRecommendations: nextVal,
    }));
    if (!nextVal) {
      setIsRadioMode(false);
    }
  };

  const handleImportLocalAudioFiles = (files: FileList) => {
    const imported: Track[] = [];
    Array.from(files).forEach((file, idx) => {
      const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
      const blobUrl = URL.createObjectURL(file);
      const idKey = createCanonicalTrackKey('local', `${file.name}-${file.size}`);
      const colors: [string, string] =
        idx % 2 === 0 ? ['#2E184A', '#A78BFA'] : ['#1E295B', '#D8CCFF'];

      imported.push({
        id: idKey,
        providerId: 'local',
        providerTrackId: `${file.name}-${file.size}`,
        title: cleanTitle || 'Imported Local Audio',
        artist: 'Local Device Artist',
        artistId: 'artist:local-device',
        album: 'Local Audio',
        albumId: 'album:imported-saf',
        artworkUrl: createArtworkDataUri(cleanTitle, 'Local Device Artist', colors[0], colors[1], idx),
        ambientColors: colors,
        durationSeconds: 180,
        explicit: false,
        streamAvailable: true,
        permalinkUrl: blobUrl,
        license: 'Local Audio File',
        attribution: `Local File (${file.name})`,
        origin: 'local',
        audioSpec: `LOCAL ${file.type ? file.type.toUpperCase() : 'AUDIO'}`,
        genre: 'Local',
        mood: 'Personal',
        releaseYear: new Date().getFullYear(),
        streamUrl: blobUrl,
        synthProfile: {
          rootFreq: 130.81,
          chordRatios: [1, 1.25, 1.5, 2],
          tempoBpm: 95,
          warmth: 0.8,
        },
        lyrics: [],
        permissions: {
          allowLocalPlayback: true,
          allowOnlineStream: false,
          allowOfflineCache: true,
          allowExternalOpen: false,
        },
      });
    });

    if (imported.length > 0) {
      setCatalogue((prev) => deduplicateTracks([...imported, ...prev], false));
      handlePlayFromContext(imported[0], imported, 'Local Files');
    }
  };

  // Hybrid-Scored Personalized Home Recommendations with Evidence-Backed Explanations
  const scoredRecommendedItems = useMemo((): ScoredTrackRecommendation[] => {
    const prof = dynamicTasteProfileRef.current;
    prof.personalizationEnabled = settings.personalizationEnabled ?? true;
    const pool =
      categoryFilter === 'All'
        ? deduplicateTracks([...recommendedFeed, ...catalogue], true)
        : genreSearchTracks.length > 0
        ? deduplicateTracks(genreSearchTracks, true)
        : deduplicateTracks(
            filterAndSortTracks(
              [...recommendedFeed, ...catalogue],
              '',
              categoryFilter,
              'recent'
            ),
            true
          );

    const ranked = rankAndDiversifyCandidates(pool, {
      mode: 'personalized_home',
      profile: prof,
      currentQueue: queue,
      limit: 6,
      maxPerArtist: 2,
    });

    if (ranked.length > 0) {
      return ranked;
    }

    return pool
      .filter((t) => !dislikedTrackIds.includes(t.id))
      .slice(0, 6)
      .map((t) =>
        scoreCandidateTrackHybrid(t, {
          mode: 'personalized_home',
          profile: prof,
          currentQueue: queue,
        })
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    recommendedFeed,
    catalogue,
    categoryFilter,
    genreSearchTracks,
    queue,
    tasteProfileVersion,
    dislikedTrackIds,
    settings.personalizationEnabled,
  ]);

  const recommendedTracks = useMemo(
    () => scoredRecommendedItems.map((item) => item.track),
    [scoredRecommendedItems]
  );

  const recommendationExplanationsById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of scoredRecommendedItems) {
      if (item.explanation?.label) {
        map.set(item.track.id, item.explanation.label);
      }
    }
    return map;
  }, [scoredRecommendedItems]);

  const dailyPopularTracks = useMemo(() => {
    return deduplicateTracks(popularSpotifyTracks, true).slice(0, 6);
  }, [popularSpotifyTracks]);

  const diversifiedTrendingTracks = useMemo(() => {
    return deduplicateTracks(audiusTrending, true).slice(0, 6);
  }, [audiusTrending]);

  const recentlyPlayedTracks = useMemo(() => {
    return recentlyPlayedIds
      .map((id) => catalogue.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
  }, [recentlyPlayedIds, catalogue]);

  // Multi-Stage Search Results with Scope Support (Part 3 & Part 7)
  const combinedSearchResults = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      return deduplicateTracks(catalogue, true).slice(0, 8);
    }

    const effectiveQuery =
      !forceLiteralQuery &&
      spellSuggestion?.isCorrected &&
      spellSuggestion.correctedQuery
        ? spellSuggestion.correctedQuery
        : trimmed;

    const scopeForFilter =
      searchScope === 'playlists' ? 'all' : searchScope;

    const pool = deduplicateTracks(
      remoteSearchResults.length >= 2
        ? [
            ...remoteSearchResults,
            ...catalogue.filter(
              (c) =>
                scoreTrackSearchRelevance(c, trimmed, scopeForFilter) >= 140 ||
                scoreTrackSearchRelevance(c, effectiveQuery, scopeForFilter) >= 140
            ),
          ]
        : [...remoteSearchResults, ...catalogue, ...audiusTrending],
      true
    );

    // Score against both raw query and spell-corrected query so neither is lost
    const scored = pool
      .map((track) => {
        const sRaw = scoreTrackSearchRelevance(track, trimmed, scopeForFilter);
        const sCorr =
          effectiveQuery !== trimmed
            ? scoreTrackSearchRelevance(track, effectiveQuery, scopeForFilter)
            : 0;
        // Trust tracks returned directly by the active remote search when scope is 'all' or 'songs'
        const isDirectRemote = remoteSearchResults.some((r) => r.id === track.id);
        const floor =
          isDirectRemote && (searchScope === 'all' || searchScope === 'songs')
            ? 20
            : 0;
        return {
          track,
          score: Math.max(sRaw, sCorr, floor),
        };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);

    return scored.map((item) => item.track);
  }, [
    catalogue,
    audiusTrending,
    searchQuery,
    remoteSearchResults,
    spellSuggestion,
    forceLiteralQuery,
    searchScope,
  ]);

  const matchingPlaylists = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    if (!q) return playlists;
    return playlists.filter(
      (pl) =>
        normalizeSearchText(pl.name).includes(q) ||
        normalizeSearchText(pl.description).includes(q)
    );
  }, [playlists, searchQuery]);

  const moodAndGenrePills = [
    'All',
    'Punjabi',
    'Hindi',
    'Pop',
    'Hip-Hop',
    'Chill',
    'Electronic',
    'Indie',
  ];

  // Derived data for Spotify Home sections
  const favoriteArtistsList = useMemo(() => {
    const map = new Map<
      string,
      { name: string; artworkUrl: string; ambientColors: [string, string] }
    >();
    const pool = [...recommendedTracks, ...dailyPopularTracks, ...catalogue];
    for (const artist of followedArtists) {
      const match = pool.find((t) =>
        parseArtistNames(t.artist).some((n) => n.toLowerCase() === artist.toLowerCase())
      );
      if (match) {
        map.set(artist.toLowerCase(), {
          name: artist,
          artworkUrl: match.artworkUrl,
          ambientColors: match.ambientColors,
        });
      }
    }
    for (const track of pool) {
      const primary = parseArtistNames(track.artist)[0];
      if (!primary) continue;
      const key = primary.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: primary,
          artworkUrl: track.artworkUrl,
          ambientColors: track.ambientColors,
        });
      }
      if (map.size >= 10) break;
    }
    return Array.from(map.values()).slice(0, 8);
  }, [followedArtists, recommendedTracks, dailyPopularTracks, catalogue]);

  const jumpBackInTracks = useMemo(() => {
    const merged = deduplicateTracks(
      [...recentlyPlayedTracks, ...recommendedTracks, ...dailyPopularTracks],
      false
    );
    if (homeContentTab === 'Podcasts') {
      const calm = merged.filter((t) =>
        ['Chill', 'Indie', 'Electronic', 'Lo-Fi', 'Acoustic'].some((g) =>
          (t.genre || '').toLowerCase().includes(g.toLowerCase())
        )
      );
      return (calm.length >= 3 ? calm : merged).slice(0, 8);
    }
    return merged.slice(0, 8);
  }, [recentlyPlayedTracks, recommendedTracks, dailyPopularTracks, homeContentTab]);

  const quickPickTracks = useMemo(() => {
    if (homeContentTab === 'Podcasts') {
      const calm = recommendedTracks.filter((t) =>
        ['Chill', 'Indie', 'Electronic', 'Lo-Fi', 'Acoustic'].some((g) =>
          (t.genre || '').toLowerCase().includes(g.toLowerCase())
        )
      );
      return calm.length > 0 ? calm : recommendedTracks;
    }
    return recommendedTracks;
  }, [recommendedTracks, homeContentTab]);

  const quickAccessItems = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      artworkUrl: string;
      ambientColors: [string, string];
      subtitle: string;
      isActive: boolean;
      onPlay: () => void;
    }> = [];

    for (const pl of playlists.slice(0, 2)) {
      const plTracks = pl.trackIds
        .map((id) => catalogue.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t));
      const cover = plTracks[0] || dailyPopularTracks[0] || INITIAL_TRACKS[0];
      items.push({
        id: `qa-pl-${pl.id}`,
        title: pl.name,
        artworkUrl: cover.artworkUrl,
        ambientColors: cover.ambientColors,
        subtitle: pl.description,
        isActive: Boolean(currentTrack && queueSource === pl.name),
        onPlay: () => {
          if (plTracks.length > 0) {
            handlePlayFromContext(plTracks[0], plTracks, pl.name);
          } else {
            navigateToScreen('library');
          }
        },
      });
    }

    for (const track of dailyPopularTracks) {
      if (items.length >= 5) break;
      items.push({
        id: `qa-tr-${track.id}`,
        title: track.title,
        artworkUrl: track.artworkUrl,
        ambientColors: track.ambientColors,
        subtitle: track.artist,
        isActive: currentTrack?.id === track.id,
        onPlay: () => {
          if (currentTrack?.id === track.id) {
            handleTogglePlayPause();
          } else {
            handlePlayFromContext(track, dailyPopularTracks, 'Popular Songs');
          }
        },
      });
    }

    return items.slice(0, 5);
  }, [
    playlists,
    catalogue,
    dailyPopularTracks,
    currentTrack,
    queueSource,
    handlePlayFromContext,
    handleTogglePlayPause,
    navigateToScreen,
  ]);

  const heroTrack = currentTrack || INITIAL_TRACKS[0];
  const profileInitial = getProfileInitial(settings.profileName);

  return (
    <div className="min-h-screen bg-[#121212] text-white relative flex flex-col">
      {/* Dual-Deck HTML5 Audio Engine (Deck A & Deck B for Gapless Playback + Smooth Crossfade) */}
      {(['A', 'B'] as const).map((deckId) => {
        const completeDualDeckHandoff = (incomingTrack: Track, outgoingEl: HTMLAudioElement) => {
          const standby = getStandbyAudio();
          if (!standby) return false;
          const nextDeckId: 'A' | 'B' = activeDeckIdRef.current === 'A' ? 'B' : 'A';
          outgoingEl.pause();
          outgoingEl.currentTime = 0;
          outgoingEl.volume = 0;
          activeDeckIdRef.current = nextDeckId;
          audioRef.current = standby;
          standby.volume = getBaseOutputVolume();
          standby.playbackRate = playbackSpeed;
          skipNextSrcReloadForTrackIdRef.current = incomingTrack.id;
          preloadedStandbyTrackIdRef.current = null;
          crossfadeStateRef.current = {
            active: false,
            incomingTrackId: null,
            incomingTrack: null,
            handoffCompleted: false,
          };
          void handleNextTrack(false, true);
          return true;
        };

        return (
          <audio
            key={`vybe-audio-deck-${deckId}`}
            ref={(el) => {
              if (deckId === 'A') {
                deckARef.current = el;
              } else {
                deckBRef.current = el;
              }
              if (activeDeckIdRef.current === deckId) {
                audioRef.current = el;
              }
            }}
            preload="auto"
            onWaiting={() => {
              if (activeDeckIdRef.current === deckId) setIsBuffering(true);
            }}
            onPlaying={() => {
              if (activeDeckIdRef.current === deckId) setIsBuffering(false);
            }}
            onCanPlay={() => {
              if (activeDeckIdRef.current === deckId) setIsBuffering(false);
            }}
            onLoadedMetadata={(e) => {
              if (activeDeckIdRef.current !== deckId) return;
              const el = e.currentTarget;
              if (el.duration && Number.isFinite(el.duration) && el.duration > 30) {
                setDuration(Math.round(el.duration));
              }
            }}
            onTimeUpdate={(e) => {
              if (activeDeckIdRef.current !== deckId) return;
              const el = e.currentTarget;
              if (el.duration && Number.isFinite(el.duration) && currentTrack) {
                let effectiveSec = el.currentTime;
                if (el.duration > 30) {
                  setCurrentTime(el.currentTime);
                } else {
                  const targetDur = currentTrack.durationSeconds || el.duration;
                  const scaled = ((el.currentTime / el.duration) * targetDur) % targetDur;
                  effectiveSec = scaled;
                  setCurrentTime(scaled);
                }
                const tracker = activePlaybackTrackerRef.current;
                if (!tracker.track || tracker.track.id !== currentTrack.id) {
                  tracker.track = currentTrack;
                  tracker.startedAtMs = Date.now();
                  tracker.maxPositionSec = effectiveSec;
                  tracker.completedRecorded = false;
                } else if (effectiveSec > tracker.maxPositionSec) {
                  tracker.maxPositionSec = effectiveSec;
                }

                // Learn intentional language/vibe preferences once user genuinely listens >= 25s
                if (tracker.maxPositionSec >= 25) {
                  recordPositiveSessionTrack(sessionVibeFeedbackRef.current, currentTrack);
                }

                const totalDur =
                  el.duration > 30 ? el.duration : currentTrack.durationSeconds || el.duration || 180;
                if (
                  !tracker.completedRecorded &&
                  (tracker.maxPositionSec >= 180 ||
                    (totalDur > 0 && tracker.maxPositionSec / totalDur >= 0.75))
                ) {
                  tracker.completedRecorded = true;
                  recordListeningBehaviorEvent(dynamicTasteProfileRef.current, {
                    sessionId: sessionIdRef.current,
                    eventType: 'song_completed',
                    track: currentTrack,
                    playbackDurationSec: tracker.maxPositionSec,
                    totalDurationSec: totalDur,
                    source: tracker.source,
                    isManualSkip: false,
                  });
                  persistDynamicTasteProfile();
                }

                // Smooth Equal-Power Dual-Deck Crossfade Engine
                if (isPlaying && settings.crossfadeSeconds > 0 && el.duration > 30) {
                  const upcoming = getNextUpcomingTrack(twoTierQueueRef.current, {
                    repeatMode,
                    shuffle,
                    autoplayEnabled: settings.autoplayRecommendations,
                    isRadioMode,
                  });
                  const hasDistinctNext = Boolean(upcoming && upcoming.id !== currentTrack.id);
                  const cf = computeCrossfadeWindow(
                    effectiveSec,
                    totalDur,
                    settings.crossfadeSeconds,
                    repeatMode,
                    hasDistinctNext
                  );

                  if (cf.shouldTriggerCrossfade && upcoming) {
                    const standby = getStandbyAudio();
                    if (standby) {
                      const baseVol = getBaseOutputVolume();
                      if (!crossfadeStateRef.current.active) {
                        const cachedBlob = getCachedOfflineBlobUrlSync(upcoming.id);
                        const nextSrc =
                          cachedBlob || upcoming.streamUrl || getOrCreateTrackWavUrl(upcoming);
                        if (
                          preloadedStandbyTrackIdRef.current !== upcoming.id ||
                          standby.src !== nextSrc
                        ) {
                          standby.src = nextSrc;
                          preloadedStandbyTrackIdRef.current = upcoming.id;
                        }
                        standby.currentTime = 0;
                        standby.playbackRate = playbackSpeed;
                        standby.volume = Math.max(0, Math.min(1, baseVol * cf.incomingGain));
                        crossfadeStateRef.current = {
                          active: true,
                          incomingTrackId: upcoming.id,
                          incomingTrack: upcoming,
                          handoffCompleted: false,
                        };
                        standby.play().catch(() => {
                          crossfadeStateRef.current.active = false;
                        });
                      }

                      if (crossfadeStateRef.current.active) {
                        el.volume = Math.max(0, Math.min(1, baseVol * cf.outgoingGain));
                        standby.volume = Math.max(0, Math.min(1, baseVol * cf.incomingGain));
                        if (cf.progress >= 0.96 && !crossfadeStateRef.current.handoffCompleted) {
                          crossfadeStateRef.current.handoffCompleted = true;
                          completeDualDeckHandoff(upcoming, el);
                        }
                      }
                    }
                  }
                }
              }
            }}
            onEnded={(e) => {
              if (activeDeckIdRef.current !== deckId) return;
              const el = e.currentTarget;

              // 1. Complete in-flight crossfade seamlessly if track ended slightly before progress 0.96
              if (
                crossfadeStateRef.current.active &&
                !crossfadeStateRef.current.handoffCompleted &&
                crossfadeStateRef.current.incomingTrack
              ) {
                crossfadeStateRef.current.handoffCompleted = true;
                if (completeDualDeckHandoff(crossfadeStateRef.current.incomingTrack, el)) {
                  return;
                }
              }

              // 2. Instant Gapless Deck Swap when standby deck has the next track buffered
              if (settings.gaplessPlayback && repeatMode !== 'one') {
                const upcoming = getNextUpcomingTrack(twoTierQueueRef.current, {
                  repeatMode,
                  shuffle,
                  autoplayEnabled: settings.autoplayRecommendations,
                  isRadioMode,
                });
                const standby = getStandbyAudio();
                if (
                  upcoming &&
                  upcoming.id !== currentTrack?.id &&
                  standby &&
                  preloadedStandbyTrackIdRef.current === upcoming.id &&
                  standby.readyState >= 2
                ) {
                  standby.currentTime = 0;
                  standby.volume = getBaseOutputVolume();
                  standby.playbackRate = playbackSpeed;
                  standby.play().catch(() => {});
                  if (completeDualDeckHandoff(upcoming, el)) {
                    return;
                  }
                }
              }

              void handleNextTrack(false);
            }}
            onError={() => {
              if (activeDeckIdRef.current !== deckId) return;
              if (currentTrack) {
                recordListeningBehaviorEvent(dynamicTasteProfileRef.current, {
                  sessionId: sessionIdRef.current,
                  eventType: 'song_skipped',
                  track: currentTrack,
                  playbackDurationSec: activePlaybackTrackerRef.current.maxPositionSec,
                  totalDurationSec: currentTrack.durationSeconds || 180,
                  isNetworkOrCrashInterruption: true,
                });
              }
              consecutiveErrorCountRef.current += 1;
              if (consecutiveErrorCountRef.current <= 3) {
                void handleNextTrack(false);
                return;
              }
              setIsPlaying(false);
              setAudioStatusNote('Stream unavailable. Tap Next to continue.');
            }}
          />
        );
      })}

      {/* Subtle Top Gradient Wash */}
      <AmbientGlow
        colors={heroTrack.ambientColors}
        enabled={settings.artworkAmbientGlow && !(activeScreen === 'settings' && !selectedArtistName)}
        intensity={settings.glassIntensity}
      />

      {/* Spotify Top Bar */}
      <header
        className={`sticky top-0 z-30 items-center justify-between gap-4 px-4 sm:px-6 py-3 bg-[#121212]/95 backdrop-blur-md border-b border-[#1F1F1F] ${
          activeScreen === 'settings' && !selectedArtistName ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            aria-label="Open Profile & Settings"
            title={`${settings.profileName} · Settings`}
            onClick={() => navigateToScreen('settings')}
            className="w-8 h-8 rounded-full bg-[#1ED760] hover:bg-[#1FDF64] text-black font-display font-bold text-sm flex items-center justify-center shrink-0 transition-transform active:scale-95"
          >
            {profileInitial}
          </button>

          {!selectedArtistName && activeScreen === 'discover' ? (
            <div
              role="group"
              aria-label="Home content filter"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar"
            >
              {(['All', 'Music', 'Podcasts'] as const).map((tab) => {
                const isSelected = homeContentTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setHomeContentTab(tab);
                      if (tab === 'All') setCategoryFilter('All');
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap transition-colors ${
                      isSelected
                        ? 'bg-[#1ED760] text-black font-semibold'
                        : 'bg-[#282828] text-white hover:bg-[#333333] font-medium'
                    }`}
                  >
                    {tab}
                  </button>
                );
              })}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => navigateToScreen('discover')}
              className="font-display text-base font-bold tracking-tight text-white hover:text-[#1ED760] transition-colors whitespace-nowrap shrink-0"
            >
              VYBE
            </button>
          )}
        </div>

        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-6 text-sm font-semibold"
        >
          {(
            [
              { id: 'discover', label: 'Home' },
              { id: 'search', label: 'Search' },
              { id: 'library', label: 'Your Library' },
              { id: 'settings', label: 'Settings' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateToScreen(item.id)}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                activeScreen === item.id && !selectedArtistName
                  ? 'text-white underline underline-offset-8 decoration-[#1ED760] decoration-2'
                  : 'text-[#B3B3B3] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          {settings.offlineMode && (
            <button
              type="button"
              onClick={() => navigateToScreen('settings')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#282828] text-xs font-semibold text-[#1ED760] whitespace-nowrap shrink-0"
            >
              <WifiOff className="w-3.5 h-3.5" />
              <span>Offline</span>
            </button>
          )}
          {offlineTrackIds.length > 0 && !settings.offlineMode && (
            <button
              type="button"
              onClick={() => navigateToScreen('library')}
              title="View songs downloaded for offline streaming"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#282828] hover:bg-[#333333] text-xs font-semibold text-[#1ED760] transition-colors whitespace-nowrap shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{offlineTrackIds.length} Offline</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsFullScreenPlayerOpen(true)}
            className="hidden sm:inline-flex px-4 py-1.5 rounded-full text-xs font-bold bg-[#1ED760] hover:bg-[#1FDF64] text-black transition-colors whitespace-nowrap shrink-0"
          >
            Now Playing
          </button>
        </div>
      </header>

      {/* Main 12-Column Responsive Workspace */}
      <main
        className={`relative z-10 flex-1 max-w-[1440px] w-full mx-auto pb-36 lg:pb-28 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start ${
          activeScreen === 'settings' && !selectedArtistName
            ? 'px-0 pt-0 md:px-6 md:pt-4'
            : 'px-4 sm:px-6 pt-4'
        }`}
      >
        {/* Left Navigation & Playlists Rail (Desktop) */}
        <GlassSurface
          level={1}
          as="aside"
          className="hidden lg:flex lg:col-span-2 rounded-xl p-3.5 flex-col justify-between gap-6 sticky top-20"
        >
          <div className="space-y-5">
            <div className="space-y-1">
              {(
                [
                  { id: 'discover', label: 'Home', icon: Home },
                  { id: 'search', label: 'Search', icon: Search },
                  { id: 'library', label: 'Your Library', icon: Library },
                  { id: 'settings', label: 'Settings', icon: Settings },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = activeScreen === item.id && !selectedArtistName;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateToScreen(item.id)}
                    className={`w-full h-10 px-3 rounded-lg flex items-center gap-3 text-xs font-bold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#282828] text-white'
                        : 'text-[#B3B3B3] hover:text-white hover:bg-[#282828]/50'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-[#1ED760]' : ''}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-4 border-t border-[#282828] space-y-2">
              <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#B3B3B3]">
                Playlists
              </p>
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    setSelectedArtistName(null);
                    const plTracks = pl.trackIds
                      .map((id) => catalogue.find((t) => t.id === id))
                      .filter((t): t is Track => Boolean(t));
                    if (plTracks.length > 0) {
                      handlePlayFromContext(plTracks[0], plTracks, pl.name);
                    } else {
                      navigateToScreen('library');
                    }
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-[#282828] transition-colors group"
                >
                  <p className="text-xs font-semibold text-white truncate">
                    {pl.name}
                  </p>
                  <p className="text-[11px] text-[#B3B3B3] font-mono-tabular">
                    {pl.trackIds.length} tracks
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[#282828]">
            <input
              ref={quickImportInputRef}
              type="file"
              accept="audio/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleImportLocalAudioFiles(e.target.files);
                }
              }}
            />
            <button
              type="button"
              onClick={() => quickImportInputRef.current?.click()}
              className="w-full py-2.5 px-3 rounded-full bg-[#282828] hover:bg-[#333333] text-xs font-semibold text-white inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#1ED760]" />
              <span>Import Audio</span>
            </button>
          </div>
        </GlassSurface>

        {/* Center Main Content Column */}
        <div className="lg:col-span-6 space-y-6 min-w-0">
          {/* SPOTIFY ARTIST PROFILE VIEW */}
          {activeArtistProfile && selectedArtistName ? (
            <ArtistProfileView
              artistName={selectedArtistName}
              artistRemoteTracks={artistRemoteTracks}
              artistRemoteAlbums={artistRemoteAlbums}
              artistRemoteMeta={artistRemoteMeta}
              allKnownTracks={catalogue}
              isLoadingArtist={isLoadingArtistProfile}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              reduceMotion={settings.reduceMotion}
              likedTrackIds={likedTrackIds}
              offlineTrackIds={offlineTrackIdSet}
              downloadingTrackIds={downloadingTrackIdSet}
              isFollowing={followedArtists.some(
                (a) => a.toLowerCase() === activeArtistProfile.name.toLowerCase()
              )}
              onBack={() => setSelectedArtistName(null)}
              onToggleFollow={(name) => handleToggleFollowArtist(name)}
              onPlayTrackFromArtist={(track, contextTracks, label) =>
                handlePlayFromContext(track, contextTracks, label)
              }
              onTogglePlayPause={handleTogglePlayPause}
              onStartSongRadio={(track) => handleStartSongRadio(track)}
              onAddToQueue={handleAddToQueue}
              onToggleLike={handleToggleLike}
              onToggleOfflineDownload={handleToggleOfflineDownload}
              onDownloadAllOffline={handleDownloadBatchOffline}
              onSelectArtist={handleOpenArtistProfile}
            />
          ) : null}

          {/* SCREEN 1: SPOTIFY HOME */}
          {!activeArtistProfile && activeScreen === 'discover' && (
            <div className="space-y-7">
              {settings.offlineMode && (
                <div className="px-4 py-3 rounded-xl bg-[#181818] border border-[#282828] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <WifiOff className="w-4 h-4 text-[#1ED760] shrink-0" />
                    <p className="text-xs text-white truncate">
                      Offline mode is on · {offlineTrackIds.length} downloaded songs ready
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSettings((prev) => applySettingsUpdate(prev, { offlineMode: false }))
                    }
                    className="text-xs font-bold text-[#1ED760] hover:underline shrink-0"
                  >
                    Go Online
                  </button>
                </div>
              )}

              {/* Genre Filter Sub-Row when Music tab is selected */}
              {homeContentTab === 'Music' && (
                <div
                  role="group"
                  aria-label="Filter music by genre"
                  className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
                >
                  {moodAndGenrePills.map((cat) => {
                    const active = categoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`h-7 px-3.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-white text-black'
                            : 'bg-[#282828] text-white hover:bg-[#333333]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 1. Spotify 2-Column Quick Access Grid */}
              <section aria-label="Quick Access" className="grid grid-cols-2 gap-2">
                {/* Tile 1: Liked Songs */}
                <button
                  type="button"
                  onClick={() => {
                    const likedTracks = catalogue.filter((t) => likedTrackIds.includes(t.id));
                    if (likedTracks.length > 0) {
                      handlePlayFromContext(likedTracks[0], likedTracks, 'Liked Songs');
                    } else {
                      navigateToScreen('library');
                    }
                  }}
                  className="group flex items-center gap-2.5 rounded bg-[#282828] hover:bg-[#333333] transition-colors overflow-hidden text-left pr-2.5"
                >
                  <div className="w-12 h-12 shrink-0 bg-gradient-to-br from-[#450af5] to-[#c4efd9] flex items-center justify-center">
                    <Heart className="w-5 h-5 text-white fill-white" />
                  </div>
                  <span className="text-xs font-bold text-white truncate flex-1">
                    Liked Songs
                  </span>
                </button>

                {/* Tiles 2–6 */}
                {quickAccessItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onPlay}
                    className="group flex items-center gap-2.5 rounded bg-[#282828] hover:bg-[#333333] transition-colors overflow-hidden text-left pr-2.5 relative"
                  >
                    <ArtworkImage
                      src={item.artworkUrl}
                      title={item.title}
                      artist={item.subtitle}
                      ambientColors={item.ambientColors}
                      className="w-12 h-12 rounded-none shrink-0"
                    />
                    <span
                      className={`text-xs font-bold truncate flex-1 ${
                        item.isActive ? 'text-[#1ED760]' : 'text-white'
                      }`}
                    >
                      {item.title}
                    </span>
                  </button>
                ))}
              </section>

              {/* 2. Jump back in (Spotify Square Card Rail) */}
              <section aria-label="Jump back in" className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-bold tracking-tight text-white">
                    Jump back in
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowAllJumpBackIn((prev) => !prev)}
                    className="text-xs font-semibold text-[#B3B3B3] hover:text-white transition-colors"
                  >
                    {showAllJumpBackIn ? 'Show less' : 'Show all'}
                  </button>
                </div>

                <div
                  className={
                    showAllJumpBackIn
                      ? 'grid grid-cols-2 sm:grid-cols-3 gap-3.5'
                      : 'flex gap-3.5 overflow-x-auto no-scrollbar pb-1'
                  }
                >
                  {jumpBackInTracks.map((track) => {
                    const isActive = currentTrack?.id === track.id;
                    return (
                      <div
                        key={`jump-${track.id}`}
                        className={`group flex flex-col gap-2 ${
                          showAllJumpBackIn ? 'w-full' : 'flex-none w-[148px]'
                        }`}
                      >
                        <div className="relative aspect-square w-full rounded bg-[#181818] overflow-hidden">
                          <button
                            type="button"
                            aria-label={`Play ${track.title} by ${track.artist}`}
                            onClick={() =>
                              handlePlayFromContext(track, jumpBackInTracks, 'Jump back in')
                            }
                            className="w-full h-full block"
                          >
                            <ArtworkImage
                              src={track.artworkUrl}
                              title={track.title}
                              artist={track.artist}
                              ambientColors={track.ambientColors}
                              className="w-full h-full rounded-none object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          </button>

                          <button
                            type="button"
                            aria-label={
                              isActive && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`
                            }
                            onClick={() => {
                              if (isActive) {
                                handleTogglePlayPause();
                              } else {
                                handlePlayFromContext(track, jumpBackInTracks, 'Jump back in');
                              }
                            }}
                            className={`absolute bottom-2 right-2 w-10 h-10 rounded-full bg-[#1ED760] hover:bg-[#1FDF64] text-black shadow-lg inline-flex items-center justify-center transition-all duration-200 ${
                              isActive
                                ? 'opacity-100 translate-y-0'
                                : 'opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0'
                            }`}
                          >
                            {isActive && isPlaying ? (
                              <Pause className="w-4 h-4 fill-black text-black" />
                            ) : (
                              <Play className="w-4 h-4 fill-black text-black translate-x-[1px]" />
                            )}
                          </button>
                        </div>

                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              handlePlayFromContext(track, jumpBackInTracks, 'Jump back in')
                            }
                            className="text-left w-full"
                          >
                            <h3
                              className={`text-sm font-semibold truncate ${
                                isActive ? 'text-[#1ED760]' : 'text-white'
                              }`}
                            >
                              {track.title}
                            </h3>
                          </button>
                          <ClickableArtistNames
                            artistCredit={track.artist}
                            onSelectArtist={handleOpenArtistProfile}
                            className="text-xs text-[#B3B3B3] truncate"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 3. Quick picks (Start radio from a song + Clean Track Rows) */}
              <section aria-label="Quick picks" className="space-y-3">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-medium uppercase tracking-wider text-[#B3B3B3] block">
                      Start radio from a song
                    </span>
                    <h2 className="font-display text-xl font-bold tracking-tight text-white">
                      {categoryFilter === 'All' ? 'Quick picks' : `${categoryFilter} quick picks`}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => loadGenZRecommendations(false)}
                      disabled={isLoadingRecommended || isLoadingGenre}
                      aria-label="Refresh quick picks"
                      title="Refresh quick picks"
                      className="w-8 h-8 rounded-full border border-[#535353] hover:border-white text-[#B3B3B3] hover:text-white inline-flex items-center justify-center transition-colors disabled:opacity-40"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          isLoadingRecommended || isLoadingGenre ? 'animate-spin' : ''
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (quickPickTracks.length > 0) {
                          handlePlayFromContext(
                            quickPickTracks[0],
                            quickPickTracks,
                            'Quick picks'
                          );
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-full border border-[#535353] hover:border-white text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      Play all
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  {quickPickTracks.slice(0, 8).map((track) => {
                    const isActive = currentTrack?.id === track.id;
                    const isLiked = likedTrackIds.includes(track.id);
                    const isOffline = offlineTrackIdSet.has(track.id);
                    const isDownloading = downloadingTrackIdSet.has(track.id);
                    return (
                      <div
                        key={track.id}
                        className={`flex items-center justify-between gap-2 py-1.5 px-2 -mx-2 rounded-lg transition-colors ${
                          isActive ? 'bg-[#282828]/80' : 'hover:bg-[#282828]/60'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            handlePlayFromContext(
                              track,
                              quickPickTracks,
                              categoryFilter === 'All' ? 'Quick picks' : categoryFilter
                            )
                          }
                          aria-label={`Play ${track.title} by ${track.artist}`}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        >
                          <ArtworkImage
                            src={track.artworkUrl}
                            title={track.title}
                            artist={track.artist}
                            ambientColors={track.ambientColors}
                            className="w-12 h-12 rounded shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {isActive && (
                                <EqualizerGlyph
                                  isPlaying={isPlaying}
                                  reduceMotion={settings.reduceMotion}
                                />
                              )}
                              <p
                                className={`text-sm font-semibold truncate ${
                                  isActive ? 'text-[#1ED760]' : 'text-white'
                                }`}
                              >
                                {track.title}
                              </p>
                              {isOffline && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono-tabular font-semibold bg-[#1ED760]/15 text-[#1ED760] shrink-0">
                                  OFFLINE
                                </span>
                              )}
                            </div>
                            <ClickableArtistNames
                              artistCredit={track.artist}
                              onSelectArtist={handleOpenArtistProfile}
                              className="text-xs text-[#B3B3B3] truncate mt-0.5"
                            />
                          </div>
                        </button>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleLike(track.id)}
                            aria-label={
                              isLiked
                                ? `Remove ${track.title} from Liked Songs`
                                : `Add ${track.title} to Liked Songs`
                            }
                            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                              isLiked
                                ? 'text-[#1ED760]'
                                : 'text-[#B3B3B3] hover:text-white'
                            }`}
                          >
                            {isLiked ? (
                              <CheckCircle2 className="w-5 h-5 fill-[#1ED760]/20" />
                            ) : (
                              <PlusCircle className="w-5 h-5" />
                            )}
                          </button>

                          <TrackActionsMenu
                            track={track}
                            isLiked={isLiked}
                            isOffline={isOffline}
                            isDownloading={isDownloading}
                            onToggleLike={handleToggleLike}
                            onPlayNext={handlePlayNextInQueue}
                            onAddToQueue={handleAddToQueue}
                            onStartSongRadio={handleStartSongRadio}
                            onToggleOfflineDownload={handleToggleOfflineDownload}
                            onSelectArtist={handleOpenArtistProfile}
                            onDislike={handleDislikeTrack}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 4. Your favorite artists (Circular Avatars Rail) */}
              {favoriteArtistsList.length > 0 && (
                <section aria-label="Your favorite artists" className="space-y-3">
                  <h2 className="font-display text-xl font-bold tracking-tight text-white">
                    Your favorite artists
                  </h2>
                  <div className="flex gap-4 overflow-x-auto no-scrollbar pb-1">
                    {favoriteArtistsList.map((art) => (
                      <button
                        key={art.name}
                        type="button"
                        onClick={() => handleOpenArtistProfile(art.name)}
                        className="flex-none w-[112px] flex flex-col items-center gap-2 text-center group"
                      >
                        <ArtworkImage
                          src={art.artworkUrl}
                          title={art.name}
                          artist={art.name}
                          ambientColors={art.ambientColors}
                          className="w-[112px] h-[112px] rounded-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                        <span className="text-xs font-semibold text-white group-hover:underline truncate w-full">
                          {art.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* 5. Personalized Shelves (When user has listening signals) */}
              {settings.personalizationEnabled &&
                personalizedHomeSections
                  .filter((sec) => sec.items.length >= 2)
                  .slice(0, 2)
                  .map((section) => (
                    <section key={section.id} className="space-y-3">
                      <div>
                        <h2 className="font-display text-lg font-bold tracking-tight text-white">
                          {section.title}
                        </h2>
                        <p className="text-xs text-[#B3B3B3]">{section.subtitle}</p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {section.items.slice(0, 4).map((item) => {
                          const track = item.track;
                          const isActive = currentTrack?.id === track.id;
                          return (
                            <div
                              key={`${section.id}-${track.id}`}
                              className={`group p-2.5 rounded-xl flex items-center justify-between gap-2.5 transition-colors ${
                                isActive
                                  ? 'bg-[#282828] ring-1 ring-[#1ED760]/40'
                                  : 'bg-[#181818] hover:bg-[#282828]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  handlePlayFromContext(
                                    track,
                                    section.items.map((s) => s.track),
                                    section.title
                                  )
                                }
                                className="flex items-center gap-3 min-w-0 flex-1 text-left"
                              >
                                <ArtworkImage
                                  src={track.artworkUrl}
                                  title={track.title}
                                  artist={track.artist}
                                  ambientColors={track.ambientColors}
                                  className="w-11 h-11 rounded shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <p
                                    className={`text-sm font-semibold truncate ${
                                      isActive ? 'text-[#1ED760]' : 'text-white'
                                    }`}
                                  >
                                    {track.title}
                                  </p>
                                  <ClickableArtistNames
                                    artistCredit={track.artist}
                                    onSelectArtist={handleOpenArtistProfile}
                                    className="text-xs text-[#B3B3B3] truncate"
                                  />
                                </div>
                              </button>

                              <TrackActionsMenu
                                track={track}
                                isLiked={likedTrackIds.includes(track.id)}
                                isOffline={offlineTrackIdSet.has(track.id)}
                                isDownloading={downloadingTrackIdSet.has(track.id)}
                                onToggleLike={handleToggleLike}
                                onPlayNext={handlePlayNextInQueue}
                                onAddToQueue={handleAddToQueue}
                                onStartSongRadio={handleStartSongRadio}
                                onToggleOfflineDownload={handleToggleOfflineDownload}
                                onSelectArtist={handleOpenArtistProfile}
                                onDislike={handleDislikeTrack}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}

              {/* 6. Top Charts by Region */}
              <section className="rounded-xl p-4 sm:p-5 space-y-3.5 bg-[#181818] border border-[#1F1F1F]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-lg font-bold tracking-tight text-white">
                        Top Charts
                      </h2>
                      {isTopSongsShuffled && (
                        <span className="px-2 py-0.5 rounded-full bg-[#1ED760]/15 text-[10px] font-semibold text-[#1ED760]">
                          Shuffled
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#B3B3B3]">Daily top tracks by region</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      {(['Punjabi', 'Hindi', 'India', 'Global'] as const).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setChartCategory(cat)}
                          className={`h-7 px-3 rounded-full text-xs font-semibold transition-colors ${
                            chartCategory === cat
                              ? 'bg-[#1ED760] text-black'
                              : 'bg-[#282828] text-white hover:bg-[#333333]'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleShuffleAllTopSongs}
                      disabled={isLoadingCharts || isShufflingTopSongs}
                      aria-label={`Shuffle All ${chartCategory} Top Songs`}
                      className="h-7 px-3 rounded-full text-xs font-bold border border-[#535353] hover:border-white text-white inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Shuffle
                        className={`w-3.5 h-3.5 text-[#1ED760] ${
                          isShufflingTopSongs ? 'animate-spin' : ''
                        }`}
                      />
                      <span>Shuffle</span>
                    </button>
                  </div>
                </div>

                {providerNotice && (
                  <div className="p-3 rounded-lg bg-[#282828] flex items-center justify-between gap-3 text-xs text-[#B3B3B3]">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-[#1ED760] shrink-0" />
                      <span>{providerNotice}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setProviderNotice(null)}
                      aria-label="Dismiss notice"
                      className="text-[#B3B3B3] hover:text-white p-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {chartError ? (
                  <p className="text-xs text-[#B3B3B3] py-3">{chartError}</p>
                ) : isLoadingCharts && chartTracks.length === 0 ? (
                  <p className="text-xs text-[#B3B3B3] py-4 text-center">
                    Loading {chartCategory} chart...
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {chartTracks.map((track, idx) => {
                      const isActive = currentTrack?.id === track.id;
                      const isOffline = offlineTrackIdSet.has(track.id);
                      const isDownloading = downloadingTrackIdSet.has(track.id);
                      return (
                        <div
                          key={track.id}
                          className={`group p-2 rounded-lg flex items-center justify-between gap-2 transition-colors ${
                            isActive ? 'bg-[#282828]' : 'hover:bg-[#282828]/70'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              handlePlayFromContext(
                                track,
                                chartTracks,
                                `${chartCategory} Chart`
                              )
                            }
                            className="flex items-center gap-3 min-w-0 flex-1 text-left"
                          >
                            <span className="w-5 text-center font-mono-tabular text-xs font-bold text-[#B3B3B3]">
                              {idx + 1}
                            </span>
                            <ArtworkImage
                              src={track.artworkUrl}
                              title={track.title}
                              artist={track.artist}
                              ambientColors={track.ambientColors}
                              className="w-11 h-11 rounded shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-sm font-semibold truncate ${
                                  isActive ? 'text-[#1ED760]' : 'text-white'
                                }`}
                              >
                                {track.title}
                              </p>
                              <ClickableArtistNames
                                artistCredit={track.artist}
                                onSelectArtist={handleOpenArtistProfile}
                                className="text-xs text-[#B3B3B3] truncate"
                              />
                            </div>
                          </button>

                          <TrackActionsMenu
                            track={track}
                            isLiked={likedTrackIds.includes(track.id)}
                            isOffline={isOffline}
                            isDownloading={isDownloading}
                            onToggleLike={handleToggleLike}
                            onPlayNext={handlePlayNextInQueue}
                            onAddToQueue={handleAddToQueue}
                            onStartSongRadio={handleStartSongRadio}
                            onToggleOfflineDownload={handleToggleOfflineDownload}
                            onSelectArtist={handleOpenArtistProfile}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* SCREEN 2: SPOTIFY SEARCH */}
          {!activeArtistProfile && activeScreen === 'search' && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  Search
                </h1>
              </div>

              {/* Search Input */}
              <div className="relative flex items-center">
                <Search className="w-5 h-5 text-[#B3B3B3] absolute left-4 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setForceLiteralQuery(false);
                    setSearchQuery(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchQuery.trim()) {
                      recordSearchHistoryTerm(searchQuery.trim());
                    }
                  }}
                  placeholder="What do you want to play?"
                  aria-label="Search songs, artists, or albums"
                  className="w-full h-12 pl-12 pr-12 rounded-full bg-[#282828] border border-transparent focus:border-white/30 text-sm text-white placeholder-[#B3B3B3] caret-[#1ED760] focus:outline-none transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setForceLiteralQuery(false);
                      setSearchQuery('');
                    }}
                    aria-label="Clear search query"
                    className="absolute right-3.5 p-1.5 rounded-full text-[#B3B3B3] hover:text-white hover:bg-white/[0.08]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Spell-Correction Suggestion Banner */}
              {!forceLiteralQuery &&
                spellSuggestion &&
                spellSuggestion.isCorrected &&
                combinedSearchResults.length > 0 &&
                normalizeSearchText(spellSuggestion.correctedQuery) !==
                  normalizeSearchText(searchQuery) && (
                  <div className="p-3.5 rounded-xl bg-[#181818] border border-[#282828] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Sparkles className="w-4 h-4 text-[#1ED760] shrink-0" />
                      <span className="text-[#B3B3B3]">Showing results for</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery(spellSuggestion.correctedQuery);
                          recordSearchHistoryTerm(spellSuggestion.correctedQuery);
                        }}
                        className="font-semibold text-[#1ED760] underline underline-offset-4 hover:text-white transition-colors"
                      >
                        {spellSuggestion.correctedQuery}
                      </button>
                      <span className="text-[#B3B3B3]">·</span>
                      <button
                        type="button"
                        onClick={() => setForceLiteralQuery(true)}
                        className="text-[#B3B3B3] hover:text-white underline underline-offset-4"
                      >
                        Search instead for “{searchQuery.trim()}”
                      </button>
                    </div>

                    {spellSuggestion.sources && spellSuggestion.sources.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {spellSuggestion.sources.slice(0, 2).map((src) => (
                          <a
                            key={src.uri}
                            href={src.uri}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#282828] hover:bg-[#333333] text-[11px] text-white transition-colors"
                          >
                            <span className="truncate max-w-[140px]">{src.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}

              {/* Search Scope Filters */}
              <div
                role="group"
                aria-label="Search result filters"
                className="flex items-center gap-2 overflow-x-auto no-scrollbar"
              >
                {(['all', 'songs', 'artists', 'albums', 'playlists'] as const).map(
                  (scope) => (
                    <button
                      key={scope}
                      type="button"
                      onClick={() => setSearchScope(scope)}
                      className={`h-8 px-3.5 rounded-full text-xs font-semibold capitalize transition-colors whitespace-nowrap shrink-0 ${
                        searchScope === scope
                          ? 'bg-[#1ED760] text-black'
                          : 'bg-[#282828] text-white hover:bg-[#333333]'
                      }`}
                    >
                      {scope}
                    </button>
                  )
                )}
              </div>

              {/* Recent Searches & Suggestions */}
              {!searchQuery.trim() && (
                <div className="space-y-3">
                  {recentSearches.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#B3B3B3] flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Recent Searches</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setRecentSearches([])}
                          className="text-xs text-[#B3B3B3] hover:text-white"
                        >
                          Clear History
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {recentSearches.map((term) => (
                          <div
                            key={term}
                            className="inline-flex items-center gap-1 pl-3 pr-1.5 py-1 rounded-full text-xs text-white bg-[#282828]"
                          >
                            <button
                              type="button"
                              onClick={() => setSearchQuery(term)}
                              className="hover:text-[#1ED760] transition-colors"
                            >
                              {term}
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove ${term} from search history`}
                              onClick={() =>
                                setRecentSearches((prev) =>
                                  prev.filter((item) => item !== term)
                                )
                              }
                              className="p-0.5 rounded-full text-[#B3B3B3] hover:text-white"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-[#B3B3B3] mr-1">Try searching:</span>
                    {DISCOVERY_SUGGESTIONS.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => {
                          setSearchQuery(term);
                          recordSearchHistoryTerm(term);
                        }}
                        className="px-3 py-1 rounded-full text-xs font-medium text-white bg-[#282828] hover:bg-[#333333] transition-colors whitespace-nowrap shrink-0"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Loading Indicator */}
              {isSearchingRemote && (
                <p className="text-xs text-[#B3B3B3] flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#1ED760]" />
                  <span>Searching tracks...</span>
                </p>
              )}

              {/* Error State */}
              {!isSearchingRemote &&
                (searchStatus === 'rate_limited' ||
                  searchStatus === 'network_error' ||
                  searchStatus === 'api_error') &&
                combinedSearchResults.length === 0 && (
                  <div className="p-4 rounded-xl bg-[#181818] border border-[#282828] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs text-white">
                      <AlertCircle className="w-4 h-4 text-[#ED3B4C] shrink-0" />
                      <span>
                        {searchError ||
                          (searchStatus === 'rate_limited'
                            ? 'Search is temporarily rate-limited. Please wait a moment and retry.'
                            : 'Network error while searching. Check your connection and retry.')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSearchRetryTick((t) => t + 1)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#1ED760] hover:bg-[#1FDF64] text-black shrink-0"
                    >
                      Retry
                    </button>
                  </div>
                )}

              {/* Top Result Card */}
              {searchScope !== 'playlists' &&
                searchQuery.trim().length > 0 &&
                combinedSearchResults.length > 0 && (
                  <div className="p-4 rounded-xl bg-[#181818] hover:bg-[#282828] border border-[#1F1F1F] flex items-center justify-between gap-4 group transition-colors">
                    <div className="flex items-center gap-4 min-w-0 flex-1">
                      <ArtworkImage
                        src={combinedSearchResults[0].artworkUrl}
                        title={combinedSearchResults[0].title}
                        artist={combinedSearchResults[0].artist}
                        ambientColors={combinedSearchResults[0].ambientColors}
                        className="w-20 h-20 rounded-md shadow-lg shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#282828] text-[#1ED760]">
                          Top Result
                        </span>
                        <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                          {combinedSearchResults[0].title}
                        </h2>
                        <div className="text-xs text-[#B3B3B3] truncate">
                          Song ·{' '}
                          <ClickableArtistNames
                            artistCredit={combinedSearchResults[0].artist}
                            onSelectArtist={handleOpenArtistProfile}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <TrackActionsMenu
                        track={combinedSearchResults[0]}
                        isLiked={likedTrackIds.includes(combinedSearchResults[0].id)}
                        isOffline={offlineTrackIdSet.has(combinedSearchResults[0].id)}
                        isDownloading={downloadingTrackIdSet.has(combinedSearchResults[0].id)}
                        onToggleLike={handleToggleLike}
                        onPlayNext={handlePlayNextInQueue}
                        onAddToQueue={handleAddToQueue}
                        onStartSongRadio={handleStartSongRadio}
                        onToggleOfflineDownload={handleToggleOfflineDownload}
                        onSelectArtist={handleOpenArtistProfile}
                      />

                      <button
                        type="button"
                        onClick={() => {
                          recordSearchHistoryTerm(searchQuery.trim());
                          handlePlayFromContext(
                            combinedSearchResults[0],
                            combinedSearchResults,
                            'Search'
                          );
                        }}
                        aria-label={`Play top result ${combinedSearchResults[0].title}`}
                        className="w-12 h-12 rounded-full bg-[#1ED760] hover:bg-[#1FDF64] text-black shadow-lg inline-flex items-center justify-center transition-transform active:scale-95 shrink-0"
                      >
                        <Play className="w-5 h-5 fill-black text-black translate-x-[1px]" />
                      </button>
                    </div>
                  </div>
                )}

              {/* Search Results */}
              <GlassSurface level={1} className="rounded-xl p-4 space-y-1">
                {searchScope === 'playlists' ? (
                  matchingPlaylists.length === 0 ? (
                    <div className="py-10 text-center space-y-1.5">
                      <p className="text-sm font-semibold text-white">
                        No matching playlists
                      </p>
                      <p className="text-xs text-[#B3B3B3]">
                        Try another playlist name or switch to Songs.
                      </p>
                    </div>
                  ) : (
                    matchingPlaylists.map((pl) => {
                      const plTracks = pl.trackIds
                        .map((id) => catalogue.find((t) => t.id === id))
                        .filter((t): t is Track => Boolean(t));
                      return (
                        <div
                          key={pl.id}
                          className="h-14 px-3 rounded-lg flex items-center justify-between gap-3 hover:bg-[#282828]"
                        >
                          <div>
                            <p className="text-sm font-semibold text-white">
                              {pl.name}
                            </p>
                            <p className="text-xs text-[#B3B3B3]">
                              {plTracks.length} tracks
                            </p>
                          </div>
                          <GlassIconButton
                            size="sm"
                            label={`Play playlist ${pl.name}`}
                            onClick={() => {
                              if (plTracks.length > 0) {
                                handlePlayFromContext(plTracks[0], plTracks, pl.name);
                              }
                            }}
                          >
                            <Play className="w-4 h-4 text-[#1ED760] fill-[#1ED760]" />
                          </GlassIconButton>
                        </div>
                      );
                    })
                  )
                ) : combinedSearchResults.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <Disc3 className="w-8 h-8 text-[#B3B3B3] mx-auto opacity-60" />
                    <p className="text-sm font-semibold text-white">
                      No matching songs
                    </p>
                    <p className="text-xs text-[#B3B3B3]">
                      Try a song title, artist name, or a different spelling.
                    </p>
                  </div>
                ) : (
                  combinedSearchResults.map((track, idx) => {
                    const isActive = currentTrack?.id === track.id;
                    const isLiked = likedTrackIds.includes(track.id);
                    const isOffline = offlineTrackIdSet.has(track.id);
                    const isDownloading = downloadingTrackIdSet.has(track.id);
                    return (
                      <div
                        key={track.id}
                        className={`group h-16 px-2.5 sm:px-3 rounded-lg flex items-center justify-between gap-2.5 sm:gap-3 transition-colors ${
                          isActive ? 'bg-[#282828]' : 'hover:bg-[#282828]/70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (searchQuery.trim()) {
                              recordSearchHistoryTerm(searchQuery.trim());
                            }
                            handlePlayFromContext(
                              track,
                              combinedSearchResults,
                              'Search'
                            );
                          }}
                          className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 text-left"
                        >
                          <span className="w-5 text-center text-xs font-mono-tabular text-[#B3B3B3] shrink-0">
                            {isActive ? (
                              <EqualizerGlyph
                                isPlaying={isPlaying}
                                reduceMotion={settings.reduceMotion}
                              />
                            ) : (
                              <>
                                <span className="group-hover:hidden">{idx + 1}</span>
                                <Play className="w-3.5 h-3.5 mx-auto hidden group-hover:inline fill-white text-white" />
                              </>
                            )}
                          </span>

                          <ArtworkImage
                            src={track.artworkUrl}
                            title={track.title}
                            artist={track.artist}
                            ambientColors={track.ambientColors}
                            className="w-11 h-11 rounded shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <p
                                className={`text-sm font-semibold truncate ${
                                  isActive ? 'text-[#1ED760]' : 'text-white'
                                }`}
                              >
                                {track.title}
                              </p>
                              {isOffline && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono-tabular font-semibold bg-[#1ED760]/15 text-[#1ED760] shrink-0">
                                  OFFLINE
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#B3B3B3] truncate">
                              <ClickableArtistNames
                                artistCredit={track.artist}
                                onSelectArtist={handleOpenArtistProfile}
                              />
                              <span className="hidden sm:inline"> · {track.album}</span>
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <span className="hidden sm:inline text-xs font-mono-tabular text-[#B3B3B3] mr-1">
                            {formatDuration(track.durationSeconds)}
                          </span>
                          <GlassIconButton
                            size="sm"
                            label={
                              isLiked
                                ? `Remove ${track.title} from Liked`
                                : `Add ${track.title} to Liked`
                            }
                            active={isLiked}
                            onClick={() => handleToggleLike(track.id)}
                            className="hidden sm:inline-flex"
                          >
                            {isLiked ? (
                              <CheckCircle2 className="w-4 h-4 text-[#1ED760] fill-[#1ED760]/20" />
                            ) : (
                              <PlusCircle className="w-4 h-4" />
                            )}
                          </GlassIconButton>
                          <TrackActionsMenu
                            track={track}
                            isLiked={isLiked}
                            isOffline={isOffline}
                            isDownloading={isDownloading}
                            onToggleLike={handleToggleLike}
                            onPlayNext={handlePlayNextInQueue}
                            onAddToQueue={handleAddToQueue}
                            onStartSongRadio={handleStartSongRadio}
                            onToggleOfflineDownload={handleToggleOfflineDownload}
                            onSelectArtist={handleOpenArtistProfile}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </GlassSurface>
            </div>
          )}

          {/* SCREEN 3: YOUR LIBRARY */}
          {!activeArtistProfile && activeScreen === 'library' && (
            <LibraryAndPlaylistsView
              allTracks={catalogue}
              likedTrackIds={likedTrackIds}
              offlineTrackIds={offlineTrackIds}
              downloadingTrackIds={downloadingTrackIds}
              recentlyPlayedIds={recentlyPlayedIds}
              playlists={playlists}
              currentTrackId={currentTrack?.id || null}
              isPlaying={isPlaying}
              reduceMotion={settings.reduceMotion}
              onPlayTrack={(track) =>
                handlePlayFromContext(track, catalogue, 'Library')
              }
              onPlayPlaylist={(pl) => {
                const plTracks = pl.trackIds
                  .map((id) => catalogue.find((t) => t.id === id))
                  .filter((t): t is Track => Boolean(t));
                if (plTracks.length > 0) {
                  handlePlayFromContext(plTracks[0], plTracks, pl.name);
                }
              }}
              onPlayNext={handlePlayNextInQueue}
              onAddToQueue={handleAddToQueue}
              onToggleLike={handleToggleLike}
              onToggleOfflineDownload={handleToggleOfflineDownload}
              onSelectArtist={handleOpenArtistProfile}
              onCreatePlaylist={(name, description) => {
                const newPl: Playlist = {
                  id: `playlist:${Date.now()}`,
                  name,
                  description,
                  createdAt: new Date().toISOString().slice(0, 10),
                  trackIds: currentTrack ? [currentTrack.id] : [],
                };
                setPlaylists((prev) => [newPl, ...prev]);
              }}
              onDeletePlaylist={(id) => {
                setPlaylists((prev) => prev.filter((p) => p.id !== id));
              }}
              onAddTrackToPlaylist={(playlistId, trackId) => {
                setPlaylists((prev) =>
                  prev.map((p) =>
                    p.id === playlistId && !p.trackIds.includes(trackId)
                      ? { ...p, trackIds: [...p.trackIds, trackId] }
                      : p
                  )
                );
                const targetTrack =
                  catalogue.find((t) => t.id === trackId) ||
                  queue.find((t) => t.id === trackId) ||
                  null;
                if (targetTrack) {
                  recordListeningBehaviorEvent(dynamicTasteProfileRef.current, {
                    sessionId: sessionIdRef.current,
                    eventType: 'playlist_track_added',
                    track: targetTrack,
                    playbackDurationSec: 0,
                    totalDurationSec: targetTrack.durationSeconds || 180,
                  });
                  persistDynamicTasteProfile();
                }
              }}
              onRemoveTrackFromPlaylist={(playlistId, trackId) => {
                setPlaylists((prev) =>
                  prev.map((p) =>
                    p.id === playlistId
                      ? { ...p, trackIds: p.trackIds.filter((id) => id !== trackId) }
                      : p
                  )
                );
                const targetTrack =
                  catalogue.find((t) => t.id === trackId) ||
                  queue.find((t) => t.id === trackId) ||
                  null;
                if (targetTrack) {
                  recordListeningBehaviorEvent(dynamicTasteProfileRef.current, {
                    sessionId: sessionIdRef.current,
                    eventType: 'playlist_track_removed',
                    track: targetTrack,
                    playbackDurationSec: 0,
                    totalDurationSec: targetTrack.durationSeconds || 180,
                  });
                  persistDynamicTasteProfile();
                }
              }}
              onImportLocalFiles={handleImportLocalAudioFiles}
              onRescanMediaStore={() => {
                setCatalogue((prev) =>
                  deduplicateTracks([...prev, ...INITIAL_TRACKS], false)
                );
              }}
            />
          )}

          {/* SCREEN 4: SPOTIFY SETTINGS */}
          {!activeArtistProfile && activeScreen === 'settings' && (
            <SettingsAndAndroidView
              settings={settings}
              onBack={() => navigateToScreen(previousScreenRef.current || 'discover')}
              onUpdateSettings={(partial) => {
                setSettings((prev) => {
                  const next = applySettingsUpdate(prev, partial);
                  if (partial.defaultRepeatMode) {
                    setRepeatMode(partial.defaultRepeatMode);
                  }
                  if (typeof partial.personalizationEnabled === 'boolean') {
                    dynamicTasteProfileRef.current.personalizationEnabled =
                      partial.personalizationEnabled;
                    persistDynamicTasteProfile();
                  }
                  return next;
                });
              }}
              cachedTrackCount={catalogue.length}
              likedCount={likedTrackIds.length}
              dislikedCount={dislikedTrackIds.length}
              tasteEventCount={dynamicTasteProfileRef.current.totalMeaningfulEvents}
              playlistCount={playlists.length}
              historyCount={recentlyPlayedIds.length}
              searchHistoryCount={recentSearches.length}
              offlineCount={offlineTrackIds.length}
              onClearCache={() => {
                clearProviderRuntimeCaches();
                setAudiusTrending([]);
                setRemoteSearchResults([]);
              }}
              onClearPlaybackHistory={() => setRecentlyPlayedIds([])}
              onClearSearchHistory={() => setRecentSearches([])}
              onResetTasteProfile={handleResetTasteProfile}
            />
          )}
        </div>

        {/* Right Persistent Now-Playing, Synchronized Lyrics & Queue Dock (Desktop) */}
        <div className="lg:col-span-4">
          <NowPlayingCanvas
            currentTrack={currentTrack}
            queue={queue}
            currentIndex={currentIndex}
            queueSource={queueSource}
            queueEnded={queueEnded}
            isPlaying={isPlaying}
            isBuffering={isBuffering}
            currentTime={currentTime}
            duration={duration}
            volume={volume}
            isMuted={isMuted}
            playbackSpeed={playbackSpeed}
            shuffle={shuffle}
            repeatMode={repeatMode}
            isLiked={currentTrack ? likedTrackIds.includes(currentTrack.id) : false}
            isOfflineDownloaded={
              currentTrack ? offlineTrackIdSet.has(currentTrack.id) : false
            }
            isDownloadingOffline={
              currentTrack ? downloadingTrackIdSet.has(currentTrack.id) : false
            }
            onToggleOfflineDownload={handleToggleOfflineDownload}
            onSelectArtist={handleOpenArtistProfile}
            reduceMotion={settings.reduceMotion}
            audioStatusNote={audioStatusNote}
            lyricsLoading={lyricsLoading}
            lyricsResult={lyricsResult}
            onRetryLyrics={() => setLyricsRetryTick((t) => t + 1)}
            isFullScreenOpen={isFullScreenPlayerOpen}
            onOpenFullScreen={() => setIsFullScreenPlayerOpen(true)}
            onCloseFullScreen={() => setIsFullScreenPlayerOpen(false)}
            onTogglePlayPause={handleTogglePlayPause}
            onPrevious={handlePreviousTrack}
            onNext={() => handleNextTrack(true)}
            onSeek={handleSeek}
            onVolumeChange={(v) => {
              setIsMuted(false);
              setVolume(v);
            }}
            onToggleMute={() => setIsMuted((m) => !m)}
            onCyclePlaybackSpeed={handleCyclePlaybackSpeed}
            onToggleShuffle={handleToggleShuffle}
            onCycleRepeatMode={handleCycleRepeatMode}
            onToggleLike={handleToggleLike}
            manualQueue={twoTierQueue.manualQueue}
            contextQueue={twoTierQueue.contextQueue}
            autoplayQueue={twoTierQueue.autoplayQueue}
            contextSourceLabel={twoTierQueue.contextSourceLabel}
            autoplayEnabled={settings.autoplayRecommendations}
            isReplenishingAutoplay={isReplenishingAutoplay}
            onToggleAutoplay={handleToggleAutoplaySimilar}
            onSelectTierItem={handleSelectTierItem}
            onMoveTierItem={handleMoveTierItem}
            onRemoveTierItem={handleRemoveTierItem}
            onClearManualQueue={handleClearManualQueue}
            onSelectQueueIndex={(idx) => {
              const histLen = twoTierQueueRef.current.history.length;
              const manualLen = twoTierQueueRef.current.manualQueue.length;
              const ctxLen = twoTierQueueRef.current.contextQueue.length;
              const offset = idx - histLen - 1;
              if (offset >= 0 && offset < manualLen) {
                handleSelectTierItem('manual', offset);
              } else if (offset >= manualLen && offset < manualLen + ctxLen) {
                handleSelectTierItem('context', offset - manualLen);
              } else if (offset >= manualLen + ctxLen) {
                handleSelectTierItem('autoplay', offset - manualLen - ctxLen);
              }
            }}
            onMoveQueueItem={(fromIdx, toIdx) => {
              const histLen = twoTierQueueRef.current.history.length;
              const manualLen = twoTierQueueRef.current.manualQueue.length;
              const ctxLen = twoTierQueueRef.current.contextQueue.length;
              const resolveTier = (flatIdx: number): { tier: QueueTier; idx: number } | null => {
                const offset = flatIdx - histLen - 1;
                if (offset >= 0 && offset < manualLen) return { tier: 'manual', idx: offset };
                if (offset >= manualLen && offset < manualLen + ctxLen) {
                  return { tier: 'context', idx: offset - manualLen };
                }
                if (offset >= manualLen + ctxLen) {
                  return { tier: 'autoplay', idx: offset - manualLen - ctxLen };
                }
                return null;
              };
              const from = resolveTier(fromIdx);
              const to = resolveTier(toIdx);
              if (from && to) {
                handleMoveTierItem(from.tier, from.idx, to.tier, to.idx);
              }
            }}
            onRemoveQueueItem={(idx) => {
              const histLen = twoTierQueueRef.current.history.length;
              const manualLen = twoTierQueueRef.current.manualQueue.length;
              const ctxLen = twoTierQueueRef.current.contextQueue.length;
              const offset = idx - histLen - 1;
              if (offset >= 0 && offset < manualLen) {
                handleRemoveTierItem('manual', offset);
              } else if (offset >= manualLen && offset < manualLen + ctxLen) {
                handleRemoveTierItem('context', offset - manualLen);
              } else if (offset >= manualLen + ctxLen) {
                handleRemoveTierItem('autoplay', offset - manualLen - ctxLen);
              }
            }}
            onClearQueue={() => {
              const nextState = clearAllUpcomingTiers(twoTierQueueRef.current);
              twoTierQueueRef.current = nextState;
              setTwoTierQueue(nextState);
            }}
            onRestoreDefaultQueue={() => {
              const restored = createTwoTierQueueState(INITIAL_TRACKS, 'Home', true);
              twoTierQueueRef.current = restored;
              setTwoTierQueue(restored);
              setQueueSource('Home');
              setQueueEnded(false);
            }}
            isRadioMode={isRadioMode}
            isStartingRadio={isStartingRadio}
            onStartSongRadio={() => handleStartSongRadio()}
          />
        </div>
      </main>

      {/* Desktop Persistent Spotify Bottom Player Bar */}
      <DesktopSpotifyPlayerBar
        track={currentTrack}
        queueSource={queueSource}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        isMuted={isMuted}
        playbackSpeed={playbackSpeed}
        shuffle={shuffle}
        repeatMode={repeatMode}
        isLiked={currentTrack ? likedTrackIds.includes(currentTrack.id) : false}
        isOfflineDownloaded={
          currentTrack ? offlineTrackIdSet.has(currentTrack.id) : false
        }
        isDownloadingOffline={
          currentTrack ? downloadingTrackIdSet.has(currentTrack.id) : false
        }
        onToggleOfflineDownload={handleToggleOfflineDownload}
        onSelectArtist={handleOpenArtistProfile}
        isRadioMode={isRadioMode}
        isStartingRadio={isStartingRadio}
        onTogglePlayPause={handleTogglePlayPause}
        onPrevious={handlePreviousTrack}
        onNext={() => handleNextTrack(true)}
        onSeek={handleSeek}
        onVolumeChange={(v) => {
          setIsMuted(false);
          setVolume(v);
        }}
        onToggleMute={() => setIsMuted((m) => !m)}
        onCyclePlaybackSpeed={handleCyclePlaybackSpeed}
        onToggleShuffle={handleToggleShuffle}
        onCycleRepeatMode={handleCycleRepeatMode}
        onToggleLike={handleToggleLike}
        onStartSongRadio={() => handleStartSongRadio()}
        onOpenFullScreen={() => setIsFullScreenPlayerOpen(true)}
      />

      {/* Mobile Floating Mini-Player + Spotify 3-Tab Bottom Navigation */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pointer-events-none bg-gradient-to-t from-[#121212] via-[#121212]/95 to-transparent pt-3">
        <div className="px-2 mb-1.5 pointer-events-auto">
          <FloatingMiniPlayer
            track={currentTrack}
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            isLiked={currentTrack ? likedTrackIds.includes(currentTrack.id) : false}
            isOfflineDownloaded={
              currentTrack ? offlineTrackIdSet.has(currentTrack.id) : false
            }
            isDownloadingOffline={
              currentTrack ? downloadingTrackIdSet.has(currentTrack.id) : false
            }
            onToggleOfflineDownload={handleToggleOfflineDownload}
            onSelectArtist={handleOpenArtistProfile}
            isRadioMode={isRadioMode}
            isStartingRadio={isStartingRadio}
            onStartSongRadio={() => handleStartSongRadio()}
            onOpenFullScreen={() => setIsFullScreenPlayerOpen(true)}
            onTogglePlayPause={handleTogglePlayPause}
            onNext={() => handleNextTrack(true)}
            onToggleLike={handleToggleLike}
          />
        </div>

        <nav
          aria-label="Mobile Bottom Navigation"
          className="pointer-events-auto h-14 px-4 flex items-center justify-around bg-[#121212]/95"
        >
          {(
            [
              { id: 'discover', label: 'Home', icon: Home },
              { id: 'search', label: 'Search', icon: Search },
              { id: 'library', label: 'Your Library', icon: Library },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeScreen === tab.id && !selectedArtistName;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => navigateToScreen(tab.id)}
                className={`min-h-[44px] min-w-[64px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-white' : 'text-[#B3B3B3] hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
