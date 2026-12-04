import { useSyncExternalStore } from 'react';
import type { GameManifest } from '../platform';

/**
 * Filler inventory: while Sit Cat (our small test game) is the only game, the
 * unfiltered store grid repeats its card to fill about three screen-heights,
 * so scrolling and layout can be tried on phones and desktops. It stops as
 * soon as any other game is registered.
 */
const FILLER_GAME_ID = 'sit-cat';

const SCREENS_TO_FILL = 3;

/**
 * Grid layout per breakpoint, mirroring the store page's Tailwind classes:
 * columns, page gutter (each side), gap between cards, and the height of a
 * card's text block under its 4:3 preview.
 */
const layouts = [
  { minWidth: 1024, columns: 4, gutter: 48, gap: 20, text: 120 },
  { minWidth: 640, columns: 3, gutter: 32, gap: 16, text: 120 },
  { minWidth: 0, columns: 2, gutter: 16, gap: 12, text: 112 },
] as const;

const MAX_PAGE_WIDTH = 1280;

/** How many cards fill about three screens at this viewport size. */
function fillerCardCount(width: number, height: number): number {
  const layout = layouts.find((l) => width >= l.minWidth) ?? layouts[2];
  const content = Math.min(width, MAX_PAGE_WIDTH) - 2 * layout.gutter;
  const card = (content - layout.gap * (layout.columns - 1)) / layout.columns;
  const row = (card * 3) / 4 + layout.text + layout.gap;
  const rows = Math.max(1, Math.ceil((SCREENS_TO_FILL * height) / row));
  return rows * layout.columns;
}

/** Whether the store should show filler cards for this catalogue. */
export function wantsFiller(games: readonly GameManifest[]): boolean {
  return games.length === 1 && games[0]?.id === FILLER_GAME_ID;
}

function subscribeResize(onChange: () => void): () => void {
  window.addEventListener('resize', onChange);
  return () => {
    window.removeEventListener('resize', onChange);
  };
}

/** The filler card count for the current window, updated on resize. */
export function useFillerCardCount(): number {
  return useSyncExternalStore(subscribeResize, () =>
    fillerCardCount(window.innerWidth, window.innerHeight),
  );
}
