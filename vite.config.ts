import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { loadGames } from './scripts/load-games.ts';
import { crawlerFiles } from './src/tools/crawler-files.ts';
import { sitePages } from './src/tools/site-pages.ts';
import { siteOrigin } from './src/tools/site.ts';

/** Marks where `index.html` gets each page's title, description and share tags. */
const PAGE_HEAD = '<!--page-head-->';

/**
 * Both hosts serve static files only, so the build writes one HTML file per
 * page: the store, `<id>/index.html` per game (deep links like `/2048/` load
 * directly) and `404.html` (unknown URLs show the in-app not-found page).
 * Each gets its own head, so search engines and link previews see the right
 * title and description without running the app. It also writes
 * `sitemap.xml` and `robots.txt` from the same game list.
 */
function sitePagesPlugin(): Plugin {
  let root = '';
  let outDir = '';
  return {
    name: 'site-pages',
    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        // The dev server has no per-page files; show the store's head.
        if (context.server === undefined) return html;
        const store = sitePages([], siteOrigin).find(
          (page) => page.file === 'index.html',
        );
        return html.replace(PAGE_HEAD, store?.head ?? '');
      },
    },
    async writeBundle() {
      const template = readFileSync(join(outDir, 'index.html'), 'utf8');
      if (!template.includes(PAGE_HEAD)) {
        throw new Error(`index.html is missing the ${PAGE_HEAD} marker`);
      }
      const games = await loadGames(root);
      for (const page of sitePages(games, siteOrigin)) {
        const file = join(outDir, page.file);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, template.replace(PAGE_HEAD, page.head));
      }
      for (const { file, content } of crawlerFiles(games, siteOrigin)) {
        writeFileSync(join(outDir, file), content);
      }
    },
  };
}

/**
 * Where the site is served. Defaults to the root (games.mynewwish.com on Azure
 * Static Web Apps); the GitHub Pages build sets `BASE_PATH=/games/`.
 */
const base = process.env['BASE_PATH'] ?? '/';

export default defineConfig({
  base,
  plugins: [react(), tailwindcss(), sitePagesPlugin()],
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
