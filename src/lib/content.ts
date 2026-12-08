import type { ArticleImage, ContentIndex, DayContent, Sentence } from '../types/content';
import { API_RUNTIME_CACHE } from './apiCacheRoutes.ts';

export interface ContentFetchOptions {
  fresh?: boolean;
  now?: number;
}

export function contentFetchUrl(path: string, options?: ContentFetchOptions): string {
  if (!options?.fresh) return path;
  const stamp = options.now ?? Date.now();
  return `${path}?refresh=${stamp}`;
}

export function contentFetchInit(options?: ContentFetchOptions): RequestInit {
  if (options?.fresh) return { cache: 'reload' };
  return { cache: 'no-cache' };
}

async function rememberFreshJson(canonicalPath: string, body: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(API_RUNTIME_CACHE);
    await cache.put(
      canonicalPath,
      new Response(body, {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );
  } catch {
    // Private mode and some embedded webviews block Cache Storage.
    // The screen already has the fresh payload.
  }
}

async function readJson<T>(res: Response, errorLabel: string): Promise<{ data: T; text: string }> {
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`${errorLabel} (${res.status})`);
  }
  try {
    return { data: JSON.parse(text) as T, text };
  } catch {
    throw new Error(`${errorLabel} (invalid JSON)`);
  }
}

export async function fetchContentIndex(options?: ContentFetchOptions): Promise<ContentIndex> {
  const res = await fetch(contentFetchUrl('/api/index', options), contentFetchInit(options));
  const { data, text } = await readJson<ContentIndex>(res, 'Could not load reading index');
  if (options?.fresh) {
    await rememberFreshJson('/api/index', text);
  }
  return data;
}

export async function fetchDayContent(
  date: string,
  options?: ContentFetchOptions,
): Promise<DayContent> {
  const canonical = `/api/day/${encodeURIComponent(date)}`;
  const res = await fetch(contentFetchUrl(canonical, options), contentFetchInit(options));
  const { data, text } = await readJson<DayContent>(
    res,
    `Could not load reading for ${date}`,
  );
  if (options?.fresh) {
    await rememberFreshJson(canonical, text);
  }
  return data;
}

export function resolveArticleAudioUrl(
  dayDate: string,
  audio?: string | null,
): string | null {
  if (!audio || !audio.trim()) return null;
  const trimmed = audio.trim();

  // Never allow direct browser requests to Google Drive or arbitrary external URLs.
  if (/^https?:\/\//i.test(trimmed)) {
    return null;
  }

  if (trimmed.startsWith('/api/audio/')) {
    return trimmed;
  }

  // Normalize relative filenames (or legacy /content/<date>/<file> paths) to /api/audio/<date>/<filename>.
  const filename = trimmed.split('/').filter(Boolean).pop();
  if (!filename) return null;

  return `/api/audio/${encodeURIComponent(dayDate)}/${encodeURIComponent(filename)}`;
}

export function resolveArticleImageUrl(
  dayDate: string,
  image?: ArticleImage | null,
): string | null {
  if (!image || typeof image !== 'object') return null;
  const rawFile = typeof image.file === 'string' ? image.file.trim() : '';
  if (!rawFile) return null;

  // Never allow direct browser requests to Google Drive, news hrefs, or external/scheme URLs.
  if (
    /^https?:\/\//i.test(rawFile) ||
    rawFile.startsWith('//') ||
    /^[a-z][a-z0-9+.-]*:/i.test(rawFile)
  ) {
    return null;
  }

  // Reject path traversal or nested paths; require a plain filename only.
  if (
    rawFile.includes('..') ||
    rawFile.includes('/') ||
    rawFile.includes('\\')
  ) {
    return null;
  }

  return `/api/image/${encodeURIComponent(dayDate)}/${encodeURIComponent(rawFile)}`;
}

export function resolveSafeExternalHref(href?: string | null): string | null {
  if (typeof href !== 'string') return null;
  const trimmed = href.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

export function isTimedSentence(
  sentence: Sentence,
): sentence is Sentence & { start: number; end: number } {
  return (
    typeof sentence.start === 'number' &&
    Number.isFinite(sentence.start) &&
    typeof sentence.end === 'number' &&
    Number.isFinite(sentence.end) &&
    sentence.end > sentence.start
  );
}

export function hasSentenceTimings(sentences: Sentence[]): boolean {
  return sentences.some(isTimedSentence);
}

export function findActiveSentenceIndex(
  sentences: Sentence[],
  currentTime: number,
): number {
  if (!Number.isFinite(currentTime) || currentTime < 0) return -1;
  if (!hasSentenceTimings(sentences)) return -1;

  for (let i = 0; i < sentences.length; i += 1) {
    const s = sentences[i];
    if (!isTimedSentence(s)) continue;
    if (currentTime >= s.start && currentTime < s.end) {
      return i;
    }
  }

  // If audio reached the very end of the last timed sentence, keep it highlighted briefly
  for (let i = sentences.length - 1; i >= 0; i -= 1) {
    const s = sentences[i];
    if (isTimedSentence(s) && currentTime >= s.start && currentTime <= s.end + 0.15) {
      return i;
    }
  }

  return -1;
}

export interface IndexedSentence {
  index: number;
  sentence: Sentence;
}

export function groupSentencesIntoParagraphs(
  sentences: Sentence[],
): IndexedSentence[][] {
  const groups: IndexedSentence[][] = [];
  let currentKey: number | undefined;
  let currentGroup: IndexedSentence[] = [];

  sentences.forEach((sentence, index) => {
    const key = sentence.paragraph;
    if (currentGroup.length === 0) {
      currentKey = key;
      currentGroup.push({ index, sentence });
      return;
    }

    if (key !== undefined && key !== currentKey) {
      groups.push(currentGroup);
      currentKey = key;
      currentGroup = [{ index, sentence }];
      return;
    }

    currentGroup.push({ index, sentence });
  });

  if (currentGroup.length > 0) {
    groups.push(currentGroup);
  }

  return groups;
}

export function formatDayDate(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10) - 1;
  const day = Number.parseInt(match[3], 10);
  const utcDate = new Date(Date.UTC(year, month, day));

  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(utcDate);
}

export function formatShortDate(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10) - 1;
  const day = Number.parseInt(match[3], 10);
  const utcDate = new Date(Date.UTC(year, month, day));

  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(utcDate);
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSeconds = Math.floor(seconds);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
