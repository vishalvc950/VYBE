# AuraGlass — Architecture Overview

## 1. Dual-Target Structure
- **Interactive Web Application (`/src`)**: Runs on port 3000 for immediate visual and acoustic verification.
  - `src/domain/musicLogic.ts`: Normalized `Track` and `Playlist` models, canonical ID generator (`${providerId}:${providerTrackId}`), untrusted Audius JSON mapper, immutable queue operations, synced lyrics lookup, and bounded exponential backoff.
  - `src/utils/audioEngine.ts`: Synthesizes multi-oscillator stereo 16-bit PCM `.wav` buffers so `<audio>` plays real audio with real seeking and playback speed even when external streaming hosts are unreachable.
  - `src/services/audiusProvider.ts`: Coroutine/Promise adapter for official Audius Discovery nodes with `AbortSignal` cancellation and 5.5s timeout bounds.
  - `src/components/`: Modular Liquid Glass UI components (`GlassComponents.tsx`, `NowPlayingCanvas.tsx`, `QueuePanel.tsx`, `LibraryAndPlaylistsView.tsx`, `SettingsAndAndroidView.tsx`).
- **Native Android Application (`/android`)**:
  - `android/app/src/main/java/com/auraglass/music/playback/service/AuraGlassPlaybackService.kt`: AndroidX Media3 `MediaSessionService` owning the single `ExoPlayer` instance, handling audio focus and headphone disconnect (`setHandleAudioBecomingNoisy(true)`).
  - `android/app/src/main/java/com/auraglass/music/core/designsystem/LiquidGlassComponents.kt`: Jetpack Compose Liquid Glass surfaces and tokens.
  - `android/app/src/main/java/com/auraglass/music/data/`: Room entities/DAOs (`AuraGlassDatabase.kt`), `AudiusMusicProvider.kt`, and `LocalMediaStoreScanner.kt`.
