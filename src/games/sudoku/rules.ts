import { generate, type Puzzle, type Random } from './generator.ts';
import type { Tier } from './grader.ts';
import { isConsistent, parseGrid, type Grid } from './grid.ts';
import { countSolutions } from './solver.ts';

export type { Random } from './generator.ts';

/** The difficulty a puzzle was generated for. */
export type Difficulty = Tier;

/** A game in progress. Never mutated: every action returns a new state. */
export interface GameState {
  readonly difficulty: Difficulty;
  /** The puzzle's clues; 0 for a cell the player fills. */
  readonly givens: Grid;
  readonly solution: Grid;
  /** The player's digits; 0 for an empty cell (and for every given). */
  readonly entries: Grid;
}

/** A fresh game with a newly generated puzzle. */
export function newGame(
  difficulty: Difficulty,
  random: Random = Math.random,
): GameState {
  return startGame(generate(difficulty, random), difficulty);
}

/** A fresh game of a puzzle made elsewhere (a test, or a worker). */
export function startGame(puzzle: Puzzle, difficulty: Difficulty): GameState {
  return {
    difficulty,
    givens: puzzle.givens,
    solution: puzzle.solution,
    entries: puzzle.givens.map(() => 0),
  };
}

export function isGiven(state: GameState, index: number): boolean {
  return (state.givens[index] ?? 0) !== 0;
}

/** The digit a cell shows (given or the player's), or 0 if it's empty. */
export function valueAt(state: GameState, index: number): number {
  return (state.givens[index] ?? 0) || (state.entries[index] ?? 0);
}

/** Puts a digit (1–9) in a cell; givens can't change. */
export function place(
  state: GameState,
  index: number,
  digit: number,
): GameState {
  if (!isCell(index) || isGiven(state, index) || !isDigit(digit)) return state;
  if (state.entries[index] === digit) return state;
  return withEntry(state, index, digit);
}

/** Clears the player's digit from a cell; givens can't change. */
export function erase(state: GameState, index: number): GameState {
  if (!isCell(index) || (state.entries[index] ?? 0) === 0) return state;
  return withEntry(state, index, 0);
}

/** What the view needs to know about a game beyond its cells. */
export interface Status {
  /** Every cell is filled and no digit repeats in a row, column or box. */
  readonly solved: boolean;
}

export function status(state: GameState): Status {
  const cells = state.givens.map((_, index) => valueAt(state, index));
  return { solved: cells.every((digit) => digit !== 0) && isConsistent(cells) };
}

/** A game as plain JSON, for game storage. Grids are 81 digits, 0 for empty. */
export interface SavedGame {
  readonly difficulty: Difficulty;
  readonly givens: string;
  readonly solution: string;
  readonly entries: string;
}

export function serialize(state: GameState): SavedGame {
  return {
    difficulty: state.difficulty,
    givens: state.givens.join(''),
    solution: state.solution.join(''),
    entries: state.entries.join(''),
  };
}

const difficulties: readonly Difficulty[] = ['easy', 'medium', 'hard'];

/**
 * Rebuilds a saved game, or returns `undefined` if the data is damaged: not
 * three 81-digit grids, a solution that breaks the rules, givens that don't
 * match it or don't have it as their only solution, or entries on givens.
 */
export function restore(saved: unknown): GameState | undefined {
  if (typeof saved !== 'object' || saved === null) return undefined;
  const fields = saved as Partial<Record<keyof SavedGame, unknown>>;
  const difficulty = difficulties.find((level) => level === fields.difficulty);
  const givens = readGrid(fields.givens);
  const solution = readGrid(fields.solution);
  const entries = readGrid(fields.entries);
  if (!difficulty || !givens || !solution || !entries) return undefined;
  const complete =
    solution.every((digit) => digit !== 0) && isConsistent(solution);
  const matches = givens.every(
    (digit, index) =>
      (digit === 0 || digit === solution[index]) &&
      (digit === 0 || entries[index] === 0),
  );
  if (!complete || !matches || countSolutions(givens) !== 1) return undefined;
  return { difficulty, givens, solution, entries };
}

/**
 * The saved game to carry on with for `difficulty`: the restored game if it
 * is that difficulty and not yet solved, otherwise `undefined`.
 */
export function resume(
  saved: unknown,
  difficulty: Difficulty,
): GameState | undefined {
  const game = restore(saved);
  return game && game.difficulty === difficulty && !status(game).solved
    ? game
    : undefined;
}

/** Reads a stored difficulty, or `undefined` if it isn't one. */
export function readDifficulty(value: unknown): Difficulty | undefined {
  return difficulties.find((level) => level === value);
}

function readGrid(value: unknown): Grid | undefined {
  return typeof value === 'string' && /^[0-9]{81}$/.test(value)
    ? parseGrid(value)
    : undefined;
}

function withEntry(state: GameState, index: number, digit: number): GameState {
  const entries = [...state.entries];
  entries[index] = digit;
  return { ...state, entries };
}

const isCell = (index: number) =>
  Number.isInteger(index) && index >= 0 && index < 81;

const isDigit = (digit: number) =>
  Number.isInteger(digit) && digit >= 1 && digit <= 9;
