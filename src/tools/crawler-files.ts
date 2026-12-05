import { gameUrl, type GameListing } from './site.ts';

/** A text file the build writes next to the pages. */
export type CrawlerFile = { readonly file: string; readonly content: string };

const escapeXml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

/**
 * `sitemap.xml` (the store and every game, as absolute main-domain URLs) and
 * `robots.txt` (allow everything, point at the sitemap). Built from the game
 * registry, so a new game folder is listed with no manual step. The mirror's
 * robots.txt lives outside this repo; it relies on canonical tags instead.
 */
export function crawlerFiles(
  games: readonly Pick<GameListing, 'id'>[],
  siteOrigin: string,
): CrawlerFile[] {
  const origin = siteOrigin.replace(/\/+$/, '');
  const urls = [`${origin}/`, ...games.map((game) => gameUrl(origin, game.id))];
  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((url) => `  <url><loc>${escapeXml(url)}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');
  const robots = [
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
  return [
    { file: 'sitemap.xml', content: sitemap },
    { file: 'robots.txt', content: robots },
  ];
}
