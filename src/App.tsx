import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArchiveView } from './components/ArchiveView';
import { DayReader } from './components/DayReader';
import { Header } from './components/Header';
import { PullToRefresh } from './components/PullToRefresh';
import { fetchContentIndex, fetchDayContent } from './lib/content';
import { parseRoute, routeToPath, type AppRoute } from './lib/router';
import {
  FONT_SIZE_STORAGE_KEY,
  applyFontSize,
  getStoredFontSize,
  parseFontSize,
  setStoredFontSize,
  type FontSize,
} from './lib/storage';
import type { DayContent, DayIndexEntry } from './types/content';

export function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    parseRoute(window.location.pathname),
  );
  const [fontSize, setFontSize] = useState<FontSize>(() => getStoredFontSize());
  const [days, setDays] = useState<DayIndexEntry[]>([]);
  const [indexLoading, setIndexLoading] = useState(true);
  const [indexError, setIndexError] = useState<string | null>(null);

  const [dayContent, setDayContent] = useState<DayContent | null>(null);
  const [dayLoading, setDayLoading] = useState(false);
  const [dayError, setDayError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const genRef = useRef(0);
  const refreshingRef = useRef(false);
  const loadedOnceRef = useRef(false);
  const freshDateRef = useRef<string | null>(null);
  const dayContentRef = useRef<DayContent | null>(null);
  dayContentRef.current = dayContent;

  const navigate = useCallback((nextRoute: AppRoute) => {
    const nextPath = routeToPath(nextRoute);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setIndexLoading(true);
    setIndexError(null);

    fetchContentIndex()
      .then((index) => {
        if (!cancelled) {
          loadedOnceRef.current = true;
          setDays(index.days ?? []);
          setIndexLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setIndexError(
            err instanceof Error ? err.message : 'Failed to load reading list.',
          );
          setIndexLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const latestDate = days[0]?.date ?? null;

  const targetDate = useMemo(() => {
    if (route.kind === 'day') return route.date;
    if (route.kind === 'today') return latestDate;
    return null;
  }, [route, latestDate]);

  useEffect(() => {
    if (!targetDate) {
      genRef.current += 1;
      refreshingRef.current = false;
      freshDateRef.current = null;
      setRefreshing(false);
      setDayContent(null);
      setDayError(null);
      setDayLoading(false);
      return;
    }

    if (
      freshDateRef.current === targetDate &&
      dayContentRef.current?.date === targetDate
    ) {
      setDayLoading(false);
      setDayError(null);
      return;
    }

    freshDateRef.current = null;
    const gen = ++genRef.current;
    refreshingRef.current = false;
    setRefreshing(false);
    let cancelled = false;
    setDayLoading(true);
    setDayError(null);

    fetchDayContent(targetDate)
      .then((content) => {
        if (cancelled || genRef.current !== gen) return;
        setDayContent(content);
        setDayLoading(false);
        document.title = `${content.title} — T.Y.’s Daily English`;
      })
      .catch((err: unknown) => {
        if (cancelled || genRef.current !== gen) return;
        setDayContent(null);
        setDayError(err instanceof Error ? err.message : 'Failed to load this reading.');
        setDayLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [targetDate]);

  const refresh = useCallback(async () => {
    if (refreshingRef.current) return;
    const gen = ++genRef.current;
    refreshingRef.current = true;
    setRefreshing(true);
    setRefreshError(null);

    const fail = (err: unknown) => {
      if (genRef.current !== gen) return;
      const message = err instanceof Error ? err.message : 'Could not refresh.';
      if (loadedOnceRef.current) {
        setRefreshError(
          `Couldn't refresh. Still showing the last loaded reading. ${message}`,
        );
      } else {
        setIndexError(message);
      }
    };

    try {
      if (route.kind === 'day') {
        const [index, content] = await Promise.all([
          fetchContentIndex({ fresh: true }),
          fetchDayContent(route.date, { fresh: true }),
        ]);
        if (genRef.current !== gen) return;
        loadedOnceRef.current = true;
        freshDateRef.current = route.date;
        setDays(index.days ?? []);
        setDayContent(content);
        setDayError(null);
        setIndexError(null);
        document.title = `${content.title} — T.Y.’s Daily English`;
        return;
      }

      const index = await fetchContentIndex({ fresh: true });
      if (genRef.current !== gen) return;
      const nextDays = index.days ?? [];
      if (route.kind !== 'today') {
        loadedOnceRef.current = true;
        setDays(nextDays);
        setIndexError(null);
        return;
      }

      const date = nextDays[0]?.date ?? null;
      if (!date) {
        loadedOnceRef.current = true;
        setDays(nextDays);
        setIndexError(null);
        return;
      }

      const content = await fetchDayContent(date, { fresh: true });
      if (genRef.current !== gen) return;
      loadedOnceRef.current = true;
      freshDateRef.current = date;
      setDays(nextDays);
      setDayContent(content);
      setDayError(null);
      setIndexError(null);
      document.title = `${content.title} — T.Y.’s Daily English`;
    } catch (err: unknown) {
      fail(err);
    } finally {
      if (genRef.current === gen) {
        refreshingRef.current = false;
        setRefreshing(false);
        setDayLoading(false);
      }
    }
  }, [route]);

  const handleFontSizeChange = useCallback((nextSize: FontSize) => {
    setFontSize(nextSize);
    setStoredFontSize(nextSize);
    applyFontSize(nextSize);
  }, []);

  useEffect(() => {
    applyFontSize(fontSize);
  }, [fontSize]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== FONT_SIZE_STORAGE_KEY) return;
      setFontSize(parseFontSize(event.newValue));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (route.kind === 'archive') {
      document.title = 'Archive — T.Y.’s Daily English';
    }
  }, [route.kind]);

  return (
    <div className="app-root">
      <Header
        route={route}
        fontSize={fontSize}
        onNavigate={navigate}
        onFontSizeChange={handleFontSizeChange}
      />
      <PullToRefresh
        enabled={!indexLoading}
        refreshing={refreshing}
        error={refreshError}
        onRefresh={() => {
          void refresh();
        }}
      >
        {indexLoading ? (
          <main className="status-main">
            <p className="status-message">Loading daily reading…</p>
          </main>
        ) : indexError ? (
          <main className="status-main">
            <p className="status-message is-error">{indexError}</p>
          </main>
        ) : route.kind === 'archive' ? (
          <ArchiveView days={days} onNavigate={navigate} />
        ) : dayLoading && dayContent?.date !== targetDate ? (
          <main className="status-main">
            <p className="status-message">Loading edition…</p>
          </main>
        ) : dayError || !dayContent ? (
          <main className="status-main">
            <p className="status-message is-error">
              {dayError ?? 'No reading edition found for this date.'}
            </p>
            <button
              type="button"
              className="primary-btn"
              onClick={() => navigate({ kind: 'archive' })}
            >
              Open Archive
            </button>
          </main>
        ) : (
          <DayReader
            day={dayContent}
            isLatest={dayContent.date === latestDate}
            showArchiveBackLink={route.kind === 'day'}
            onNavigate={navigate}
          />
        )}
      </PullToRefresh>
    </div>
  );
}
