import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const contentRoot = path.resolve(__dirname, 'content');

const MIME_TYPES: Record<string, string> = {
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

function copyContentDir(srcDir: string, destDir: string): void {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });

  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'README.md') {
      continue;
    }
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);

    if (entry.isDirectory()) {
      copyContentDir(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function contentDirPlugin(): Plugin {
  let outDir = 'dist';

  return {
    name: 'daily-english-content-dir',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    configureServer(server) {
      server.middlewares.use('/content', (req, res, next) => {
        if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
          return next();
        }

        const cleanPath = decodeURIComponent(req.url.split('?')[0]);
        const targetPath = path.resolve(contentRoot, `.${cleanPath}`);

        if (!targetPath.startsWith(contentRoot + path.sep) && targetPath !== contentRoot) {
          res.statusCode = 403;
          res.end('Forbidden');
          return;
        }

        if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isFile()) {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }

        const stat = fs.statSync(targetPath);
        const ext = path.extname(targetPath).toLowerCase();
        const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';

        res.setHeader('Content-Type', contentType);
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'no-cache');

        const rangeHeader = req.headers.range;
        if (rangeHeader) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
          if (!match) {
            res.statusCode = 416;
            res.setHeader('Content-Range', `bytes */${stat.size}`);
            res.end();
            return;
          }

          const start = match[1] ? Number.parseInt(match[1], 10) : 0;
          const end = match[2] ? Number.parseInt(match[2], 10) : stat.size - 1;

          if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
            res.statusCode = 416;
            res.setHeader('Content-Range', `bytes */${stat.size}`);
            res.end();
            return;
          }

          const clampedEnd = Math.min(end, stat.size - 1);
          res.statusCode = 206;
          res.setHeader('Content-Range', `bytes ${start}-${clampedEnd}/${stat.size}`);
          res.setHeader('Content-Length', clampedEnd - start + 1);

          if (req.method === 'HEAD') {
            res.end();
            return;
          }
          fs.createReadStream(targetPath, { start, end: clampedEnd }).pipe(res);
          return;
        }

        res.statusCode = 200;
        res.setHeader('Content-Length', stat.size);
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        fs.createReadStream(targetPath).pipe(res);
      });
    },
    closeBundle() {
      const destContentDir = path.resolve(__dirname, outDir, 'content');
      copyContentDir(contentRoot, destContentDir);
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    contentDirPlugin(),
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
        theme_color: '#1D4E5F',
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
        navigateFallbackDenylist: [/^\/content\//],
        runtimeCaching: [
          {
            urlPattern: /\/content\/.*\.json$/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'daily-english-content-v1',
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
