/**
 * What the store uses to run games: storage and input set-up for the play
 * page. Not for games — they import only `src/platform` (index.ts).
 */
export {
  clearGameData,
  createGameStorage,
  PLATFORM_PREFIX,
} from './game-storage';
export { createInputKit } from './input-kit';
export {
  browserStorage,
  createSafeStorage,
  type SafeStorage,
  type StorageBackend,
} from './safe-storage';
