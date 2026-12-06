import type { Difficulty } from './rules.ts';

/**
 * Solved and dropped puzzles for one difficulty. A type alias, not an
 * interface, so game storage accepts it as JSON.
 */
export type DifficultyStats = {
  readonly solved: number;
  readonly dropped: number;
};

/** Solved and dropped counts per difficulty. Plain JSON, for game storage. */
export type Stats = Readonly<Record<Difficulty, DifficultyStats>>;

const difficulties: readonly Difficulty[] = ['easy', 'medium', 'hard'];

export function emptyStats(): Stats {
  return {
    easy: { solved: 0, dropped: 0 },
    medium: { solved: 0, dropped: 0 },
    hard: { solved: 0, dropped: 0 },
  };
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null;

/** Reads stored stats; anything missing or damaged counts as zero. */
export function readStats(saved: unknown): Stats {
  const fields = isRecord(saved) ? saved : {};
  const read = (level: Difficulty): DifficultyStats => {
    const entry = fields[level];
    const counts = isRecord(entry) ? entry : {};
    return {
      solved: isCount(counts.solved) ? counts.solved : 0,
      dropped: isCount(counts.dropped) ? counts.dropped : 0,
    };
  };
  return { easy: read('easy'), medium: read('medium'), hard: read('hard') };
}

/**
 * A celebration: total solved (all difficulties) reached a multiple of 5.
 * Every multiple of 25 is a big one.
 */
export interface Milestone {
  readonly solved: number;
  readonly kind: 'normal' | 'big';
}

export interface SolveResult {
  readonly stats: Stats;
  /** Set when this solve reached a milestone. */
  readonly milestone?: Milestone;
}

/** Puzzles solved across every difficulty. */
export function totalSolved(stats: Stats): number {
  return difficulties.reduce((sum, level) => sum + stats[level].solved, 0);
}

/** Counts a solved puzzle and reports the milestone it reached, if any. */
export function recordSolve(stats: Stats, difficulty: Difficulty): SolveResult {
  const entry = stats[difficulty];
  const next = {
    ...stats,
    [difficulty]: { ...entry, solved: entry.solved + 1 },
  };
  const solved = totalSolved(next);
  if (solved % 5 !== 0) return { stats: next };
  return {
    stats: next,
    milestone: { solved, kind: solved % 25 === 0 ? 'big' : 'normal' },
  };
}

/**
 * Counts a puzzle the player gave up on (replaced with a new one). It counts
 * only if the player made at least one move in it.
 */
export function recordDrop(
  stats: Stats,
  difficulty: Difficulty,
  hasMove: boolean,
): Stats {
  if (!hasMove) return stats;
  const entry = stats[difficulty];
  return { ...stats, [difficulty]: { ...entry, dropped: entry.dropped + 1 } };
}
