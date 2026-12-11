# VYBE — Cinematic Liquid Glass Music Player

VYBE is a nocturnal, audiophile-grade music player built around the **Cinematic Liquid Glass** design system (`#08090D` Surface Abyss, `#101117` Surface Elevation, `#A78BFA` Electric Violet, `#D8CCFF` Icy Lavender, `Plus Jakarta Sans` + `Inter` + `JetBrains Mono`).

## Features
- **Cinematic Liquid Glass UI**: Translucent smoked glass surfaces (`backdrop-filter: blur(24px) saturate(160%)`), directional specular borders, 120px Gaussian album-art colour refraction, floating capsule Mini-Player with circular progress ring, and a 9-layer Full-Screen Now Playing canvas.
- **Authoritative Audio & Queue Engine**: Real playback with scrubbing/seeking, playback speed (`0.75x`, `1.0x`, `1.25x`, `1.5x`), queue reordering, Play Next, Shuffle, and Repeat (`off`, `all`, `one`).
- **Online Discovery & Local Media**: Official Audius Open Music API integration (`trending` and debounced `search` with stale-request cancellation) alongside local audio file import (`.flac`, `.mp3`, `.wav`, `.ogg`) and synthesized stereo PCM WAV fallback.
- **Personal Library & Playlists**: Persistent Liked Songs, playback history, Albums, Artists, and custom Playlists.
- **Companion Native Android Project (`/android`)**: Kotlin + Jetpack Compose + Material 3 + AndroidX Media3 `MediaSessionService` (`AuraGlassPlaybackService`).
