# Troubleshooting Guide

## 1. Online Provider (Audius API) Unreachable or Rate-Limited
- **Symptom**: Trending or online search displays a dismissible notice.
- **Cause**: Firewall rules, offline network state, or temporary discovery node rotation.
- **Resolution**: AuraGlass automatically rotates across `discoveryprovider.audius.co`, `discoveryprovider2.audius.co`, and `discoveryprovider3.audius.co` with a 5.5s timeout and keeps your Local Files and Studio Master catalogue playable.

## 2. Local Audio Permissions on Android 13+ (API 33+)
- **Symptom**: Local songs list is empty on first launch.
- **Resolution**: Grant `READ_MEDIA_AUDIO` (Android 13+) or `READ_EXTERNAL_STORAGE` (Android 12 and below) when prompted on the Local Files tab, or use the Storage Access Framework file picker (`Import Local Audio`).
