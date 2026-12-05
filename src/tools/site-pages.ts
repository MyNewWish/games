import { strings } from '../strings.ts';
import { gameUrl, siteImagePath, type GameListing } from './site.ts';

/** One HTML file the build writes, and the tags that go in its `<head>`. */
export type SitePage = { readonly file: string; readonly head: string };

type PageMeta = {
  readonly title: string;
  readonly description: string;
  /** Omitted for pages search engines should skip. */
  readonly share?: {
    /** Absolute URL on the main domain. */
    readonly url: string;
    /** Absolute URL of the image link previews show. */
    readonly image: string;
  };
};

const escapeHtml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

function headFor({ title, description, share }: PageMeta): string {
  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
  ];
  if (share === undefined) {
    tags.push('<meta name="robots" content="noindex" />');
  } else {
    const { url, image } = share;
    const site = escapeHtml(strings.brand);
    tags.push(
      `<link rel="canonical" href="${escapeHtml(url)}" />`,
      '<meta property="og:type" content="website" />',
      `<meta property="og:site_name" content="${site}" />`,
      `<meta property="og:title" content="${escapeHtml(title)}" />`,
      `<meta property="og:description" content="${escapeHtml(description)}" />`,
      `<meta property="og:url" content="${escapeHtml(url)}" />`,
      `<meta property="og:image" content="${escapeHtml(image)}" />`,
      '<meta name="twitter:card" content="summary_large_image" />',
      `<meta name="twitter:image" content="${escapeHtml(image)}" />`,
    );
  }
  return tags.join('\n    ');
}

/** A game for `sitePages`: its listing plus its built poster's path from the site root. */
export type PageGame = Pick<GameListing, 'id' | 'title' | 'description'> & {
  /** E.g. `assets/poster-Ab12.webp`; becomes the game page's share image. */
  readonly posterPath: string;
};

/**
 * Every page the build writes: the store, one per game (so deep links load and
 * search engines see each game's own title and description) and the 404 page.
 * Canonical and share-image URLs always use `siteOrigin`, whatever base path
 * the build serves.
 */
export function sitePages(
  games: readonly PageGame[],
  siteOrigin: string,
): SitePage[] {
  const origin = siteOrigin.replace(/\/+$/, '');
  return [
    {
      file: 'index.html',
      head: headFor({
        title: strings.documentTitle(strings.storeTitle),
        description: strings.siteDescription,
        share: { url: `${origin}/`, image: `${origin}/${siteImagePath}` },
      }),
    },
    ...games.map((game) => ({
      file: `${game.id}/index.html`,
      head: headFor({
        title: strings.documentTitle(game.title),
        description: game.description,
        share: {
          url: gameUrl(origin, game.id),
          image: `${origin}/${game.posterPath}`,
        },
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
