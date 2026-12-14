import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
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
        music: resolve('guide/music-visualizer/index.html'),
        vj: resolve('guide/live-vj/index.html'),
      },
    },
  },
})
