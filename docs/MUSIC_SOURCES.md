# Music Sources, Licensing & Copyright Compliance

## 1. Normalized Track & Provider Abstraction
Every track in AuraGlass carries explicit provenance and permission flags:
- `providerId` (`audius`, `local`, `jamendo`, `studio-master`) and `providerTrackId`
- `license` and `attribution` strings displayed in the Now Playing inspector and Full-Screen canvas
- `permissions`: `allowLocalPlayback`, `allowOnlineStream`, `allowOfflineCache`, and `allowExternalOpen`

## 2. Official Audius API Integration
- **Endpoints Used**:
  - Trending: `GET https://discoveryprovider.audius.co/v1/tracks/trending?limit=10&app_name=AuraGlassPlayer`
  - Search: `GET https://discoveryprovider.audius.co/v1/tracks/search?query=<q>&limit=12&app_name=AuraGlassPlayer`
  - Stream: `GET https://discoveryprovider.audius.co/v1/tracks/<id>/stream?app_name=AuraGlassPlayer`
- **Compliance**: Streams are played in real time via the official stream endpoint and are never illicitly downloaded or redistributed (`allowOfflineCache: false`).

## 3. Local Media (`MediaStore` & Storage Access Framework)
- Local audio files owned by the user are indexed via Android `MediaStore.Audio.Media` or imported via the Storage Access Framework / File picker without copying files into proprietary hidden directories.
