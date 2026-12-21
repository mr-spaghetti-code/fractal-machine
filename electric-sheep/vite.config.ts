import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'search-console',
      apply: 'build',
      transformIndexHtml(_, { path }) {
        const content = process.env.GOOGLE_SITE_VERIFICATION
        if (!content || path !== '/index.html') return
        return [{ tag: 'meta', attrs: { name: 'google-site-verification', content } }]
      },
    },
    {
      name: 'production-analytics',
      apply: 'build',
      transformIndexHtml() {
        return [{
          tag: 'script',
          attrs: { id: 'fm-google-tag' },
          children: readFileSync(resolve('src/google-tag.js'), 'utf8'),
          injectTo: 'head',
        }]
      },
    },
  ],
  appType: 'mpa',
  build: {
    target: 'es2022',
    // Keep the portable instrument self-contained when building several pages.
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        app: resolve('index.html'),
        demo: resolve('demo/index.html'),
        guide: resolve('guide/index.html'),
        sheep: resolve('guide/electric-sheep-alternative/index.html'),
        music: resolve('guide/music-visualizer/index.html'),
        vj: resolve('guide/live-vj/index.html'),
      },
    },
  },
})
