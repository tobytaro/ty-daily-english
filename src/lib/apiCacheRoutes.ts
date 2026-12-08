/** Workbox runtime cache name. vite.config.ts and fresh reads must use this exact name. */
export const API_RUNTIME_CACHE = 'daily-english-api-v1';

/** One-off pull-to-refresh URLs. NetworkOnly — never stored for 30 days. */
export const FRESH_API_URL = /\/api\/(?:index|day\/[^/?]+)\?[^#]*\brefresh=\d+/;

/**
 * Canonical index and day URLs. `$` is load-bearing: a query string must not
 * match, or each refresh URL would be cached for maxAgeSeconds.
 */
export const CACHED_API_URL = /\/api\/(?:index|day\/[^/?]+)$/;
