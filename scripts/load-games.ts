import { createServer } from 'vite';
import type { GameListing } from '../src/tools/site.ts';

/**
 * Loads the validated game registry in Node (via Vite's SSR loader, so asset
 * imports and `import.meta.glob` work), for build steps and scripts.
 */
export async function loadGames(root: string): Promise<readonly GameListing[]> {
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  try {
    const registry = (await server.ssrLoadModule('/src/store/registry.ts')) as {
      games: readonly GameListing[];
    };
    return registry.games;
  } finally {
    await server.close();
  }
}
