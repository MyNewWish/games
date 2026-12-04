/**
 * Public API of the game platform. Games may import only from this module
 * (enforced by the `local/game-boundaries` lint rule). Storage and the input
 * kit are added here by later tickets.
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
} from './game-contract';
export { gameOrientations } from './game-contract';
