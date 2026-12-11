import {
  RepeatMode,
  Track,
  areSameSongTitle,
  getCanonicalSongTitleKey,
} from './musicLogic';
import {
  DynamicUserTasteProfile,
  scoreCandidateTrackHybrid,
} from './recommendationEngine';
import { SessionVibeFeedback, scoreVibeSimilarity } from './vibeEngine';

export type QueueTier = 'manual' | 'context' | 'autoplay';

export interface TwoTierQueueState {
  /** Tracks previously played in this session (most recent at the end) */
  history: Track[];
  /** Currently active track */
  currentTrack: Track | null;
  /** Tier 1: User-added tracks ("Play Next" / "Add to Queue") — always take priority */
  manualQueue: Track[];
  /** Tier 2a: Remaining tracks from an explicit playlist, album, or artist catalog */
  contextQueue: Track[];
  /** Tier 2b: Dynamically fetched related tracks for continuous Spotify-style Autoplay */
  autoplayQueue: Track[];
  /** Human-readable label for the active context/source */
  contextSourceLabel: string;
}

export interface AdvanceQueueResult {
  state: TwoTierQueueState;
  advanced: boolean;
  consumedTier: QueueTier | 'repeat_one' | 'repeat_all' | null;
  needsReplenishment: boolean;
}

export const AUTOPLAY_REPLENISH_THRESHOLD = 3;
export const AUTOPLAY_BATCH_SIZE = 12;

function hasSameTrack(list: readonly Track[], target: Track): boolean {
  return list.some((t) => t.id === target.id || areSameSongTitle(t, target));
}

export function createTwoTierQueueState(
  tracks: readonly Track[],
  contextSourceLabel = 'Discover',
  treatUpcomingAsAutoplay = false
): TwoTierQueueState {
  const valid = tracks.filter((t): t is Track => Boolean(t && t.id));
  if (valid.length === 0) {
    return {
      history: [],
      currentTrack: null,
      manualQueue: [],
      contextQueue: [],
      autoplayQueue: [],
      contextSourceLabel,
    };
  }
  const [first, ...rest] = valid;
  return {
    history: [],
    currentTrack: first,
    manualQueue: [],
    contextQueue: treatUpcomingAsAutoplay ? [] : rest,
    autoplayQueue: treatUpcomingAsAutoplay ? rest : [],
    contextSourceLabel,
  };
}

/**
 * Returns total unplayed upcoming tracks across manual, context, and autoplay tiers.
 */
export function getRemainingUnplayedCount(state: TwoTierQueueState): number {
  return state.manualQueue.length + state.contextQueue.length + state.autoplayQueue.length;
}

/**
 * Determines whether the autoplay queue should fetch a new batch of related songs.
 * Triggers whenever autoplay is enabled and a single track is playing or remaining
 * unplayed tracks drop below `threshold` (default 3).
 */
export function shouldReplenishAutoplay(
  state: TwoTierQueueState,
  autoplayEnabled: boolean,
  threshold: number = AUTOPLAY_REPLENISH_THRESHOLD
): boolean {
  if (!autoplayEnabled || !state.currentTrack) return false;
  return getRemainingUnplayedCount(state) < threshold;
}

/**
 * Tier 1 — "Play Next":
 * Inserts `track` at the very front of `manualQueue` so it plays immediately after `currentTrack`
 * WITHOUT wiping out `contextQueue` or `autoplayQueue`.
 */
export function playNextInManualQueue(
  state: TwoTierQueueState,
  track: Track
): TwoTierQueueState {
  if (!state.currentTrack) {
    return {
      ...state,
      currentTrack: track,
    };
  }
  if (state.currentTrack.id === track.id) {
    return state;
  }
  const filteredManual = state.manualQueue.filter(
    (t) => t.id !== track.id && !areSameSongTitle(t, track)
  );
  return {
    ...state,
    manualQueue: [track, ...filteredManual],
  };
}

/**
 * Tier 1 — "Add to Queue":
 * Appends `track` to the end of `manualQueue` so user-queued tracks always play in FIFO order
 * BEFORE `contextQueue` and `autoplayQueue`, without wiping either Tier 2 list.
 */
export function addTrackToManualQueue(
  state: TwoTierQueueState,
  track: Track
): { state: TwoTierQueueState; alreadyInManualQueue: boolean } {
  if (!state.currentTrack) {
    return {
      state: { ...state, currentTrack: track },
      alreadyInManualQueue: false,
    };
  }
  if (hasSameTrack(state.manualQueue, track)) {
    return { state, alreadyInManualQueue: true };
  }
  return {
    state: {
      ...state,
      manualQueue: [...state.manualQueue, track],
    },
    alreadyInManualQueue: false,
  };
}

/**
 * Appends a batch of 10–15 related tracks strictly to `autoplayQueue`, deduplicating against
 * session history, currentTrack, manualQueue, contextQueue, and existing autoplayQueue.
 */
export function appendAutoplayRecommendations(
  state: TwoTierQueueState,
  candidates: readonly Track[],
  playedSessionKeys?: ReadonlySet<string>,
  batchSize: number = AUTOPLAY_BATCH_SIZE
): { state: TwoTierQueueState; addedTracks: Track[] } {
  const seenIds = new Set<string>();
  const seenTitleKeys = new Set<string>();

  const registerTrack = (t: Track | null | undefined) => {
    if (!t) return;
    seenIds.add(t.id);
    const key = getCanonicalSongTitleKey(t);
    if (key) seenTitleKeys.add(key);
  };

  registerTrack(state.currentTrack);
  state.history.forEach(registerTrack);
  state.manualQueue.forEach(registerTrack);
  state.contextQueue.forEach(registerTrack);
  state.autoplayQueue.forEach(registerTrack);

  if (playedSessionKeys) {
    for (const k of playedSessionKeys) {
      if (k) {
        seenIds.add(k);
        seenTitleKeys.add(k);
      }
    }
  }

  const addedTracks: Track[] = [];
  for (const cand of candidates) {
    if (addedTracks.length >= batchSize) break;
    if (!cand || !cand.id) continue;
    const titleKey = getCanonicalSongTitleKey(cand);
    if (seenIds.has(cand.id)) continue;
    if (titleKey && seenTitleKeys.has(titleKey)) continue;
    if (
      (state.currentTrack && areSameSongTitle(state.currentTrack, cand)) ||
      addedTracks.some((a) => areSameSongTitle(a, cand))
    ) {
      continue;
    }

    seenIds.add(cand.id);
    if (titleKey) seenTitleKeys.add(titleKey);
    addedTracks.push(cand);
  }

  if (addedTracks.length === 0) {
    return { state, addedTracks: [] };
  }

  const leadingWindow = [
    state.currentTrack,
    ...state.autoplayQueue.slice(-3),
  ];
  const spacedAdded = enforceArtistCooldownOrder(addedTracks, leadingWindow, 3);

  return {
    state: {
      ...state,
      autoplayQueue: [...state.autoplayQueue, ...spacedAdded],
    },
    addedTracks: spacedAdded,
  };
}

/**
 * Advances playback cleanly using Two-Tier priority:
 *   1. `manualQueue[0]` (always highest priority)
 *   2. `contextQueue[0]` (or shuffled pick from `contextQueue`)
 *   3. `autoplayQueue[0]` (only if `autoplayEnabled` or `isRadioMode` or items exist and autoplay is on)
 *   4. `repeatMode === 'all'` wraps history back into context when no upcoming tracks exist.
 */
export function advanceTwoTierQueue(
  state: TwoTierQueueState,
  options: {
    manualAdvance: boolean;
    repeatMode: RepeatMode;
    shuffle: boolean;
    autoplayEnabled: boolean;
    isRadioMode?: boolean;
    randomFn?: () => number;
  }
): AdvanceQueueResult {
  const {
    manualAdvance,
    repeatMode,
    shuffle,
    autoplayEnabled,
    isRadioMode = false,
    randomFn = Math.random,
  } = options;

  // Repeat One on natural track completion replays current track without mutating tiers
  if (!manualAdvance && repeatMode === 'one' && state.currentTrack) {
    return {
      state,
      advanced: true,
      consumedTier: 'repeat_one',
      needsReplenishment: shouldReplenishAutoplay(state, autoplayEnabled),
    };
  }

  const nextHistory = state.currentTrack
    ? [...state.history, state.currentTrack].slice(-50)
    : [...state.history];

  // Tier 1: Manual Queue ALWAYS takes priority (even in shuffle mode)
  if (state.manualQueue.length > 0) {
    const [nextTrack, ...restManual] = state.manualQueue;
    const nextState: TwoTierQueueState = {
      ...state,
      history: nextHistory,
      currentTrack: nextTrack,
      manualQueue: restManual,
    };
    return {
      state: nextState,
      advanced: true,
      consumedTier: 'manual',
      needsReplenishment: shouldReplenishAutoplay(nextState, autoplayEnabled),
    };
  }

  // Tier 2a: Context Queue (Playlist / Album / Artist catalog)
  if (state.contextQueue.length > 0) {
    const pickIdx =
      shuffle && state.contextQueue.length > 1
        ? Math.floor(randomFn() * state.contextQueue.length)
        : 0;
    const nextTrack = state.contextQueue[pickIdx];
    const restContext = state.contextQueue.filter((_, i) => i !== pickIdx);
    const nextState: TwoTierQueueState = {
      ...state,
      history: nextHistory,
      currentTrack: nextTrack,
      contextQueue: restContext,
    };
    return {
      state: nextState,
      advanced: true,
      consumedTier: 'context',
      needsReplenishment: shouldReplenishAutoplay(nextState, autoplayEnabled),
    };
  }

  // Tier 2b: Autoplay Queue (only consume if autoplay is enabled or Song Radio is explicitly active)
  if ((autoplayEnabled || isRadioMode) && state.autoplayQueue.length > 0) {
    const [nextTrack, ...restAutoplay] = state.autoplayQueue;
    const nextState: TwoTierQueueState = {
      ...state,
      history: nextHistory,
      currentTrack: nextTrack,
      autoplayQueue: restAutoplay,
    };
    return {
      state: nextState,
      advanced: true,
      consumedTier: 'autoplay',
      needsReplenishment: shouldReplenishAutoplay(nextState, autoplayEnabled),
    };
  }

  // Repeat All wraps session history back to the start
  if (repeatMode === 'all' && nextHistory.length > 0) {
    const [firstTrack, ...restHistory] = nextHistory;
    const nextState: TwoTierQueueState = {
      ...state,
      history: [],
      currentTrack: firstTrack,
      contextQueue: restHistory,
    };
    return {
      state: nextState,
      advanced: true,
      consumedTier: 'repeat_all',
      needsReplenishment: shouldReplenishAutoplay(nextState, autoplayEnabled),
    };
  }

  return {
    state,
    advanced: false,
    consumedTier: null,
    needsReplenishment: shouldReplenishAutoplay(state, autoplayEnabled),
  };
}

/**
 * Navigates back to the previous track from `history` while preserving upcoming queues.
 */
export function stepBackTwoTierQueue(state: TwoTierQueueState): {
  state: TwoTierQueueState;
  steppedBack: boolean;
} {
  if (state.history.length === 0) {
    return { state, steppedBack: false };
  }
  const nextHistory = state.history.slice(0, -1);
  const previousTrack = state.history[state.history.length - 1];
  // Put the displaced current track at the front of contextQueue (or autoplayQueue if context is empty)
  const hasContext = state.contextQueue.length > 0;
  return {
    state: {
      ...state,
      history: nextHistory,
      currentTrack: previousTrack,
      contextQueue:
        hasContext && state.currentTrack
          ? [state.currentTrack, ...state.contextQueue]
          : state.contextQueue,
      autoplayQueue:
        !hasContext && state.currentTrack
          ? [state.currentTrack, ...state.autoplayQueue]
          : state.autoplayQueue,
    },
    steppedBack: true,
  };
}

/**
 * Jumps directly to an item in `manual`, `context`, or `autoplay` tier:
 * - Jumping in `manual`: consumes items up to `index` in `manualQueue` (Spotify behavior).
 * - Jumping in `context` or `autoplay`: plays that track immediately and removes items
 *   preceding it in that tier, while PRESERVING `manualQueue` intact!
 */
export function selectTrackFromTier(
  state: TwoTierQueueState,
  tier: QueueTier,
  index: number
): TwoTierQueueState {
  const list =
    tier === 'manual'
      ? state.manualQueue
      : tier === 'context'
      ? state.contextQueue
      : state.autoplayQueue;

  if (index < 0 || index >= list.length) return state;

  const chosen = list[index];
  const remainingInTier = list.slice(index + 1);
  const nextHistory = state.currentTrack
    ? [...state.history, state.currentTrack].slice(-50)
    : [...state.history];

  return {
    ...state,
    history: nextHistory,
    currentTrack: chosen,
    manualQueue: tier === 'manual' ? remainingInTier : state.manualQueue,
    contextQueue: tier === 'context' ? remainingInTier : state.contextQueue,
    autoplayQueue: tier === 'autoplay' ? remainingInTier : state.autoplayQueue,
  };
}

/**
 * Drag-to-reorder within a tier OR across tiers (`manual` <-> `context` <-> `autoplay`).
 */
export function moveTrackInTwoTierQueue(
  state: TwoTierQueueState,
  fromTier: QueueTier,
  fromIndex: number,
  toTier: QueueTier,
  toIndex: number
): TwoTierQueueState {
  const getList = (tier: QueueTier): Track[] =>
    tier === 'manual'
      ? [...state.manualQueue]
      : tier === 'context'
      ? [...state.contextQueue]
      : [...state.autoplayQueue];

  const sourceList = getList(fromTier);
  if (fromIndex < 0 || fromIndex >= sourceList.length) return state;

  if (fromTier === toTier) {
    const safeTo = Math.max(0, Math.min(sourceList.length - 1, toIndex));
    if (safeTo === fromIndex) return state;
    const [moved] = sourceList.splice(fromIndex, 1);
    sourceList.splice(safeTo, 0, moved);
    return {
      ...state,
      manualQueue: fromTier === 'manual' ? sourceList : state.manualQueue,
      contextQueue: fromTier === 'context' ? sourceList : state.contextQueue,
      autoplayQueue: fromTier === 'autoplay' ? sourceList : state.autoplayQueue,
    };
  }

  const destList = getList(toTier);
  const [moved] = sourceList.splice(fromIndex, 1);
  const safeTo = Math.max(0, Math.min(destList.length, toIndex));
  destList.splice(safeTo, 0, moved);

  const updated = { ...state };
  if (fromTier === 'manual') updated.manualQueue = sourceList;
  else if (fromTier === 'context') updated.contextQueue = sourceList;
  else updated.autoplayQueue = sourceList;

  if (toTier === 'manual') updated.manualQueue = destList;
  else if (toTier === 'context') updated.contextQueue = destList;
  else updated.autoplayQueue = destList;

  return updated;
}

/**
 * Swipe-to-remove or click-to-remove an item from a specific tier.
 */
export function removeTrackFromTier(
  state: TwoTierQueueState,
  tier: QueueTier,
  index: number
): TwoTierQueueState {
  if (tier === 'manual') {
    if (index < 0 || index >= state.manualQueue.length) return state;
    return {
      ...state,
      manualQueue: state.manualQueue.filter((_, i) => i !== index),
    };
  }
  if (tier === 'context') {
    if (index < 0 || index >= state.contextQueue.length) return state;
    return {
      ...state,
      contextQueue: state.contextQueue.filter((_, i) => i !== index),
    };
  }
  if (index < 0 || index >= state.autoplayQueue.length) return state;
  return {
    ...state,
    autoplayQueue: state.autoplayQueue.filter((_, i) => i !== index),
  };
}

/**
 * Clears ONLY the user's manual "Next in Queue" tier without touching Autoplay or Context.
 */
export function clearManualQueueOnly(state: TwoTierQueueState): TwoTierQueueState {
  return {
    ...state,
    manualQueue: [],
  };
}

/**
 * Clears all upcoming tiers (manual, context, autoplay) while preserving the currently playing track.
 */
export function clearAllUpcomingTiers(state: TwoTierQueueState): TwoTierQueueState {
  return {
    ...state,
    manualQueue: [],
    contextQueue: [],
    autoplayQueue: [],
  };
}

function getNormalizedPrimaryArtistKey(track: Track | null | undefined): string {
  if (!track) return '';
  const raw = track.primaryArtist || track.artist?.split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0] || track.artist || '';
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Enforces a strict primary-artist cooldown gap (default 3 songs, gracefully relaxing to 2 -> 1
 * only when the candidate pool has too few distinct artists) while preserving ranking order
 * as closely as possible. Never places the same primary artist consecutively when any other
 * artist exists in the pool.
 */
export function enforceArtistCooldownOrder(
  tracks: readonly Track[],
  leadingTracks: readonly (Track | null | undefined)[] = [],
  targetGap = 3
): Track[] {
  if (tracks.length <= 1) return [...tracks];

  const recentArtists: string[] = [];
  for (const t of leadingTracks) {
    const key = getNormalizedPrimaryArtistKey(t);
    if (key) recentArtists.push(key);
  }

  const remaining = [...tracks];
  const ordered: Track[] = [];

  while (remaining.length > 0) {
    let chosenIdx = -1;

    // Try strict 3-song gap, then 2-song gap, then 1-song (non-consecutive) gap
    for (let gap = Math.max(1, targetGap); gap >= 1; gap--) {
      const blockedWindow = new Set(recentArtists.slice(-gap));
      const idx = remaining.findIndex((cand) => {
        const key = getNormalizedPrimaryArtistKey(cand);
        return !key || !blockedWindow.has(key);
      });
      if (idx !== -1) {
        chosenIdx = idx;
        break;
      }
    }

    if (chosenIdx === -1) {
      chosenIdx = 0;
    }

    const [picked] = remaining.splice(chosenIdx, 1);
    ordered.push(picked);
    const pickedArtist = getNormalizedPrimaryArtistKey(picked);
    if (pickedArtist) {
      recentArtists.push(pickedArtist);
    }
  }

  return ordered;
}

/**
 * Dynamically re-ranks the unplayed `autoplayQueue` in place using the latest session signals
 * (e.g., immediately deprioritizing artists/genres skipped within 15–30 seconds and boosting
 * tracks similar to songs the user completed or replayed), while maintaining primary artist cooldown.
 * Never mutates `manualQueue`!
 */
export function rerankAutoplayQueueWithSessionSignals(
  state: TwoTierQueueState,
  seedTrack: Track | null,
  profile: DynamicUserTasteProfile,
  nowMs: number = Date.now(),
  sessionVibeFeedback?: SessionVibeFeedback
): TwoTierQueueState {
  if (state.autoplayQueue.length <= 1) return state;
  const effectiveSeed = seedTrack || state.currentTrack;
  if (!effectiveSeed) return state;

  const scored = state.autoplayQueue.map((track, originalIdx) => {
    const evalResult = scoreCandidateTrackHybrid(track, {
      mode: 'autoplay_next',
      profile,
      seedTrack: effectiveSeed,
      nowMs,
    });
    const vibeResult = scoreVibeSimilarity(effectiveSeed, track, sessionVibeFeedback);
    // Prioritize vibe continuity to the active track (62%) alongside session behavior signals (38%)
    const combinedScore = (vibeResult.score / 100) * 0.62 + evalResult.score0to1 * 0.38;
    return {
      track,
      score: combinedScore,
      originalIdx,
    };
  });

  scored.sort((a, b) => {
    if (Math.abs(b.score - a.score) > 0.0001) return b.score - a.score;
    return a.originalIdx - b.originalIdx;
  });

  const cooledDown = enforceArtistCooldownOrder(
    scored.map((s) => s.track),
    [state.currentTrack],
    3
  );

  return {
    ...state,
    autoplayQueue: cooledDown,
  };
}

/**
 * Strictly prunes vibe-clashing or early-skipped-vibe tracks from `autoplayQueue`
 * (never touching `manualQueue` or `contextQueue`), re-ranks remaining tracks
 * by Vibe Similarity + Session Behavior Signals, and enforces a 2–3 song primary artist cooldown gap.
 * Signals `needsReplenishment` whenever fewer than `AUTOPLAY_REPLENISH_THRESHOLD` tracks remain.
 */
export function pruneAndRerankAutoplayForVibe(
  state: TwoTierQueueState,
  seedTrack: Track | null,
  profile: DynamicUserTasteProfile,
  sessionVibeFeedback?: SessionVibeFeedback,
  nowMs: number = Date.now()
): {
  state: TwoTierQueueState;
  removedCount: number;
  needsReplenishment: boolean;
} {
  const effectiveSeed = seedTrack || state.currentTrack;
  if (!effectiveSeed || state.autoplayQueue.length === 0) {
    return {
      state,
      removedCount: 0,
      needsReplenishment: state.autoplayQueue.length < AUTOPLAY_REPLENISH_THRESHOLD,
    };
  }

  const kept: Array<{ track: Track; score: number; originalIdx: number }> = [];
  let removedCount = 0;

  state.autoplayQueue.forEach((track, originalIdx) => {
    const vibeResult = scoreVibeSimilarity(effectiveSeed, track, sessionVibeFeedback);
    if (vibeResult.hardBlocked || !vibeResult.isVibeCompatible) {
      removedCount += 1;
      return;
    }
    const evalResult = scoreCandidateTrackHybrid(track, {
      mode: 'autoplay_next',
      profile,
      seedTrack: effectiveSeed,
      nowMs,
    });
    const combinedScore = (vibeResult.score / 100) * 0.65 + evalResult.score0to1 * 0.35;
    kept.push({ track, score: combinedScore, originalIdx });
  });

  kept.sort((a, b) => {
    if (Math.abs(b.score - a.score) > 0.0001) return b.score - a.score;
    return a.originalIdx - b.originalIdx;
  });

  const spacedAutoplay = enforceArtistCooldownOrder(
    kept.map((item) => item.track),
    [state.currentTrack],
    3
  );

  const nextState: TwoTierQueueState = {
    ...state,
    autoplayQueue: spacedAutoplay,
  };

  return {
    state: nextState,
    removedCount,
    needsReplenishment: getRemainingUnplayedCount(nextState) < AUTOPLAY_REPLENISH_THRESHOLD,
  };
}

/**
 * Projects TwoTierQueueState into a flat queue array + currentIndex for compatibility
 * with components or analytics expecting a linear track list.
 */
export function flattenTwoTierQueue(state: TwoTierQueueState): {
  queue: Track[];
  currentIndex: number;
} {
  const upcoming = [
    ...state.manualQueue,
    ...state.contextQueue,
    ...state.autoplayQueue,
  ];
  if (!state.currentTrack) {
    return {
      queue: [...state.history, ...upcoming],
      currentIndex: 0,
    };
  }
  return {
    queue: [...state.history, state.currentTrack, ...upcoming],
    currentIndex: state.history.length,
  };
}
