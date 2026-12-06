import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  // Which build is running, for error reports: the commit Cloudflare Pages built, else 'dev'.
  define: { __BUILD__: JSON.stringify(process.env.CF_PAGES_COMMIT_SHA?.slice(0, 7) ?? 'dev') },
  // PGlite ships its own WebAssembly files; the dev server must not pre-bundle it.
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  // Two pages: the game, and the about page (served at /about), which never loads the game.
  build: { rollupOptions: { input: { main: 'index.html', about: 'about.html' } } },
  test: {
    environment: 'node',
    setupFiles: ['src/tests/setup.ts'],
    include: ['src/**/*.test.ts'],
    // The AI pipeline's daily run is a test file only so it runs in the same Node setup; it skips itself.
  },
})
