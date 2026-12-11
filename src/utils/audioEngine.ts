import { SynthProfile, Track } from '../domain/musicLogic';

const wavCache = new Map<string, string>();

/**
 * Generates a real playable stereo 16-bit PCM WAV Blob URL from a Track's SynthProfile.
 * This guarantees that HTMLAudioElement has a genuine audio buffer with real playback,
 * real seeking, real playbackRate control, and zero silence/mock timers even when offline.
 */
export function getOrCreateTrackWavUrl(track: Track): string {
  if (track.streamUrl && track.streamUrl.startsWith('blob:')) {
    return track.streamUrl;
  }
  const cached = wavCache.get(track.id);
  if (cached) return cached;

  const profile: SynthProfile = track.synthProfile || {
    rootFreq: 130.81,
    chordRatios: [1, 1.25, 1.5, 1.875],
    tempoBpm: 92,
    warmth: 0.75,
  };

  // Generate a 24-second seamless ambient harmonic loop WAV at 22050 Hz stereo
  // (fast to synthesize in <15ms while giving rich polyphonic ambient chords & pulse)
  const sampleRate = 22050;
  const durationSeconds = 24;
  const numChannels = 2;
  const numSamples = sampleRate * durationSeconds;
  const bytesPerSample = 2;
  const dataSize = numSamples * numChannels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  // RIFF header
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true); // 16-bit
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const root = profile.rootFreq;
  const ratios = profile.chordRatios.length >= 3 ? profile.chordRatios : [1, 1.25, 1.5, 1.875];
  const beatHz = profile.tempoBpm / 60;
  let offset = 44;

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    // Smooth fade-in and fade-out envelope for clickless looping
    const fade =
      t < 0.4 ? t / 0.4 : t > durationSeconds - 0.6 ? (durationSeconds - t) / 0.6 : 1.0;

    // Slow LFO modulation for liquid glass shimmer
    const lfoLeft = 0.55 + 0.35 * Math.sin(2 * Math.PI * 0.18 * t);
    const lfoRight = 0.55 + 0.35 * Math.cos(2 * Math.PI * 0.18 * t);
    const pulse = 0.72 + 0.28 * Math.sin(2 * Math.PI * beatHz * 0.5 * t);

    // Sub-bass + warm pad chord harmonics
    const sub = 0.32 * Math.sin(2 * Math.PI * (root * 0.5) * t);
    const v1 = 0.24 * Math.sin(2 * Math.PI * (root * ratios[0]) * t);
    const v2 = 0.18 * Math.sin(2 * Math.PI * (root * ratios[1]) * t + 0.4);
    const v3 = 0.15 * Math.sin(2 * Math.PI * (root * ratios[2]) * t + 1.1);
    const v4 = 0.11 * Math.sin(2 * Math.PI * (root * (ratios[3] || 2)) * t * (1 + 0.001 * Math.sin(t)));

    const leftVal = Math.max(-0.95, Math.min(0.95, (sub + (v1 + v2) * lfoLeft + v3 * pulse) * fade));
    const rightVal = Math.max(-0.95, Math.min(0.95, (sub + (v1 + v3) * lfoRight + v4 * pulse) * fade));

    view.setInt16(offset, leftVal * 28000, true);
    view.setInt16(offset + 2, rightVal * 28000, true);
    offset += 4;
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  wavCache.set(track.id, url);
  return url;
}
