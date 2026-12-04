import { vi } from 'vitest';
import type {
  GameContext,
  GameManifest,
  GameModule,
  GameOrientation,
  GamePreview,
  StorageSchema,
} from '../platform';

interface FakeGameOptions {
  preview?: GamePreview;
  loadFails?: boolean;
  tags?: readonly string[];
  description?: string;
  orientation?: GameOrientation;
  storage?: StorageSchema;
  /** Runs inside `mount`, after the "is running" text is written. */
  onMount?: (container: HTMLElement, ctx: GameContext) => void;
}

/**
 * A fake game for app-level tests. Mounting writes "<title> is running" into
 * the container; `instance` exposes spies for unmount/restart/pause/resume.
 */
export function fakeGame(
  id: string,
  title: string,
  options: FakeGameOptions = {},
) {
  const instance = {
    unmount: vi.fn(),
    restart: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
  };
  const mount = vi.fn<GameModule['mount']>((container, ctx) => {
    container.textContent = `${title} is running`;
    options.onMount?.(container, ctx);
    return instance;
  });
  const module: GameModule = options.storage
    ? { mount, storage: options.storage }
    : { mount };
  const manifest: GameManifest = {
    id,
    title,
    description: options.description ?? `${title} description.`,
    tags: options.tags ?? ['Puzzle'],
    preview: options.preview ?? { poster: `/posters/${id}.png` },
    credit: {
      author: `${title} Author`,
      sourceUrl: `https://example.com/${id}`,
      license: 'MIT',
    },
    controls: {
      touch: `Tap ${title}.`,
      keyboard: `Arrows move in ${title}.`,
      mouse: `Click ${title}.`,
    },
    orientation: options.orientation ?? 'any',
    load: () =>
      options.loadFails
        ? Promise.reject(new Error('boom'))
        : Promise.resolve(module),
  };
  return { manifest, mount, instance };
}

/** The context the last `mount` call received. */
export function lastContext(game: ReturnType<typeof fakeGame>): GameContext {
  const ctx = game.mount.mock.calls.at(-1)?.[1];
  if (!ctx) throw new Error(`${game.manifest.title} was never mounted`);
  return ctx;
}
