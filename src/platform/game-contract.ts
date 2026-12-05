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

/** A value that survives `JSON.stringify` → `JSON.parse` unchanged. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

/**
 * A game's saved progress: JSON values kept in this browser only, namespaced
 * to the game. Never throws; if the browser blocks storage, values last only
 * until the page is closed.
 */
export interface GameStorage {
  /** The saved value, or `undefined` if there is none. Validate it before use. */
  get(key: string): unknown;
  set(key: string, value: JsonValue): void;
  remove(key: string): void;
  /** Removes every value this game saved. */
  clear(): void;
}

/**
 * Describes the shape of a game's saved data. Bump `version` when it changes.
 * On a mismatch the platform calls `migrate` with everything saved under the
 * old version (`fromVersion` is 0 for data saved with no version); return the
 * new values, or `undefined` to discard them. Without `migrate`, old data is
 * discarded.
 */
export interface StorageSchema {
  readonly version: number;
  migrate?(
    saved: Readonly<Record<string, unknown>>,
    fromVersion: number,
  ): Readonly<Record<string, JsonValue>> | undefined;
}

export type SwipeDirection = 'up' | 'down' | 'left' | 'right';

export type PointerKind = 'mouse' | 'touch' | 'pen';

/** Which button pressed: touches and pen tips are `primary`. */
export type PointerButton = 'primary' | 'middle' | 'secondary';

/** Where a pointer is, relative to the element being listened on. */
export interface PointerPoint {
  readonly x: number;
  readonly y: number;
  /** Games should treat every kind the same. */
  readonly kind: PointerKind;
  /**
   * The button that went down, also reported on its `move` and `up`. Useful
   * for a right-click action, as long as touch and keys can do it too.
   */
  readonly button: PointerButton;
}

export interface PointerHandlers {
  down?(point: PointerPoint): void;
  move?(point: PointerPoint): void;
  up?(point: PointerPoint): void;
}

/**
 * Optional input helpers so every game handles touch, keyboard and mouse the
 * same way. Each method returns a function that removes its listeners; the
 * platform also removes them all when the game unmounts.
 */
export interface InputKit {
  /**
   * Calls `handler` with the direction of each swipe (touch or mouse drag) on
   * `target`. Moves shorter than `minDistance` px (default 30) are ignored.
   */
  onSwipe(
    target: HTMLElement,
    handler: (direction: SwipeDirection) => void,
    options?: { readonly minDistance?: number },
  ): () => void;
  /**
   * Maps keys to game actions. A key matches by its character
   * (`KeyboardEvent.key`, letters case-insensitive, `' '` for Space), or
   * else by its position (`KeyboardEvent.code`, e.g. `Digit1`, whatever the
   * layout or Shift gives). Mapped keys don't scroll the page. Keys the play
   * page's own controls need (typing, Space/Enter on any button, including
   * the game's own, anything in an open panel) are not passed to the game.
   * `release` hears mapped keys being let go, for actions held down.
   */
  onKeys<Action extends string>(
    keyMap: Readonly<Record<string, Action>>,
    handler: (action: Action, event: KeyboardEvent) => void,
    options?: {
      readonly release?: (action: Action, event: KeyboardEvent) => void;
    },
  ): () => void;
  /**
   * Mouse, touch and pen presses on `target`, all reported the same way. A
   * press the browser cancels is reported as `up`. With `blockContextMenu`,
   * the browser's context menu (right-click, or a long touch on some
   * phones) stays closed on `target`, for games that use the right button.
   */
  onPointer(
    target: HTMLElement,
    handlers: PointerHandlers,
    options?: { readonly blockContextMenu?: boolean },
  ): () => void;
}

export type SoundWave = 'sine' | 'square' | 'sawtooth' | 'triangle' | 'noise';

/**
 * One note of a sound effect synthesized in code. Times are in seconds.
 * Out-of-range values are clamped; a bad note is skipped, never thrown.
 */
export interface SoundNote {
  /** Pitch in Hz at the start (default 440). Ignored for `noise`. */
  readonly frequency?: number;
  /** Pitch in Hz at the end; the note slides there. Ignored for `noise`. */
  readonly endFrequency?: number;
  readonly duration: number;
  /** Default `sine`. */
  readonly wave?: SoundWave;
  /** 0–1, default 1. The platform's master volume sits on top. */
  readonly volume?: number;
  /** Seconds after `play` to start, for sequences (default 0). */
  readonly delay?: number;
  /** Cuts frequencies above this many Hz, for softer sounds. */
  readonly lowpass?: number;
}

/**
 * A self-hosted audio file in a sound effect: a URL the game gets by
 * importing the file (`import meow from './sounds/meow.mp3'`), so Vite bundles
 * it with the site. Plays to its end. Only files from this site play; other
 * origins are refused.
 */
export interface SoundFile {
  readonly file: string;
  /** 0–1, default 1. */
  readonly volume?: number;
  /** Seconds after `play` to start (default 0). */
  readonly delay?: number;
}

/**
 * A short sound effect: notes and sound files played together (use `delay`
 * to sequence them).
 */
export type SoundEffect = readonly (SoundNote | SoundFile)[];

/**
 * A game's sound. The platform owns the audio: one shared engine and the
 * site-wide mute in the play bar. `play` does nothing while muted, while the
 * tab is hidden or after the game unmounts, so games never check any of that.
 * Browsers keep audio silent until the player's first tap or key press.
 */
export interface GameSound {
  play(effect: SoundEffect): void;
  /**
   * Fetches and decodes the effect's sound files now, so the first `play`
   * doesn't wait. Optional: `play` loads files it hasn't seen, but skips a
   * file that takes too long to arrive rather than play it late.
   */
  preload(effect: SoundEffect): void;
}

/** Services the platform hands a game when it mounts. */
export interface GameContext {
  readonly gameId: string;
  readonly storage: GameStorage;
  readonly input: InputKit;
  readonly sound: GameSound;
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
  /** The saved-data version; defaults to `{ version: 1 }`. */
  readonly storage?: StorageSchema;
}

/**
 * Each game folder exports one of these as `manifest` from `manifest.ts`.
 * `id` must equal the folder name; it is also the URL slug (`/<id>/` under the site's base path).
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
