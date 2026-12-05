/**
 * What the store uses to run games: storage, input and sound set-up for the play
 * page. Not for games — they import only `src/platform` (index.ts).
 */
export {
  clearGameData,
  createGameStorage,
  PLATFORM_PREFIX,
} from './game-storage';
export { createInputKit } from './input-kit';
export {
  browserAudio,
  createSoundEngine,
  MUTED_KEY,
  type AudioBackend,
  type AudioFactory,
  type SoundEngine,
} from './sound-engine';
export {
  browserStorage,
  createSafeStorage,
  type SafeStorage,
  type StorageBackend,
} from './safe-storage';
