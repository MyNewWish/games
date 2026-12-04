/** Who made the original game, where its source lives, and its license. */
export interface GameCredit {
  readonly author: string;
  readonly sourceUrl: string;
  readonly license: string;
}

/** How to play with each input method. Every game must support all three. */
export interface GameControls {
  readonly touch: string;
  readonly keyboard: string;
  readonly mouse: string;
}

export type GameOrientation = 'any' | 'portrait' | 'landscape';

export const gameOrientations: readonly GameOrientation[] = [
  'any',
  'portrait',
  'landscape',
];

/**
 * What the store card shows: a still poster (required) and, optionally, a
 * short silent looping gameplay clip (3–6 s, ~300 KB or less, 4:3).
 */
export interface GamePreview {
  readonly poster: string;
  readonly video?: { readonly webm: string; readonly mp4?: string };
}

/** Services the platform hands a game when it mounts. Grows with later tickets. */
export interface GameContext {
  readonly gameId: string;
}

/** A running game. The play page calls these; pause/resume are optional. */
export interface GameInstance {
  unmount(): void;
  restart(): void;
  pause?(): void;
  resume?(): void;
}

/** What a game's lazily loaded module exports. */
export interface GameModule {
  mount(container: HTMLElement, ctx: GameContext): GameInstance;
}

/**
 * Each game folder exports one of these as `manifest` from `manifest.ts`.
 * `id` must equal the folder name; it is also the URL slug (`/games/<id>/`).
 */
export interface GameManifest {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly preview: GamePreview;
  readonly credit: GameCredit;
  readonly controls: GameControls;
  readonly orientation: GameOrientation;
  readonly load: () => Promise<GameModule>;
}
