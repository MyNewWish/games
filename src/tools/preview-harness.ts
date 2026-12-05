/**
 * Recording harness for `pnpm record-preview <id>` (scripts/record-preview.ts).
 * Mounts one game full-window, with fresh in-memory storage and no store
 * chrome, so the clip shows only the game. Never part of the built site.
 */
import type { GameModule } from '../platform';
import {
  createGameStorage,
  createInputKit,
  createSafeStorage,
  createSoundEngine,
} from '../platform/host';
import '../index.css';

const modules = import.meta.glob<GameModule>('../games/*/game.ts');

declare global {
  interface Window {
    /** Set once the game has mounted, or to an error message if it can't. */
    previewHarness?: { ready: true } | { error: string };
  }
}

/**
 * Seeded stand-in for `Math.random` (mulberry32), so every recording of a
 * game makes the same random choices. `?seed=<n>` picks another sequence.
 */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function start() {
  const params = new URLSearchParams(window.location.search);
  Math.random = seededRandom(Number(params.get('seed') ?? '1'));
  const id = params.get('game') ?? '';
  const load = modules[`../games/${id}/game.ts`];
  if (!load) throw new Error(`No src/games/${id}/game.ts`);
  const module = await load();
  const container = document.getElementById('game');
  if (!container) throw new Error('Harness page has no #game element');
  const storage = createSafeStorage();
  module.mount(container, {
    gameId: id,
    storage: createGameStorage(storage, id, module.storage),
    input: createInputKit(container).kit,
    // Store clips are silent.
    sound: createSoundEngine(storage, () => undefined).channel().sound,
  });
  container.focus({ preventScroll: true });
}

start().then(
  () => {
    window.previewHarness = { ready: true };
  },
  (error: unknown) => {
    window.previewHarness = { error: String(error) };
  },
);
