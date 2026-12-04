/**
 * Drives a game while `pnpm record-preview <id>` films its store preview.
 * Points are fractions of the game area (0–1), so scripts work at any size.
 */
export interface PreviewDriver {
  /** Presses and releases a key (`KeyboardEvent.key`, e.g. `' '`, `ArrowUp`). */
  press(key: string): Promise<void>;
  /** Clicks at a point in the game area. */
  tap(x: number, y: number): Promise<void>;
  /** Drags from one point to another, like a swipe. */
  drag(
    from: readonly [number, number],
    to: readonly [number, number],
  ): Promise<void>;
  wait(ms: number): Promise<void>;
  /** Uses the game area as it looks right now as the poster still. */
  poster(): Promise<void>;
}

/**
 * What a game's `preview-script.ts` exports as `previewScript`. The clip is
 * everything that happens while it runs, so aim for 3–6 s and end where the
 * game started, so the loop is seamless. Call `driver.poster()` once.
 */
export type PreviewScript = (driver: PreviewDriver) => Promise<void>;
