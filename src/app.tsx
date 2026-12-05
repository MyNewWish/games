import { useEffect, useState } from 'react';
import type { GameManifest } from './platform';
import {
  browserAudio,
  browserStorage,
  createSafeStorage,
  createSoundEngine,
  type AudioFactory,
  type StorageBackend,
} from './platform/host';
import { strings } from './strings';
import { NotFoundPage } from './store/not-found-page';
import { PlayPage } from './store/play-page';
import { games as registeredGames } from './store/registry';
import { useRoute } from './store/router';
import { StorePage } from './store/store-page';

export function App({
  games = registeredGames,
  storage: backend,
  audio = browserAudio,
}: {
  games?: readonly GameManifest[];
  /** Where progress is saved; defaults to `localStorage`. */
  storage?: StorageBackend;
  /** Where game sound plays; defaults to the browser's `AudioContext`. */
  audio?: AudioFactory;
}) {
  const [storage] = useState(() =>
    createSafeStorage(backend ?? browserStorage()),
  );
  // One engine for the page's lifetime, so every game shares one audio context.
  const [sound] = useState(() => createSoundEngine(storage, audio));
  const route = useRoute();
  const game =
    route.page === 'game' ? games.find((g) => g.id === route.id) : undefined;
  const pageTitle =
    route.page === 'store'
      ? strings.storeTitle
      : (game?.title ?? strings.gameNotFound);

  useEffect(() => {
    document.title = strings.documentTitle(pageTitle);
  }, [pageTitle]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.page, game]);

  if (route.page === 'store')
    return <StorePage games={games} storage={storage} />;
  if (!game) return <NotFoundPage />;
  return <PlayPage key={game.id} game={game} storage={storage} sound={sound} />;
}
