import { RepeatMode } from './musicLogic';

export type StreamingQuality = 'Low' | 'Normal' | 'High' | 'Very high';

export const STREAMING_QUALITY_OPTIONS: StreamingQuality[] = [
  'Low',
  'Normal',
  'High',
  'Very high',
];

export interface AppSettings {
  theme: 'dark' | 'light' | 'system';
  glassIntensity: number;
  artworkAmbientGlow: boolean;
  reduceMotion: boolean;
  crossfadeSeconds: number;
  audioNormalization: boolean;
  autoplayRecommendations: boolean;
  personalizationEnabled: boolean;
  resumeOnStartup: boolean;
  defaultRepeatMode: RepeatMode;
  // Spotify UI Settings
  dataSaver: boolean;
  offlineMode: boolean;
  gaplessPlayback: boolean;
  streamingQuality: StreamingQuality;
  profileName: string;
  profileEmail: string;
  planName: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'dark',
  glassIntensity: 75,
  artworkAmbientGlow: true,
  reduceMotion: false,
  crossfadeSeconds: 2,
  audioNormalization: true,
  autoplayRecommendations: true,
  personalizationEnabled: true,
  resumeOnStartup: true,
  defaultRepeatMode: 'off',
  dataSaver: false,
  offlineMode: false,
  gaplessPlayback: true,
  streamingQuality: 'Very high',
  profileName: 'Alex Mercer',
  profileEmail: 'alex.mercer@example.com',
  planName: 'Individual • Active',
};

export function normalizeAppSettings(
  loaded: Partial<AppSettings> | null | undefined
): AppSettings {
  const merged: AppSettings = {
    ...DEFAULT_APP_SETTINGS,
    ...(loaded || {}),
  };
  if (typeof merged.personalizationEnabled !== 'boolean') {
    merged.personalizationEnabled = true;
  }
  if (!STREAMING_QUALITY_OPTIONS.includes(merged.streamingQuality)) {
    merged.streamingQuality = 'Very high';
  }
  if (!merged.profileName?.trim()) {
    merged.profileName = DEFAULT_APP_SETTINGS.profileName;
  }
  if (!merged.profileEmail?.trim()) {
    merged.profileEmail = DEFAULT_APP_SETTINGS.profileEmail;
  }
  if (!merged.planName?.trim()) {
    merged.planName = DEFAULT_APP_SETTINGS.planName;
  }
  return merged;
}

export function applySettingsUpdate(
  current: AppSettings,
  partial: Partial<AppSettings>
): AppSettings {
  const next: AppSettings = { ...current, ...partial };
  // When Data Saver is enabled, effective audio quality drops to Low and artist canvases/glow disable
  if (partial.dataSaver === true) {
    next.streamingQuality = 'Low';
    next.artworkAmbientGlow = false;
  } else if (partial.dataSaver === false && current.streamingQuality === 'Low') {
    next.streamingQuality = 'Very high';
    next.artworkAmbientGlow = true;
  }
  // Manually raising streaming quality above Low disables Data Saver
  if (partial.streamingQuality && partial.streamingQuality !== 'Low' && next.dataSaver) {
    next.dataSaver = false;
  }
  return next;
}

export function getEffectiveQualityLabel(settings: AppSettings): string {
  if (settings.dataSaver) return 'Low (Data Saver)';
  return settings.streamingQuality;
}

export function getProfileInitial(name: string): string {
  const trimmed = (name || '').trim();
  return trimmed ? trimmed[0].toUpperCase() : 'A';
}
