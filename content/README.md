# Daily Content Publishing Guide

This folder holds all daily reading editions and optional MP3 audio files. The app serves everything here as static files under `/content/`.

## Folder Structure

```text
content/
  index.json              # Master list of published days (newest first)
  2026-12-05/
    day.json              # Reading content for 5 December 2026 (Asia/Hong_Kong)
    ai-principles.mp3     # Optional audio file referenced by article.audio
    us-stocks.mp3         # Optional audio file referenced by article.audio
```

## 1. `content/index.json`

Add the new day at the **top** of the `days` array (newest first):

```json
{
  "days": [
    {
      "date": "2026-12-06",
      "title": "Day 2: English Reading for 6 December 2026",
      "topics": ["crypto", "sports (tennis and football)"]
    },
    {
      "date": "2026-12-05",
      "title": "Day 1: English Reading for 5 December 2026",
      "topics": ["AI", "the U.S. stock market"]
    }
  ]
}
```

- `date`: `YYYY-MM-DD` in **Asia/Hong_Kong** time.
- The first entry in `days` is shown on the **Today** view (`/`).

## 2. `content/YYYY-MM-DD/day.json`

Create a folder named `content/YYYY-MM-DD/` and place `day.json` inside it:

```json
{
  "date": "2026-12-05",
  "title": "Day 1: English Reading for 5 December 2026",
  "summary": "Short 1–2 sentence overview of the day’s two articles.",
  "level": "Intermediate English",
  "topics": ["AI", "the U.S. stock market"],
  "articles": [
    {
      "id": "ai-principles",
      "title": "Tech Companies Agree to 10 Principles for AI",
      "audio": "ai-principles.mp3",
      "sentences": [
        { "text": "First sentence.", "start": 0.0, "end": 5.2, "paragraph": 1 },
        { "text": "Second sentence.", "start": 5.2, "end": 9.8, "paragraph": 1 },
        { "text": "Next paragraph sentence.", "start": 9.8, "end": 14.1, "paragraph": 2 }
      ],
      "vocabulary": [
        {
          "word": "principle / guideline",
          "meaning": "A basic idea or rule that is meant to guide decisions."
        }
      ]
    }
  ],
  "sources": [
    {
      "title": "Article headline",
      "site": "BBC News",
      "date": "4 December 2026",
      "href": "https://example.com/article"
    }
  ],
  "notes": "Optional short note, e.g. topic rotation."
}
```

### Field Rules

- **`audio`**: Filename inside the same `content/YYYY-MM-DD/` folder (e.g. `"ai-principles.mp3"`). Omit or set to `null` when audio is not ready yet — the reader displays the text normally and shows `"Audio not yet available"` in the player.
- **`sentences`**: Flat array in exact reading order, split cleanly on sentence boundaries.
  - `text` *(required)*: Exact sentence text.
  - `start` / `end` *(optional floats)*: Seconds from the start of that article’s MP3. Omit when timings are not ready — **never invent placeholder timestamps**. If audio exists without timestamps, playback still works and sentence highlighting is simply skipped.
  - `paragraph` *(optional integer)*: Groups consecutive sentences into paragraphs (e.g. `1`, `2`). If omitted, all sentences render cleanly as a single flowing block.
- **`notes`**: Optional short footer note. Omit if not needed.

## Morning Publishing Checklist

1. Create `content/YYYY-MM-DD/day.json` (using Hong Kong date).
2. Drop any matching `*.mp3` files into `content/YYYY-MM-DD/` and reference their filenames in `article.audio`.
3. Prepend the day entry to `content/index.json`.
4. Verify locally with `npm run dev` or `npm run build && npm run preview`.
5. Commit and push to deploy.
