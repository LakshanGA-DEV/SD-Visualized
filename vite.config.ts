import { createHash } from 'node:crypto'
import pkg from './package.json' with { type: 'json' }
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Only files of this app may run or load. The app needs no server and contacts none.
const POLICY = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'"
/** Writes the list of all built files into sw.js, so that the app also opens without a connection. */
function offline(): Plugin {
  return {
    name: 'offline', apply: 'build', enforce: 'post',
    transformIndexHtml: html => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${POLICY}" />`),
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter(f => f !== 'index.html' && !f.endsWith('.map') && !f.endsWith('.woff')).sort() // .woff is only for very old browsers
      const id = createHash('sha256').update(files.join()).digest('hex').slice(0, 12), list = ['./', './manifest.webmanifest', './icon-192.png', ...files.map(f => `./${f}`)]
      // the name of the app is part of the cache name, because several apps can live under one address
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const APP = '${pkg.name}-', NAME = APP + '${id}', FILES = ${JSON.stringify(list)}
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES))))
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(APP) && k !== NAME).map(k => caches.delete(k))))))
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return
  const kept = key => caches.open(NAME).then(c => c.match(key))
  // the page itself comes from the network when there is one, so an update is never missed; all other files change their name with their content
  e.respondWith(e.request.mode === 'navigate' ? fetch(e.request).catch(() => kept('./').then(r => r || Response.error())) : kept(e.request).then(r => r || fetch(e.request)))
})
` })
    },
  }
}

// base './' + HashRouter keeps the build working on GitHub Pages under any repo path.
export default defineConfig({
  base: './',
  plugins: [react(), offline()],
  worker: { format: 'es' },
  test: { environment: 'node', include: ['tests/**/*.test.{ts,tsx}'] },
})
