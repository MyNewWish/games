import { vi } from 'vitest';
import type { GameManifest, GameModule, GamePreview } from '../platform';

/**
 * A fake game for app-level tests. Mounting writes "<title> is running" into
 * the container; `instance` exposes spies for unmount/restart.
 */
export function fakeGame(
  id: string,
  title: string,
  options: { preview?: GamePreview; loadFails?: boolean } = {},
) {
  const instance = { unmount: vi.fn(), restart: vi.fn() };
  const mount = vi.fn<GameModule['mount']>((container) => {
    container.textContent = `${title} is running`;
    return instance;
  });
  const manifest: GameManifest = {
    id,
    title,
    description: `${title} description.`,
    tags: ['Puzzle'],
    preview: options.preview ?? { poster: `/posters/${id}.png` },
    credit: {
      author: 'Test Author',
      sourceUrl: 'https://example.com',
      license: 'MIT',
    },
    controls: { touch: 'Tap.', keyboard: 'Arrows.', mouse: 'Click.' },
    orientation: 'any',
    load: () =>
      options.loadFails
        ? Promise.reject(new Error('boom'))
        : Promise.resolve({ mount }),
  };
  return { manifest, mount, instance };
}
