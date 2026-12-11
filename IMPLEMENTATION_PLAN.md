# AuraGlass — Implementation Plan

## 1. Environment & Repository Inspection Summary
- **Detected Workspace**: Linux container (`/app/applet`) initialized with a Vite + React 19 + TypeScript web application (`index.html`, `package.json`, `src/App.tsx`).
- **Toolchain Check**: Node.js/npm/tsx are pre-installed; `java`, `javac`, `gradle`, and the Android SDK (`sdkmanager`) are not installed in this cloud preview container.
- **Architectural Resolution (Brief Section 3)**:
  - Preserved and upgraded the existing web application into an interactive, full-featured **AuraGlass Cinematic Liquid Glass Music Player** running live on port 3000 with real stereo PCM WAV synthesis, HTML5 Audio / MediaSession integration, live Audius API discovery, local audio file import, queue reordering, synced lyrics, and persistent library storage.
  - Created the companion **Native Android Kotlin + Jetpack Compose + Media3** project in `/android` (`com.auraglass.music`) so the repository can be opened directly in Android Studio or built via `./gradlew assembleDebug` on any machine with JDK 17 and Android SDK 35.

## 2. Milestones & Acceptance Criteria
1. **Milestone 1 — Project Foundation & Design Tokens**: Establish Cinematic Liquid Glass tokens (`#08090D` Surface Abyss, `#101117` Surface Elevation, `#A78BFA` Electric Violet, `#D8CCFF` Icy Lavender, `Plus Jakarta Sans` + `Inter` + `JetBrains Mono`) and initial unit tests.
2. **Milestone 2 — Liquid Glass Design System**: Implement `GlassSurface`, `GlassIconButton`, `GlassSlider`, `FloatingMiniPlayer`, `ArtworkImage` (with zero-broken-image SVG fallback), `AmbientGlow`, and the 9-layer `NowPlayingCanvas`.
3. **Milestone 3 — Real Playback Engine**: Single authoritative queue & playback engine with real audio output, seeking, playback speed (`0.75x`–`1.5x`), repeat modes (`off`, `all`, `one`), shuffle, and AndroidX Media3 `MediaSessionService` (`AuraGlassPlaybackService.kt`).
4. **Milestone 4 — Local Music**: Local audio file import, MediaStore scan workflow, artist/album grouping, and offline playback independence.
5. **Milestone 5 — Online Discovery**: Official Audius Discovery API integration (`fetchAudiusTrending`, `searchAudiusTracks`) with request cancellation, timeout bounds, and untrusted JSON schema validation.
6. **Milestone 6 — Library & Reliability**: Durable favourites, playback history, custom playlists with input validation, and bounded exponential backoff.
7. **Milestone 7–9 — Polish, Verification & Documentation**: Automated unit tests (`npx --yes tsx --test src/domain/musicLogic.test.ts`), Playwright browser verification, and documentation (`ARCHITECTURE.md`, `docs/MUSIC_SOURCES.md`, `docs/BUILDING.md`, `docs/TROUBLESHOOTING.md`).
