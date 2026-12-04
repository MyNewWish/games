import type { GameManifest } from '../platform';
import { PLATFORM_PREFIX, type SafeStorage } from '../platform/host';

const KEY = `${PLATFORM_PREFIX}recently-played`;
const LIMIT = 12;

interface Play {
  readonly id: string;
  readonly playedAt: number;
}

const isPlay = (value: unknown): value is Play =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Play).id === 'string' &&
  typeof (value as Play).playedAt === 'number';

function readPlays(store: SafeStorage): Play[] {
  try {
    const saved: unknown = JSON.parse(store.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter(isPlay) : [];
  } catch {
    return [];
  }
}

/** Moves a game to the front of the recently played list. */
export function recordPlay(store: SafeStorage, id: string): void {
  const plays = [
    { id, playedAt: Date.now() },
    ...readPlays(store).filter((play) => play.id !== id),
  ].slice(0, LIMIT);
  store.setItem(KEY, JSON.stringify(plays));
}

/** Played games still in the store, most recent first. */
export function recentlyPlayed(
  store: SafeStorage,
  games: readonly GameManifest[],
): { game: GameManifest; playedAt: number }[] {
  return readPlays(store).flatMap((play) => {
    const game = games.find((g) => g.id === play.id);
    return game ? [{ game, playedAt: play.playedAt }] : [];
  });
}

/** Whole calendar days between `time` and now, in the player's time zone. */
export function daysAgo(time: number): number {
  const startOfDay = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const DAY = 24 * 60 * 60 * 1000;
  return Math.round(
    (startOfDay(new Date()) - startOfDay(new Date(time))) / DAY,
  );
}
