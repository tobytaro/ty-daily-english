# T.Y.’s Daily English

A personal, static Progressive Web App (PWA) for T.Y.’s daily intermediate English reading, designed for comfortable reading and listening on iPhone, iPad, and Mac.

## Features (v1)

- **Today view (`/`)**: Displays the latest daily edition (two short articles, vocabulary lists, sources, and schedule note) alongside a sticky bottom audio player.
- **Sentence-synced audio**: Highlights the current sentence and scrolls it into view as audio plays. Tapping any timed sentence seeks to it and starts playback.
- **Playback speed control**: `0.75×`, `0.9×`, `1.0×`, `1.1×`, and `1.25×` via HTML `<audio>` `playbackRate`, persisted in `localStorage` (also selectable when audio is not yet available).
- **Graceful audio states**:
  - No audio yet: text renders normally and the player shows `"Audio not yet available"` with playback controls disabled.
  - Audio without timestamps: plays normally and skips sentence highlighting rather than inventing timings.
- **Archive (`/archive`)**: Lists all published editions newest first, opening each in the same reader (`/day/YYYY-MM-DD`).
- **iPhone/iPad-safe PWA**: Uses a native `<audio playsInline>` element (no autoplay, gesture-initiated playback), Media Session API metadata/controls, safe-area inset handling, Apple home-screen meta tags, and Workbox caching.

## Run Locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`).

## Build & Preview Production Bundle

```bash
npm run build
npm run preview
```

`vite build` copies `content/` into `dist/content/` (excluding `content/README.md`) and builds the PWA service worker + manifest. `vercel.json` is included for clean SPA routing and cache headers on Vercel.

## Adding a New Day

See [`content/README.md`](./content/README.md) for the exact locked schema. In short:

1. Create `content/YYYY-MM-DD/day.json` (using `Asia/Hong_Kong` date).
2. Add optional `*.mp3` audio files beside `day.json` and reference their filenames in `article.audio` (or set `audio: null` if not ready yet).
3. Prepend the new day entry to the top of `content/index.json`.
4. Verify with `npm run build && npm run preview`, then commit and push.
