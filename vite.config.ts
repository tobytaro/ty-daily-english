import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { jsonCacheControlFor, wantsFreshRead } from './api/_lib/http';
import { CACHED_API_URL, FRESH_API_URL } from './src/lib/apiCacheRoutes.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const contentRoot = path.resolve(__dirname, 'content');

const MIME_TYPES: Record<string, string> = {
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

function hasDriveCredentialsInEnv(): boolean {
  const rawJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) return true;
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const key = process.env.GOOGLE_PRIVATE_KEY?.trim();
  return Boolean(email && key);
}

function serveLocalFile(
  req: IncomingMessage,
  res: ServerResponse,
  targetPath: string,
  cacheControl: string,
): void {
  if (!targetPath.startsWith(contentRoot + path.sep) && targetPath !== contentRoot) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isFile()) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: 'Not found.' }));
    return;
  }

  const stat = fs.statSync(targetPath);
  const ext = path.extname(targetPath).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';

  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', cacheControl);

  const rangeHeader = req.headers.range;
  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match || (!match[1] && !match[2])) {
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${stat.size}`);
      res.end();
      return;
    }

    let start: number;
    let end: number;
    if (!match[1]) {
      const suffix = Number.parseInt(match[2], 10);
      if (Number.isNaN(suffix) || suffix <= 0) {
        res.statusCode = 416;
        res.setHeader('Content-Range', `bytes */${stat.size}`);
        res.end();
        return;
      }
      start = Math.max(stat.size - suffix, 0);
      end = stat.size - 1;
    } else {
      start = Number.parseInt(match[1], 10);
      end = match[2] ? Number.parseInt(match[2], 10) : stat.size - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
        res.statusCode = 416;
        res.setHeader('Content-Range', `bytes */${stat.size}`);
        res.end();
        return;
      }
      end = Math.min(end, stat.size - 1);
    }

    res.statusCode = 206;
    res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
    res.setHeader('Content-Length', end - start + 1);

    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(targetPath, { start, end }).pipe(res);
    return;
  }

  res.statusCode = 200;
  res.setHeader('Content-Length', stat.size);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(targetPath).pipe(res);
}

function localApiDevPlugin(): Plugin {
  return {
    name: 'daily-english-local-api',
    configureServer(server) {
      server.middlewares.use('/api', async (req, res, next) => {
        if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
          return next();
        }

        const rawPath = req.url.split('?')[0];
        let segments: string[];
        try {
          segments = rawPath
            .split('/')
            .filter(Boolean)
            .map((segment) => decodeURIComponent(segment));
        } catch {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify({ error: 'Invalid request path.' }));
          return;
        }

        // When Drive service-account env vars are configured locally, execute the real Vercel API handlers.
        if (hasDriveCredentialsInEnv()) {
          try {
            let modulePath: string | null = null;
            const query: Record<string, string> = {};

            if (segments.length === 1 && segments[0] === 'index') {
              modulePath = '/api/index.ts';
            } else if (segments.length === 2 && segments[0] === 'day') {
              modulePath = '/api/day/[date].ts';
              query.date = segments[1];
            } else if (segments.length === 3 && segments[0] === 'audio') {
              modulePath = '/api/audio/[date]/[filename].ts';
              query.date = segments[1];
              query.filename = segments[2];
            } else if (segments.length === 3 && segments[0] === 'image') {
              modulePath = '/api/image/[date]/[filename].ts';
              query.date = segments[1];
              query.filename = segments[2];
            }

            if (!modulePath) {
              return next();
            }

            const mod = (await server.ssrLoadModule(modulePath)) as {
              default?: (
                r: IncomingMessage & { query?: Record<string, string> },
                s: ServerResponse,
              ) => Promise<void> | void;
            };
            if (typeof mod.default === 'function') {
              const apiReq = Object.assign(req, { query });
              await mod.default(apiReq, res);
              return;
            }
          } catch (err) {
            server.ssrFixStacktrace(err as Error);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Local API handler error.' }));
            return;
          }
        }

        // Fallback for offline local UI development when Drive env vars are not set.
        if (segments.length === 1 && segments[0] === 'index') {
          serveLocalFile(
            req,
            res,
            path.resolve(contentRoot, 'index.json'),
            jsonCacheControlFor(wantsFreshRead(req.url)),
          );
          return;
        }

        if (segments.length === 2 && segments[0] === 'day') {
          const date = segments[1];
          serveLocalFile(
            req,
            res,
            path.resolve(contentRoot, date, 'day.json'),
            jsonCacheControlFor(wantsFreshRead(req.url)),
          );
          return;
        }

        if (segments.length === 3 && segments[0] === 'audio') {
          const [, date, filename] = segments;
          serveLocalFile(
            req,
            res,
            path.resolve(contentRoot, date, filename),
            'no-cache',
          );
          return;
        }

        if (segments[0] === 'image') {
          if (segments.length !== 3) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(JSON.stringify({ error: 'Invalid image request.' }));
            return;
          }
          const [, date, filename] = segments;
          if (
            !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
            !filename ||
            filename.includes('..') ||
            filename.includes('/') ||
            filename.includes('\\')
          ) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.end(JSON.stringify({ error: 'Invalid image request.' }));
            return;
          }
          serveLocalFile(
            req,
            res,
            path.resolve(contentRoot, date, path.basename(filename)),
            'public, max-age=86400, stale-while-revalidate=604800',
          );
          return;
        }

        return next();
      });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    localApiDevPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: "T.Y.'s Daily English",
        short_name: 'Daily English',
        description: 'Daily intermediate English reading with synced audio.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#FAF8F4',
        theme_color: '#FAF8F4',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/content\//],
        runtimeCaching: [
          {
            urlPattern: FRESH_API_URL,
            handler: 'NetworkOnly',
          },
          {
            urlPattern: CACHED_API_URL,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'daily-english-api-v1',
              networkTimeoutSeconds: 4,
              expiration: {
                maxEntries: 120,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
        ],
      },
    }),
  ],
});
