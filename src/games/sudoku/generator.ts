import { grade, type Tier } from './grader.ts';
import { bitCount, candidatesAt, digitOf, type Grid } from './grid.ts';
import { countSolutions } from './solver.ts';

/** A number in [0, 1), like `Math.random`; inject a seeded one for repeatable puzzles. */
export type Random = () => number;

/** A generated puzzle: its clues (0 for an empty cell) and its one solution. */
export interface Puzzle {
  readonly givens: Grid;
  readonly solution: Grid;
}

/** How many clues a puzzle of each difficulty keeps (inclusive). */
export const clueRange: Readonly<
  Record<Tier, { readonly min: number; readonly max: number }>
> = {
  easy: { min: 36, max: 45 },
  medium: { min: 28, max: 35 },
  hard: { min: 22, max: 30 },
};

const tierRank: Readonly<Record<Tier, number>> = {
  easy: 0,
  medium: 1,
  hard: 2,
};

/**
 * Generates a puzzle with exactly one solution that the grader rates
 * `difficulty`: a random full grid, then clues removed in symmetric pairs
 * while the solution stays unique and the puzzle no harder than asked,
 * retrying with a new grid until the grade and clue count fit.
 */
export function generate(
  difficulty: Tier,
  random: Random = Math.random,
): Puzzle {
  const { min, max } = clueRange[difficulty];
  for (;;) {
    const solution = fullGrid(random);
    const target = min + Math.floor(random() * (max - min + 1));
    const givens = removeClues(solution, difficulty, target, random);
    const count = givens.filter((digit) => digit !== 0).length;
    if (count >= min && count <= max && grade(givens) === difficulty) {
      return { givens, solution };
    }
  }
}

/** A random complete, valid grid. */
function fullGrid(random: Random): Grid {
  const cells = Array.from({ length: 81 }, () => 0);
  if (!fill(cells, random)) throw new Error('Sudoku: no full grid found');
  return cells;
}

/** Fills the emptiest cell first, trying its digits in random order. */
function fill(cells: number[], random: Random): boolean {
  let best = -1;
  let bestMask = 0;
  let bestCount = 10;
  for (let index = 0; index < 81; index++) {
    if (cells[index] !== 0) continue;
    const mask = candidatesAt(cells, index);
    const count = bitCount(mask);
    if (count < bestCount) {
      best = index;
      bestMask = mask;
      bestCount = count;
    }
  }
  if (best === -1) return true;
  const digits: number[] = [];
  for (let rest = bestMask; rest !== 0; rest &= rest - 1) {
    digits.push(digitOf(rest & -rest));
  }
  for (const digit of shuffle(digits, random)) {
    cells[best] = digit;
    if (fill(cells, random)) return true;
  }
  cells[best] = 0;
  return false;
}

/**
 * Empties cells in symmetric pairs (a cell and its mirror through the
 * centre), in random order, down to `target` clues. A removal stays only if
 * the solution is still unique and the grade no harder than `difficulty`.
 */
function removeClues(
  solution: Grid,
  difficulty: Tier,
  target: number,
  random: Random,
): Grid {
  const cells = [...solution];
  let count = 81;
  const pairs = shuffle(
    Array.from({ length: 41 }, (_, index) => index),
    random,
  );
  for (const index of pairs) {
    const mirror = 80 - index;
    const removed = index === mirror ? 1 : 2;
    if (count - removed < target) continue;
    cells[index] = 0;
    cells[mirror] = 0;
    const tier = countSolutions(cells) === 1 ? grade(cells) : 'ungradable';
    if (tier !== 'ungradable' && tierRank[tier] <= tierRank[difficulty]) {
      count -= removed;
    } else {
      cells[index] = solution[index] ?? 0;
      cells[mirror] = solution[mirror] ?? 0;
    }
    if (count === target) break;
  }
  return cells;
}

/**
 * A repeatable random source from a whole-number seed (mulberry32), for
 * generating in a worker from a seed drawn on the main thread.
 */
export function seededRandom(seed: number): Random {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates, into a new array. */
function shuffle<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i];
    const b = result[j];
    if (a === undefined || b === undefined) continue;
    result[i] = b;
    result[j] = a;
  }
  return result;
}
