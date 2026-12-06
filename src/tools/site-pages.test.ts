import { describe, expect, it } from 'vitest';
import { sitePages } from './site-pages';

const origin = 'https://games.mynewwish.com';

const game2048 = {
  id: '2048',
  title: '2048',
  description: 'Slide the tiles and join equal numbers to reach the 2048 tile.',
  posterPath: 'assets/poster-Ab12.webp',
};

/** Parses a page's head HTML the way a browser (or a crawler) would. */
function headOf(file: string, games = [game2048], siteOrigin = origin) {
  const page = sitePages(games, siteOrigin).find((p) => p.file === file);
  if (!page) throw new Error(`no page ${file}`);
  const doc = new DOMParser().parseFromString(
    `<!doctype html><html><head>${page.head}</head></html>`,
    'text/html',
  );
  const meta = (attr: string, key: string) =>
    doc.head.querySelector(`meta[${attr}="${key}"]`)?.getAttribute('content');
  return {
    title: doc.title,
    description: meta('name', 'description'),
    canonical: doc.head
      .querySelector('link[rel="canonical"]')
      ?.getAttribute('href'),
    robots: meta('name', 'robots'),
    ogTitle: meta('property', 'og:title'),
    ogDescription: meta('property', 'og:description'),
    ogUrl: meta('property', 'og:url'),
    ogType: meta('property', 'og:type'),
    ogSiteName: meta('property', 'og:site_name'),
    twitterCard: meta('name', 'twitter:card'),
    ogImage: meta('property', 'og:image'),
    twitterImage: meta('name', 'twitter:image'),
  };
}

describe('sitePages', () => {
  it('builds one page for the store, one per game and the 404 page', () => {
    const files = sitePages(
      [
        game2048,
        {
          id: 'sit-cat',
          title: 'Sit Cat',
          description: 'Pet.',
          posterPath: 'p.webp',
        },
      ],
      origin,
    ).map((p) => p.file);

    expect(files).toEqual([
      'index.html',
      '2048/index.html',
      'sit-cat/index.html',
      '404.html',
    ]);
  });

  it('describes the store with the site title and a canonical root URL', () => {
    expect(headOf('index.html')).toEqual({
      title: 'Games · mynewwish games',
      description:
        'Free, ad-free single-player games that run in your browser.',
      canonical: 'https://games.mynewwish.com/',
      robots: undefined,
      ogTitle: 'Games · mynewwish games',
      ogDescription:
        'Free, ad-free single-player games that run in your browser.',
      ogUrl: 'https://games.mynewwish.com/',
      ogType: 'website',
      ogSiteName: 'mynewwish games',
      twitterCard: 'summary_large_image',
      ogImage: 'https://games.mynewwish.com/share.png',
      twitterImage: 'https://games.mynewwish.com/share.png',
    });
  });

  it("describes a game page with the game's title, description and URL", () => {
    expect(headOf('2048/index.html')).toEqual({
      title: '2048 · mynewwish games',
      description:
        'Slide the tiles and join equal numbers to reach the 2048 tile.',
      canonical: 'https://games.mynewwish.com/2048/',
      robots: undefined,
      ogTitle: '2048 · mynewwish games',
      ogDescription:
        'Slide the tiles and join equal numbers to reach the 2048 tile.',
      ogUrl: 'https://games.mynewwish.com/2048/',
      ogType: 'website',
      ogSiteName: 'mynewwish games',
      twitterCard: 'summary_large_image',
      ogImage: 'https://games.mynewwish.com/assets/poster-Ab12.webp',
      twitterImage: 'https://games.mynewwish.com/assets/poster-Ab12.webp',
    });
  });

  it('keeps the 404 page out of search results', () => {
    const head = headOf('404.html');

    expect(head.title).toBe('Game not found · mynewwish games');
    expect(head.robots).toBe('noindex');
    expect(head.canonical).toBeUndefined();
  });

  it('points canonical URLs at the main domain even when given a trailing slash', () => {
    expect(
      headOf('2048/index.html', [game2048], 'https://games.mynewwish.com/')
        .canonical,
    ).toBe('https://games.mynewwish.com/2048/');
  });

  it('escapes text and URLs so they cannot break the HTML', () => {
    const tricky = {
      id: 'a&b',
      title: 'Tom & "Jerry" <3',
      description: 'Cats > mice & "dogs"',
      posterPath: 'assets/a&b.webp',
    };

    const head = headOf('a&b/index.html', [tricky]);

    expect(head.title).toBe('Tom & "Jerry" <3 · mynewwish games');
    expect(head.description).toBe('Cats > mice & "dogs"');
    expect(head.canonical).toBe('https://games.mynewwish.com/a%26b/');
    expect(head.ogImage).toBe('https://games.mynewwish.com/assets/a&b.webp');
  });
});
