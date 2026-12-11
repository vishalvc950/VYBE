# AuraGlass — Engineering Tasks & Verification Checklist

- [x] **Milestone 1: Project Inspection & Foundation**
  - Inspect working directory, Git state, and installed SDKs.
  - Configure Cinematic Liquid Glass typography (`Plus Jakarta Sans`, `Inter`, `JetBrains Mono`) and color tokens (`#08090D`, `#101117`, `#A78BFA`, `#D8CCFF`).
- [x] **Milestone 2: Liquid Glass UI System**
  - Implement `GlassSurface`, `GlassIconButton`, `GlassSlider`, `EqualizerGlyph`, `ArtworkImage`, `AmbientGlow`, `FloatingMiniPlayer`, and `NowPlayingCanvas`.
- [x] **Milestone 3: Authoritative Audio & Queue Engine**
  - Real HTML5 Audio + stereo PCM `.wav` generator (`src/utils/audioEngine.ts`) and AndroidX Media3 `AuraGlassPlaybackService.kt`.
  - Queue reordering, Play Next, Remove, Clear, Shuffle, and Repeat (`off`, `all`, `one`).
- [x] **Milestone 4: Local Music & MediaStore**
  - Local file import (`<input type="file" accept="audio/*" multiple>`) and Android `MediaStore` scanner (`LocalMediaStoreScanner.kt`).
- [x] **Milestone 5: Online Discovery (Audius API)**
  - Live trending and debounced search against official Audius discovery nodes with `AbortController` cancellation and graceful offline fallback.
- [x] **Milestone 6: Personal Library & Playlists**
  - Persistent Liked Songs, Recently Played history, Albums, Artists, and user-created Playlists with form validation.
- [x] **Milestone 7–9: Unit Tests, Browser Verification & Native Android Source**
  - Run `npx --yes tsx --test src/domain/musicLogic.test.ts`.
  - Verify desktop (1440x900) and mobile (390x844) layouts via headless Chromium.
