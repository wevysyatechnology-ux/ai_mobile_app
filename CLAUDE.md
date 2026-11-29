# WeVysya Mobile App — Claude's Working Notes

## Build & test flow (locally on Anil's Mac)

Default for testing on Anil's phone: **local release APK, sideload via AirDrop or USB.** Use EAS only right before publishing (monthly free tier is tight).

### Build a sideloadable APK

**First-time only**, create `.env` at the repo root so JS env vars are baked
into the bundle (gradlew does NOT read `eas.json`):

```bash
cat > .env <<'EOF'
EXPO_PUBLIC_SUPABASE_URL=https://vlwppdpodavowfnyhtkh.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZsd3BwZHBvZGF2b3dmbnlodGtoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAxMjE4NTcsImV4cCI6MjA4NTY5Nzg1N30.OaEap83s2sxAbuTnyhNVKZnZJwvifLyy9kIBm7rikrA
EXPO_PUBLIC_VAPI_PUBLIC_KEY=8cb32723-3048-4a29-a0d7-994c1c38acd1
EXPO_PUBLIC_VAPI_ASSISTANT_ID=3f1e8a79-f0a6-4d46-b3cd-19ef749dc0f8
EOF
```

(`.env` is already gitignored.)

Then build:

```bash
cd ~/ai_mobile_app
git checkout release/2.6.0-merged && git pull
npm install
cd android
chmod +x gradlew           # first clone only
./gradlew clean assembleRelease
```

APK lands at:
`android/app/build/outputs/apk/release/app-release.apk`

If the app shows "Network request failed" on login, `.env` wasn't present
when the bundle was built — add it and rerun `./gradlew clean assembleRelease`.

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
