# WeVysya Mobile App — Claude's Working Notes

## Build & test flow (locally on Anil's Mac)

Default for testing on Anil's phone: **local release APK, sideload via AirDrop or USB.** Use EAS only right before publishing (monthly free tier is tight).

### Build a sideloadable APK

```bash
cd ~/ai_mobile_app
git checkout release/2.6.0-merged && git pull
npm install
cd android
./gradlew clean assembleRelease
```

APK lands at:
`android/app/build/outputs/apk/release/app-release.apk`

### Install on phone

- **USB:** `adb install -r android/app/build/outputs/apk/release/app-release.apk`
- **No cable:** AirDrop the APK to the phone, tap to install (allow "install from this source" when Android asks).

### Notes
- Release APK is signed with the debug keystore (see `android/app/build.gradle`), so it installs on any device without Play Store signing. **Do not ship this APK to the store** — use EAS production profile for that.
- First build takes 5–10 min (Gradle downloads + native compile). Subsequent builds are fast.
- If Gradle complains about disk space or memory, run `./gradlew --stop` and retry.
- JS env vars (Supabase URL/key, Vapi keys) are baked in from `eas.json` → `preview` profile. For local release builds, they come from `.env` at the repo root, or from the environment when `gradlew` runs.

### Metro dev loop (when iterating on JS)

```bash
npx expo run:android --device   # first time, builds + installs debug APK
npm run dev                     # Metro server for hot-reload
```

### EAS build (only for publishing)

```bash
npx eas build -p android --profile production
npx eas build -p ios --profile production
```

## Branches

- `release/2.6.0-merged` — active feature branch; all Savi work lives here.
- `main` / `master` — older; do not push to these without asking.

## Backend

Supabase project: **`vlwppdpodavowfnyhtkh`**

Edge functions deployed:
- `savi-chat` — gpt-4o-mini + tool calling (search_members, draft_link, draft_i2we)
- `savi-stt` — Whisper transcription
- `savi-tts` — Rumik (if `RUMIK_TTS_ENDPOINT` set) → OpenAI tts-1 fallback

Secrets set: `OPENAI_API_KEY`, `rumik-api`. To enable Rumik TTS, add `RUMIK_TTS_ENDPOINT`.

Tables for Savi: `savi_conversations`, `savi_messages` (per-user RLS).
