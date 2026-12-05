import { strings } from '../strings.ts';
import { gameUrl, type GameListing } from './site.ts';

/** One HTML file the build writes, and the tags that go in its `<head>`. */
export type SitePage = { readonly file: string; readonly head: string };

type PageMeta = {
  readonly title: string;
  readonly description: string;
  /** Absolute URL on the main domain; omitted for pages search engines should skip. */
  readonly url?: string;
};

const escapeHtml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

function headFor({ title, description, url }: PageMeta): string {
  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
  ];
  if (url === undefined) {
    tags.push('<meta name="robots" content="noindex" />');
  } else {
    const site = escapeHtml(strings.brand);
    tags.push(
      `<link rel="canonical" href="${escapeHtml(url)}" />`,
      '<meta property="og:type" content="website" />',
      `<meta property="og:site_name" content="${site}" />`,
      `<meta property="og:title" content="${escapeHtml(title)}" />`,
      `<meta property="og:description" content="${escapeHtml(description)}" />`,
      `<meta property="og:url" content="${escapeHtml(url)}" />`,
      '<meta name="twitter:card" content="summary" />',
    );
  }
  return tags.join('\n    ');
}

/**
 * Every page the build writes: the store, one per game (so deep links load and
 * search engines see each game's own title and description) and the 404 page.
 * Canonical URLs always use `siteOrigin`, whatever base path the build serves.
 */
export function sitePages(
  games: readonly Pick<GameListing, 'id' | 'title' | 'description'>[],
  siteOrigin: string,
): SitePage[] {
  return [
    {
      file: 'index.html',
      head: headFor({
        title: strings.documentTitle(strings.storeTitle),
        description: strings.siteDescription,
        url: `${siteOrigin.replace(/\/+$/, '')}/`,
      }),
    },
    ...games.map((game) => ({
      file: `${game.id}/index.html`,
      head: headFor({
        title: strings.documentTitle(game.title),
        description: game.description,
        url: gameUrl(siteOrigin, game.id),
      }),
    })),
    {
      file: '404.html',
      head: headFor({
        title: strings.documentTitle(strings.gameNotFound),
        description: strings.siteDescription,
      }),
    },
  ];
}
