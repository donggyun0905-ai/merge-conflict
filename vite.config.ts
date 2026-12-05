import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  // PGlite ships its own WebAssembly files; the dev server must not pre-bundle it.
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  // Two pages: the game, and the about page (served at /about), which never loads the game.
  build: { rollupOptions: { input: { main: 'index.html', about: 'about.html' } } },
  test: {
    environment: 'node',
    setupFiles: ['src/tests/setup.ts'],
    include: ['src/**/*.test.ts'],
  },
})
