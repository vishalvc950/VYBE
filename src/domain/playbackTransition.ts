import { RepeatMode, Track } from './musicLogic';
import { TwoTierQueueState } from './twoTierQueue';

export interface CrossfadeWindowState {
  shouldTriggerCrossfade: boolean;
  effectiveCrossfadeSec: number;
  remainingSeconds: number;
  progress: number; // 0..1
  outgoingGain: number; // 0..1 (equal-power cosine fade out)
  incomingGain: number; // 0..1 (equal-power sine fade in)
}

/**
 * Computes equal-power crossfade gains and trigger timing for smooth dual-deck
 * track transitions. Automatically clamps crossfade duration on short tracks
 * and disables crossfade on Repeat One or when no next track exists.
 */
export function computeCrossfadeWindow(
  currentTimeSec: number,
  durationSec: number,
  crossfadeSeconds: number,
  repeatMode: RepeatMode,
  hasNextTrack: boolean
): CrossfadeWindowState {
  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  const safeTime = Number.isFinite(currentTimeSec) && currentTimeSec >= 0 ? currentTimeSec : 0;
  const remainingSeconds = Math.max(0, safeDuration - safeTime);

  if (
    !hasNextTrack ||
    repeatMode === 'one' ||
    crossfadeSeconds <= 0 ||
    safeDuration < 12
  ) {
    return {
      shouldTriggerCrossfade: false,
      effectiveCrossfadeSec: 0,
      remainingSeconds,
      progress: 0,
      outgoingGain: 1,
      incomingGain: 0,
    };
  }

  // Never allow crossfade window to exceed 35% of the track duration
  const effectiveCrossfadeSec = Math.min(crossfadeSeconds, safeDuration * 0.35);

  if (remainingSeconds > effectiveCrossfadeSec || safeTime < 1) {
    return {
      shouldTriggerCrossfade: false,
      effectiveCrossfadeSec,
      remainingSeconds,
      progress: 0,
      outgoingGain: 1,
      incomingGain: 0,
    };
  }

  const rawProgress =
    effectiveCrossfadeSec > 0
      ? (effectiveCrossfadeSec - remainingSeconds) / effectiveCrossfadeSec
      : 1;
  const progress = Math.max(0, Math.min(1, rawProgress));

  // Equal-power curve avoids perceived volume dip at the midpoint (progress = 0.5)
  const outgoingGain = Number(Math.cos(progress * (Math.PI / 2)).toFixed(4));
  const incomingGain = Number(Math.sin(progress * (Math.PI / 2)).toFixed(4));

  return {
    shouldTriggerCrossfade: true,
    effectiveCrossfadeSec,
    remainingSeconds,
    progress,
    outgoingGain,
    incomingGain,
  };
}

/**
 * Predicts the exact next track that will play according to Two-Tier Queue priority
 * (manualQueue -> contextQueue -> autoplayQueue) so the standby audio deck can
 * preload it ahead of time for gapless playback and smooth crossfade transitions.
 */
export function getNextUpcomingTrack(
  state: TwoTierQueueState,
  options: {
    repeatMode: RepeatMode;
    shuffle: boolean;
    autoplayEnabled: boolean;
    isRadioMode?: boolean;
  }
): Track | null {
  if (options.repeatMode === 'one') {
    return state.currentTrack;
  }

  if (state.manualQueue.length > 0) {
    return state.manualQueue[0] || null;
  }

  if (state.contextQueue.length > 0) {
    return state.contextQueue[0] || null;
  }

  if ((options.autoplayEnabled || options.isRadioMode) && state.autoplayQueue.length > 0) {
    return state.autoplayQueue[0] || null;
  }

  if (options.repeatMode === 'all') {
    if (state.history.length > 0) {
      return state.history[0] || null;
    }
    return state.currentTrack;
  }

  return null;
}
