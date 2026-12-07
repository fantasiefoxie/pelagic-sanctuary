import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

// Derive the service-worker cache name from package.json so a version bump
// invalidates the old precache instead of serving stale assets forever.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version?: string };
const CACHE_NAME = `pelagic-v${(pkg.version ?? '0').replace(/[^A-Za-z0-9-]/g, '-')}`;

function minimalPwa(): Plugin {
  return {
    name: 'pelagic-minimal-pwa',
    apply: 'build',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle).filter((name) => !name.endsWith('.map'));
      const precache = ['./', './index.html', ...assets.map((name) => `./${name}`)];
      const manifest = {
        name: 'Pelagic Sanctuary',
        short_name: 'Pelagic',
        description: 'An open ocean to be small in.',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#04222e',
        background_color: '#041d27',
        icons: [
          { src: './icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' },
          { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
      };
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(manifest, null, 2) });
      // NOTE: keep this readable. The previous one-liner fetch handler had a
      // paren miscount at its tail, so the generated sw.js failed to parse
      // ("ServiceWorker script evaluation failed") and offline support never
      // registered — verified with node --check on dist/sw.js.
      const sw = `const CACHE = '${CACHE_NAME}';
const FILES = ${JSON.stringify(precache)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    (async () => {
      // ignoreVary: preview/production static responses carry Vary: Origin,
      // and precached entries were stored under a different Origin context,
      // so a plain match misses every asset (verified in-browser).
      const cached = await caches.match(e.request, { ignoreVary: true });
      if (cached) return cached;
      try {
        const res = await fetch(e.request);
        const copy = res.clone();
        const cache = await caches.open(CACHE);
        cache.put(e.request, copy);
        return res;
      } catch {
        return caches.match('./index.html', { ignoreVary: true });
      }
    })()
  );
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw });
    },
    transformIndexHtml(html) {
      return {
        html,
        tags: [
          { tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' }, injectTo: 'head' },
          { tag: 'meta', attrs: { name: 'theme-color', content: '#04222e' }, injectTo: 'head' },
        ],
      };
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [minimalPwa()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
});
