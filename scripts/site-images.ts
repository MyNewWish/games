/**
 * Draws the site's icons and share image from the pad icon and wordmark:
 *
 *   pnpm site-images
 *
 * Writes into `public/` (commit the results):
 *
 * - `favicon.svg`: the pad icon on an accent tile
 * - `favicon.png`: 96×96 fallback for browsers without SVG favicons
 * - `apple-touch-icon.png`: 180×180, square (iOS rounds the corners)
 * - `share.png`: 1200×630, the store page's link preview image
 *
 * The PNGs are rendered in headless Chromium with the self-hosted fonts, so
 * they need Playwright's Chromium (`pnpm exec playwright install chromium`).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { strings } from '../src/strings.ts';
import { siteImagePath } from '../src/tools/site.ts';

const root = join(import.meta.dirname, '..');
const publicDir = join(root, 'public');

/** Colors from `docs/design/store-ux/tokens.json` (light theme). */
const color = {
  bg: '#F6F6F4',
  text: '#18181B',
  muted: '#5C5C64',
  accent: '#2F5BEA',
  onAccent: '#FFFFFF',
};

/** The store's pad icon (`src/store/icons.tsx`), drawn on a 24×24 grid. */
const padIcon = (stroke: string, strokeWidth: number) =>
  `<g fill="none" stroke="${stroke}" stroke-width="${String(strokeWidth)}" stroke-linecap="round" stroke-linejoin="round">` +
  '<rect x="3" y="7" width="18" height="11" rx="4" />' +
  '<path d="M8 11v3M6.5 12.5h3" />' +
  '</g>';

/** The pad icon on an accent tile, 32×32 with rounded corners. */
const tileSvg = (rounded: boolean) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">` +
  `<rect width="32" height="32" rx="${rounded ? '7' : '0'}" fill="${color.accent}" />` +
  `<g transform="translate(4 3.5)">${padIcon(color.onAccent, 2.2)}</g>` +
  '</svg>';

const font = (path: string) =>
  `data:font/woff2;base64,${readFileSync(join(root, 'node_modules', path)).toString('base64')}`;

const fontFaces = `
  @font-face {
    font-family: 'Space Grotesk';
    font-weight: 300 700;
    src: url(${font('@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2')}) format('woff2');
  }
  @font-face {
    font-family: 'Inter';
    font-weight: 100 900;
    src: url(${font('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')}) format('woff2');
  }`;

const shareHtml = `<!doctype html>
<html><head><style>
  ${fontFaces}
  * { margin: 0; box-sizing: border-box; }
  body {
    width: 1200px; height: 630px; background: ${color.bg};
    display: flex; flex-direction: column; justify-content: center;
    padding: 0 110px; gap: 40px;
  }
  .brand { display: flex; align-items: center; gap: 36px; }
  .tile { width: 148px; height: 148px; }
  h1 {
    font: 600 78px/1 'Space Grotesk', sans-serif; color: ${color.text};
    white-space: nowrap;
    letter-spacing: -0.02em;
  }
  p { font: 400 40px/1.35 'Inter', sans-serif; color: ${color.muted}; max-width: 900px; }
</style></head>
<body>
  <div class="brand">
    <div class="tile">${tileSvg(true).replace('<svg ', '<svg width="148" height="148" ')}</div>
    <h1>${strings.brand}</h1>
  </div>
  <p>${strings.siteDescription}</p>
</body></html>`;

const iconHtml = (rounded: boolean) => `<!doctype html>
<html><head><style>
  * { margin: 0; } html, body { width: 100%; height: 100%; background: transparent; }
  svg { display: block; width: 100%; height: 100%; }
</style></head><body>${tileSvg(rounded)}</body></html>`;

writeFileSync(join(publicDir, 'favicon.svg'), `${tileSvg(true)}\n`);

const browser = await chromium.launch();
try {
  const shots = [
    { file: 'favicon.png', size: [96, 96], html: iconHtml(true) },
    { file: 'apple-touch-icon.png', size: [180, 180], html: iconHtml(false) },
    { file: siteImagePath, size: [1200, 630], html: shareHtml },
  ] as const;
  for (const { file, size, html } of shots) {
    const page = await browser.newPage({
      viewport: { width: size[0], height: size[1] },
    });
    await page.setContent(html);
    // A string, since scripts are type-checked without the DOM library.
    await page.evaluate('document.fonts.ready.then(() => undefined)');
    await page.screenshot({
      path: join(publicDir, file),
      omitBackground: true,
    });
    await page.close();
    console.log(`site-images: wrote public/${file}`);
  }
} finally {
  await browser.close();
}
