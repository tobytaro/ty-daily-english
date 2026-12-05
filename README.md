# T.Y.’s Daily English

A personal Progressive Web App (PWA) for T.Y.’s daily intermediate English reading, designed for comfortable reading and listening on iPhone, iPad, and Mac. Content and audio are stored in a Google Drive folder and served through server-side Vercel API routes.

## Features

- **Today view (`/`)**: Displays the latest daily edition (articles, vocabulary lists, sources, and schedule note) alongside a sticky bottom audio player.
- **Google Drive–backed Vercel API routes**:
  - `GET /api/index` → loads `index.json` from the root Drive folder (`Cache-Control: public, max-age=60, stale-while-revalidate=300`).
  - `GET /api/day/[date]` → loads `YYYY-MM-DD/day.json` from Drive (`Cache-Control: public, max-age=60, stale-while-revalidate=300`).
  - `GET` / `HEAD /api/audio/[date]/[filename]` → streams audio from `YYYY-MM-DD/<filename>` in Drive with `Accept-Ranges: bytes` and HTTP `206 Partial Content` Range support.
  - All folder and file lookups resolve dynamically by name under `DRIVE_FOLDER_ID`; the browser never contacts Google Drive directly.
- **Sentence-synced audio**: Highlights the current sentence and scrolls it into view as audio plays. Tapping any timed sentence seeks to it and starts playback.
- **Playback speed control**: `0.75×`, `0.9×`, `1.0×`, `1.1×`, and `1.25×` via HTML `<audio>` `playbackRate`, persisted in `localStorage` (`ty-daily-english:playback-rate`).
- **Graceful audio states**:
  - Missing audio: text renders normally and the player shows `"Audio not yet available."` with playback controls disabled.
  - Audio without timestamps: plays normally and skips sentence highlighting rather than inventing timings.
- **Archive (`/archive`)**: Lists all published editions newest first, opening each in the same reader (`/day/YYYY-MM-DD`).
- **iPhone/iPad-safe PWA**: Uses `<audio playsInline>` (no autoplay, user-gesture playback), Media Session API metadata/controls, safe-area inset handling, Apple home-screen meta tags, and Workbox caching for app shell + JSON API routes (no audio precaching).

## Environment Variables (Vercel)

Configure these environment variables in Vercel (see [`.env.example`](./.env.example); never commit secrets):

- `DRIVE_FOLDER_ID`: Root Google Drive folder ID (defaults to `1cgRPc3FzOH44Y2tGlqbo4y6FMclBpTmY`).
- Either:
  - `GOOGLE_SERVICE_ACCOUNT_EMAIL` + `GOOGLE_PRIVATE_KEY` (with `\n` newlines), **or**
  - `GOOGLE_SERVICE_ACCOUNT_JSON` (raw or base64-encoded service account key JSON).

Share the root Google Drive folder (`TY Daily English`) with the service account’s `client_email` as **Viewer**.

## Run Locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`). In local development:
- If Drive service-account env vars are set, `/api/*` executes the Vercel handlers against Google Drive.
- If no credentials are set locally, Vite serves `/api/*` from the local `content/` seed folder for offline UI development.

## Typecheck & Build

```bash
npm run typecheck
npm run build
```

## Google Drive Folder Layout

```
TY Daily English/ (<DRIVE_FOLDER_ID>)
├── index.json                  # { "days": [{ "date", "title", "topics" }] }, newest first
└── YYYY-MM-DD/
    ├── day.json
    └── <article-id>.mp3
```
