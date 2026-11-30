# WeVysya Mobile — Developer Setup

Welcome. This is the handoff guide for anyone picking up this codebase.
Read it top to bottom once; after that, the daily commands live in the
**Daily loop** section.

---

## 1. One-time setup (your Mac)

### Prerequisites

Install these once:

- **Node 20+** and **npm**
  (`brew install node@20` or download from nodejs.org)
- **Git**
  (`brew install git`)
- **Java 17** — needed by Android Gradle
  `brew install --cask zulu@17`
- **Android Studio** — gives you the Android SDK, platform tools, and an
  emulator. After installing, open it once so it finishes downloading SDKs.
  Then ensure your shell knows where they are:

  ```bash
  echo 'export ANDROID_HOME="$HOME/Library/Android/sdk"' >> ~/.zshrc
  echo 'export PATH="$ANDROID_HOME/platform-tools:$PATH"' >> ~/.zshrc
  source ~/.zshrc
  ```
- **Xcode** — only if you want to build the iOS app (optional for
  Android-only development).

Sanity check — all three should print something:

```bash
node -v
java -version
adb --version
```

### Clone the repo

```bash
cd ~
git clone https://github.com/wevysyatechnology-ux/ai_mobile_app.git
cd ai_mobile_app
git checkout release/2.6.0-merged
npm install
```

### Create your `.env`

Create a file called `.env` at the repo root with these four lines.
Anil will share the actual values privately (never paste them in chat
or into a commit). `.env` is gitignored.

```
EXPO_PUBLIC_SUPABASE_URL=https://vlwppdpodavowfnyhtkh.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=…
EXPO_PUBLIC_VAPI_PUBLIC_KEY=…
EXPO_PUBLIC_VAPI_ASSISTANT_ID=…
```

### Connect your Android phone (recommended — fast + real voice/camera)

1. On the phone: Settings → About → tap *Build number* 7 times.
2. Then Settings → Developer options → **USB debugging ON**.
3. Plug the phone into your Mac. Tap *Allow* on the "trust this
   computer" prompt.
4. Back on the Mac: `adb devices` should list one device id.

(No phone? Fine — Android Studio can start a virtual emulator from its
Device Manager. Mic input won't work in the emulator, though.)

---

## 2. Daily loop — JS/TS changes (fast, hot-reload)

Two terminals, every day:

**Terminal 1** — Metro bundler (watches your files, serves JS to the device):

```bash
cd ~/ai_mobile_app && npm run dev
```

Leave this running.

**Terminal 2** — First time only (builds a debug APK + installs on your
phone/emulator and launches it):

```bash
cd ~/ai_mobile_app && npx expo run:android --device
```

First run: 5–10 minutes. After that you don't need to run this again
unless a native module changes (package.json dep, native config, etc.).

**From then on** — every time you save a `.ts`/`.tsx` file, the app on
the phone reloads in ~3 seconds. If it doesn't, shake the phone and tap
*Reload*, or press `r` in the Metro terminal.

---

## 3. Build a sideloadable APK (for QA, Anil, anyone)

When you want a shareable APK that anyone can install without a Mac
attached:

```bash
cd ~/ai_mobile_app/android
./gradlew clean assembleRelease
```

5–10 min. APK lands at:

```
android/app/build/outputs/apk/release/app-release.apk
```

Install on a connected phone: `adb install -r app/build/outputs/apk/release/app-release.apk`
Or AirDrop/email it; the phone will offer to install.

> This APK is signed with the debug keystore, which is fine for
> internal testing but **never for the Play Store** — use EAS production
> builds for that (see below).

---

## 4. Publishing to Play Store / App Store

We use Expo Application Services (EAS). First-time:

```bash
npx eas login       # use the wevysya Expo account (Anil has the creds)
```

Then:

```bash
npx eas build -p android --profile production
npx eas build -p ios --profile production
```

EAS runs the build on its servers (~15 min) and gives you a download
link + a dashboard page. Submit from there, or:

```bash
npx eas submit -p android --latest
npx eas submit -p ios --latest
```

---

## 5. Branch rules (important)

- **`release/2.6.0-merged`** — the active development branch. All new
  work lands here.
- **`main`** / **`master`** — older history. **Do not push here** without
  asking Anil first.
- For any new feature or fix, branch off `release/2.6.0-merged`:

  ```bash
  git checkout release/2.6.0-merged
  git pull
  git checkout -b feature/short-description
  # … make changes …
  git push -u origin feature/short-description
  ```

  Then open a PR against `release/2.6.0-merged`.
- Never force-push to a shared branch.

---

## 6. Where things live

```
app/                            ← Expo Router screens
├── (tabs)/                     ← Bottom-tab screens
│   ├── index.tsx               ← AI / home tab
│   ├── discover.tsx            ← Discover (members + quick channels)
│   ├── activity.tsx            ← Activity dashboard
│   └── profile.tsx             ← Profile + settings
├── savi-voice.tsx              ← Full-screen Savi voice mode (with sphere)
├── auth/                       ← Login, verify, forgot-password
├── chat-detail.tsx             ← 1-to-1 chat screen
├── channels.tsx                ← All channels list
├── channel-detail.tsx          ← Posts in a channel
├── links-form.tsx              ← Create a Link (opportunity)
├── deals-form.tsx              ← Create a Deal
├── i2we-form.tsx               ← Log an i2We meeting
├── member-profile.tsx          ← View another member
└── _layout.tsx                 ← Stack navigator config

components/
├── ai/                         ← Savi: SaviOrb, SaviSphere3D, GlobalVoiceControl, etc.
├── channels/                   ← PostCard, ReactionBar, CommentsSheet
├── profile/                    ← AIProfileActions, MembershipCard, ProfileHeader
├── shared/                     ← FloatingLogo, GradientText, DevelopedByFooter
└── activity/                   ← Activity feed items

services/                       ← API clients (one per domain)
├── authService.ts              ← Sign in / up / out, profile bootstrap
├── linksService.ts             ← core_links CRUD
├── dealsService.ts             ← core_deals CRUD
├── i2weService.ts              ← core_i2we CRUD
├── channelsService.ts          ← Channels + posts
├── saviService.ts              ← Savi text chat (savi-chat edge fn)
├── saviVoiceLoop.ts            ← Mic → Whisper → Savi → TTS loop
└── … (one per feature)

lib/
├── supabase.ts                 ← Supabase client (used everywhere)
└── apiConfig.ts                ← Base URLs

constants/theme.ts              ← Brand colours, fonts, spacing, radii
contexts/                       ← AuthContext, AIContext, AIConsentContext
hooks/                          ← useFrameworkReady, custom hooks
utils/                          ← formatLabel, appVersion, seed helpers
assets/                         ← fonts, icons, images, logos

android/                        ← Native Android project (edit sparingly)
ios/                            ← Native iOS project (edit sparingly)

supabase/
├── functions/                  ← Deno edge functions
│   ├── savi-chat/              ← OpenAI gpt-4o-mini + tool-calling
│   ├── savi-stt/               ← Whisper STT
│   ├── savi-tts/               ← Rumik / OpenAI TTS
│   ├── send-notification/      ← Push via Expo
│   ├── search-members/         ← Fuzzy member search
│   └── … (see directory)
└── migrations/ (where used)
```

---

## 7. Backend (Supabase)

- **Project ID:** `vlwppdpodavowfnyhtkh`
- **Project URL:** https://vlwppdpodavowfnyhtkh.supabase.co
- **Dashboard:** https://supabase.com/dashboard/project/vlwppdpodavowfnyhtkh
- Ask Anil for an invite to the Supabase organization so you can read
  logs, add edge-function secrets, and inspect tables.

### Edge functions currently deployed

| Function      | Purpose                                                    |
| ------------- | ---------------------------------------------------------- |
| `savi-chat`   | Savi's brain. OpenAI gpt-4o-mini + tool calling.           |
| `savi-stt`    | Whisper transcription (audio base64 → text).               |
| `savi-tts`    | Text → speech. Tries Rumik first, falls back to OpenAI.    |
| `search-members`  | Fuzzy member search used by the app and by Savi.       |
| `send-notification` | Push notifications via Expo.                         |
| `vapi-tools`, `query-events`, `get-turn-credentials`, `embeddings` | Supporting agents + real-time plumbing. |

### Secrets set on Supabase

- `OPENAI_API_KEY`
- `rumik-api` (Rumik Silk API key)
- (Optional) `RUMIK_TTS_ENDPOINT` — set this to Rumik's TTS URL and
  `savi-tts` starts using Rumik instead of OpenAI nova.

### Core tables

- `users_profile` — member directory
- `core_links`, `core_deals`, `core_i2we` — the three business objects
- `channels`, `channel_posts`, `channel_post_reactions`, `channel_post_comments`
- `core_connections`, `chat_messages`, `call_sessions`, `call_history`
- `savi_conversations`, `savi_messages` — Savi chat history (per-user RLS)

---

## 8. Common gotchas

- **Login shows "Network request failed"** → `.env` isn't present or
  Metro didn't pick it up. Create/fix `.env`, kill Metro (`Ctrl+C`),
  restart with `npm run dev`.
- **Login shows "Invalid API key"** → the Supabase anon key in `.env`
  is corrupted. Copy it carefully (no line breaks).
- **Sphere / 3D not rendering** → the WebView/Three.js stack needs
  `expo-gl` + `three` + `expo-three` bundled into the dev client.
  Re-run `npx expo run:android --device` once after any dep change.
- **Ninja / Gradle `build.ninja` error** → `./gradlew --stop`, delete
  `android/app/.cxx` and `android/app/build`, rerun.
- **Metro "unexpected end of stream"** → Metro died or is on a wrong
  port. Kill both terminals, restart `npm run dev` + `expo run:android`.

---

## 9. Who to ask

- **Anil (founder)** — product, design, priority calls, access
  (Supabase, Expo, GitHub).
- **Claude Code sessions on claude.ai/code** — Anil keeps ongoing
  sessions where most of this codebase has been built. Ask him to open
  one if you want the AI to make changes alongside you.

---

Happy shipping. Keep it warm, keep it Vysya. 💚
