import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { afterEach, describe, it } from 'node:test';
import {
  JSON_CACHE_CONTROL,
  NO_STORE_CACHE_CONTROL,
  jsonCacheControlFor,
  wantsFreshRead,
} from '../api/_lib/http.ts';
import { CACHED_API_URL, FRESH_API_URL } from '../src/lib/apiCacheRoutes.ts';
import {
  contentFetchInit,
  contentFetchUrl,
  fetchContentIndex,
  fetchDayContent,
} from '../src/lib/content.ts';
import {
  PULL_THRESHOLD_PX,
  movePullGesture,
  releasePullGesture,
  startPullGesture,
} from '../src/lib/pullToRefresh.ts';

const originalFetch = globalThis.fetch;
const originalCaches = globalThis.caches;

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalCaches === undefined) {
    Reflect.deleteProperty(globalThis, 'caches');
  } else {
    globalThis.caches = originalCaches;
  }
});

describe('fresh content requests', () => {
  it('keeps the normal index request revalidating the same URL', () => {
    assert.equal(contentFetchUrl('/api/index'), '/api/index');
    assert.deepEqual(contentFetchInit(), { cache: 'no-cache' });
  });

  it('busts browser, CDN, and service-worker caches on an explicit refresh', () => {
    assert.equal(
      contentFetchUrl('/api/index', { fresh: true, now: 1700000000000 }),
      '/api/index?refresh=1700000000000',
    );
    assert.equal(
      contentFetchUrl('/api/day/2026-12-08', { fresh: true, now: 1700000000000 }),
      '/api/day/2026-12-08?refresh=1700000000000',
    );
    assert.deepEqual(contentFetchInit({ fresh: true }), { cache: 'reload' });
  });

  it('loads fresh index JSON and remembers it under the canonical URL', async () => {
    const put = mock.fn(async () => undefined);
    const open = mock.fn(async () => ({ put }));
    globalThis.caches = { open } as unknown as CacheStorage;
    globalThis.fetch = mock.fn(
      async () =>
        new Response(JSON.stringify({ days: [{ date: '2026-12-08', title: 'New', topics: [] }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    ) as typeof fetch;

    const index = await fetchContentIndex({ fresh: true, now: 1700000000000 });

    assert.deepEqual(index.days[0]?.date, '2026-12-08');
    const fetchMock = globalThis.fetch as ReturnType<typeof mock.fn>;
    assert.equal(fetchMock.mock.calls[0]?.arguments[0], '/api/index?refresh=1700000000000');
    assert.deepEqual(fetchMock.mock.calls[0]?.arguments[1], { cache: 'reload' });
    assert.equal(open.mock.calls[0]?.arguments[0], 'daily-english-api-v1');
    assert.equal(put.mock.calls[0]?.arguments[0], '/api/index');
  });

  it('does not replace stored content when a fresh day request fails', async () => {
    const put = mock.fn(async () => undefined);
    globalThis.caches = { open: async () => ({ put }) } as unknown as CacheStorage;
    globalThis.fetch = async () => new Response('nope', { status: 502 });

    await assert.rejects(
      () => fetchDayContent('2026-12-08', { fresh: true, now: 42 }),
      /2026-12-08 \(502\)/,
    );
    assert.equal(put.mock.callCount(), 0);
  });
});

describe('API cache policy', () => {
  it('treats only a numeric refresh query as a cache bypass', () => {
    assert.equal(wantsFreshRead('/api/index?refresh=1700000000000'), true);
    assert.equal(wantsFreshRead('/api/day/2026-12-08?refresh=12'), true);
    assert.equal(wantsFreshRead('/index?refresh=12'), true);
    assert.equal(wantsFreshRead('/api/index'), false);
    assert.equal(wantsFreshRead('/api/index?refresh='), false);
    assert.equal(wantsFreshRead('/api/index?refresh=abc'), false);
    assert.equal(wantsFreshRead(undefined), false);
  });

  it('stores normal JSON briefly and refuses to store a refresh response', () => {
    assert.equal(jsonCacheControlFor(false), JSON_CACHE_CONTROL);
    assert.equal(
      JSON_CACHE_CONTROL,
      'public, max-age=60, stale-while-revalidate=300',
    );
    assert.equal(jsonCacheControlFor(true), NO_STORE_CACHE_CONTROL);
    assert.equal(NO_STORE_CACHE_CONTROL, 'no-store');
  });
});

describe('service worker routes', () => {
  const origin = 'https://ty-daily-english.vercel.app';

  it('sends a refresh URL around the 30-day cache and leaves normal URLs on network-first', () => {
    const freshIndex = `${origin}/api/index?refresh=1700000000000`;
    const freshDay = `${origin}/api/day/2026-12-08?refresh=1700000000000`;
    const cachedIndex = `${origin}/api/index`;
    const cachedDay = `${origin}/api/day/2026-12-08`;

    assert.match(freshIndex, FRESH_API_URL);
    assert.match(freshDay, FRESH_API_URL);
    assert.equal(CACHED_API_URL.test(freshIndex), false);
    assert.equal(CACHED_API_URL.test(freshDay), false);
    assert.match(cachedIndex, CACHED_API_URL);
    assert.match(cachedDay, CACHED_API_URL);
    assert.equal(FRESH_API_URL.test(cachedIndex), false);
    assert.equal(FRESH_API_URL.test(cachedDay), false);
  });
});

describe('pull gesture', () => {
  const idle = startPullGesture();

  it('arms only a downward pull that starts at the top of the page', () => {
    const tracking = movePullGesture(idle, {
      atTop: true,
      dx: 4,
      dy: 40,
      fromInteractive: false,
      refreshing: false,
    });
    assert.equal(tracking.tracking, true);
    assert.equal(tracking.armed, false);
    assert.ok(tracking.offset > 0);
    assert.ok(tracking.offset < PULL_THRESHOLD_PX);

    const armed = movePullGesture(tracking, {
      atTop: true,
      dx: 6,
      dy: 160,
      fromInteractive: false,
      refreshing: false,
    });
    assert.equal(armed.armed, true);
    assert.equal(releasePullGesture(armed).refresh, true);
    assert.equal(releasePullGesture(tracking).refresh, false);
  });

  it('ignores horizontal drags, pulls from mid-page, and the audio dock', () => {
    const horizontal = movePullGesture(idle, {
      atTop: true,
      dx: 48,
      dy: 16,
      fromInteractive: false,
      refreshing: false,
    });
    assert.equal(horizontal.tracking, false);
    assert.equal(releasePullGesture(horizontal).refresh, false);

    const midPage = movePullGesture(idle, {
      atTop: false,
      dx: 0,
      dy: 180,
      fromInteractive: false,
      refreshing: false,
    });
    assert.equal(midPage.offset, 0);

    const fromPlayer = movePullGesture(idle, {
      atTop: true,
      dx: 0,
      dy: 180,
      fromInteractive: true,
      refreshing: false,
    });
    assert.equal(fromPlayer.tracking, false);

    const whileRefreshing = movePullGesture(armedGesture(), {
      atTop: true,
      dx: 0,
      dy: 180,
      fromInteractive: false,
      refreshing: true,
    });
    assert.equal(whileRefreshing.offset, 0);
  });

  it('cancels a pull that scrolls away from the top', () => {
    const tracking = movePullGesture(idle, {
      atTop: true,
      dx: 0,
      dy: 160,
      fromInteractive: false,
      refreshing: false,
    });
    const cancelled = movePullGesture(tracking, {
      atTop: false,
      dx: 0,
      dy: 160,
      fromInteractive: false,
      refreshing: false,
    });
    assert.equal(cancelled.tracking, false);
    assert.equal(releasePullGesture(cancelled).refresh, false);
  });
});

function armedGesture() {
  return movePullGesture(startPullGesture(), {
    atTop: true,
    dx: 0,
    dy: 160,
    fromInteractive: false,
    refreshing: false,
  });
}
