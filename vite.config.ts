import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const gamesDir = join(import.meta.dirname, 'src', 'games');

/** Ids of every game folder that has a manifest (`src/games/<id>/manifest.ts`). */
function gameIds(): string[] {
  return readdirSync(gamesDir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        existsSync(join(gamesDir, entry.name, 'manifest.ts')),
    )
    .map((entry) => entry.name);
}

/**
 * GitHub Pages serves static files only, so each game gets its own copy of
 * the app's `index.html` at `<id>/index.html` (deep links like `/games/2048/`
 * load directly), and `404.html` lets unknown URLs show the in-app not-found page.
 */
function gamePages(): Plugin {
  let outDir = '';
  return {
    name: 'game-pages',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    writeBundle() {
      const index = join(outDir, 'index.html');
      for (const id of gameIds()) {
        mkdirSync(join(outDir, id), { recursive: true });
        copyFileSync(index, join(outDir, id, 'index.html'));
      }
      copyFileSync(index, join(outDir, '404.html'));
    },
  };
}

export default defineConfig({
  base: '/games/',
  plugins: [react(), tailwindcss(), gamePages()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: [
      'src/**/*.test.{ts,tsx}',
      'eslint/**/*.test.js',
      'scripts/**/*.test.ts',
    ],
  },
});
