import { createServer } from 'vite';
import type { GameListing } from '../src/tools/site.ts';

/** A game as the build sees it: its listing plus the poster's source URL (e.g. `/src/games/<id>/preview/poster.webp`). */
export type LoadedGame = GameListing & {
  readonly preview: { readonly poster: string };
};

/**
 * Loads the validated game registry in Node (via Vite's SSR loader, so asset
 * imports and `import.meta.glob` work), for build steps and scripts.
 */
export async function loadGames(root: string): Promise<readonly LoadedGame[]> {
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  try {
    const registry = (await server.ssrLoadModule('/src/store/registry.ts')) as {
      games: readonly LoadedGame[];
    };
    return registry.games;
  } finally {
    await server.close();
  }
}
