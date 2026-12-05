/**
 * Public API of the game platform. Games may import only from this module
 * (enforced by the `local/game-boundaries` lint rule). The store runs games
 * through `./host` instead.
 */
export type {
  GameContext,
  GameControls,
  GameCredit,
  GameInstance,
  GameManifest,
  GameModule,
  GameOrientation,
  GamePreview,
  GameSound,
  GameStorage,
  InputKit,
  JsonValue,
  PointerButton,
  PointerHandlers,
  PointerKind,
  PointerPoint,
  SoundEffect,
  SoundFile,
  SoundNote,
  SoundWave,
  StorageSchema,
  SwipeDirection,
} from './game-contract';
export { gameOrientations } from './game-contract';
export type { PreviewDriver, PreviewScript } from './preview-contract';
