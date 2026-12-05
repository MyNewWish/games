import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../app';
import type { GameManifest } from '../platform';
import type { AudioFactory, StorageBackend } from '../platform/host';
import { memoryStorage } from './memory-storage';

/** Opens the app at `path` (default: the store). */
export function openAt(path: string) {
  window.history.pushState(null, '', path);
}

/** Renders the whole app with fake games and in-memory storage, like a user would see it. */
export function renderApp(
  games: readonly GameManifest[],
  options: {
    path?: string;
    storage?: StorageBackend;
    audio?: AudioFactory;
  } = {},
) {
  openAt(options.path ?? '/games/');
  const memory = memoryStorage();
  const storage = options.storage ?? memory.backend;
  const user = userEvent.setup();
  const view = render(
    options.audio ? (
      <App games={games} storage={storage} audio={options.audio} />
    ) : (
      <App games={games} storage={storage} />
    ),
  );
  return { user, storage, items: memory.items, ...view };
}
