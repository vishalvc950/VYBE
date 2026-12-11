# Building & Running AuraGlass

## 1. Interactive Web Preview (Linux / macOS / Windows)
```bash
npm install
npm run test:unit   # or: npx --yes tsx --test src/domain/musicLogic.test.ts
npm run build
npm run dev
```

## 2. Native Android APK Build (`/android`)
### Prerequisites
- JDK 17+
- Android SDK Platform 35 (`android-35`) & Build Tools
- `ANDROID_HOME` configured in environment or `android/local.properties`

### Gradle Commands
```bash
cd android
./gradlew testDebugUnitTest
./gradlew lintDebug
./gradlew assembleDebug
```
The compiled debug APK is generated at:
`android/app/build/outputs/apk/debug/app-debug.apk`
