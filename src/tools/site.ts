/** The main domain: canonical, share and README links all point here, even from the mirror. */
export const siteOrigin = 'https://games.mynewwish.com';

/** The store's 1200×630 share image, from the site root (made by `pnpm site-images`, kept in `public/`). */
export const siteImagePath = 'share.png';

/** The manifest fields that pages and the README describe a game with (no browser-only parts). */
export interface GameListing {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly credit: {
    readonly author: string;
    readonly sourceUrl: string;
    readonly license: string;
  };
}

/** Where a game is played on the main domain, e.g. `https://games.mynewwish.com/2048/`. */
export const gameUrl = (origin: string, id: string) =>
  `${origin.replace(/\/+$/, '')}/${encodeURIComponent(id)}/`;
