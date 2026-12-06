import { generate, type Puzzle, type Random } from './generator.ts';
import {
  nextStep,
  tiers,
  type Step,
  type TechniqueName,
  type Tier,
} from './grader.ts';
import {
  boxes,
  colOf,
  cols,
  isConsistent,
  parseGrid,
  peers,
  rowOf,
  rows,
  type Grid,
} from './grid.ts';
import { countSolutions } from './solver.ts';

export type { Random } from './generator.ts';

/** The difficulty a puzzle was generated for. */
export type Difficulty = Tier;

/** Every difficulty, easiest first. */
export const difficulties: readonly Difficulty[] = tiers;

/** A game in progress. Never mutated: every action returns a new state. */
export interface GameState {
  readonly difficulty: Difficulty;
  /** The puzzle's clues; 0 for a cell the player fills. */
  readonly givens: Grid;
  readonly solution: Grid;
  /** The player's digits; 0 for an empty cell (and for every given). */
  readonly entries: Grid;
  /** The player's notes per cell, as bitmasks: bit `d` set means `d` is noted. */
  readonly notes: readonly number[];
  /** Every move so far, oldest first, as the cells it changed. */
  readonly history: readonly Move[];
}

/** One move, as the cells it changed and what they held before it. */
export type Move = readonly CellBefore[];

export interface CellBefore {
  readonly index: number;
  readonly entry: number;
  readonly notes: number;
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
    notes: puzzle.givens.map(() => 0),
    history: [],
  };
}

export function isGiven(state: GameState, index: number): boolean {
  return (state.givens[index] ?? 0) !== 0;
}

/** The digit a cell shows (given or the player's), or 0 if it's empty. */
export function valueAt(state: GameState, index: number): number {
  return (state.givens[index] ?? 0) || (state.entries[index] ?? 0);
}

/** The digits noted in a cell, lowest first. */
export function notesAt(state: GameState, index: number): number[] {
  return digitsOf(state.notes[index] ?? 0);
}

const digitsOf = (mask: number) =>
  [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) => (mask & (1 << digit)) !== 0);

/**
 * Puts a digit (1–9) in a cell and clears that digit from the notes of every
 * cell in the same row, column and box. Givens can't change.
 */
export function place(
  state: GameState,
  index: number,
  digit: number,
): GameState {
  if (!isCell(index) || isGiven(state, index) || !isDigit(digit)) return state;
  if (state.entries[index] === digit) return state;
  const entries = [...state.entries];
  entries[index] = digit;
  const notes = [...state.notes];
  for (const peer of peers[index] ?? []) {
    notes[peer] = (notes[peer] ?? 0) & ~(1 << digit);
  }
  return change(state, entries, notes);
}

/**
 * Clears the player's digit from a cell, or its notes if it has no digit.
 * Givens can't change.
 */
export function erase(state: GameState, index: number): GameState {
  if (!isCell(index)) return state;
  if ((state.entries[index] ?? 0) !== 0) {
    const entries = [...state.entries];
    entries[index] = 0;
    return change(state, entries, state.notes);
  }
  if ((state.notes[index] ?? 0) === 0) return state;
  const notes = [...state.notes];
  notes[index] = 0;
  return change(state, state.entries, notes);
}

/** Adds or removes a note in an empty cell; givens and filled cells have none. */
export function toggleNote(
  state: GameState,
  index: number,
  digit: number,
): GameState {
  if (!isCell(index) || !isDigit(digit) || valueAt(state, index) !== 0) {
    return state;
  }
  const notes = [...state.notes];
  notes[index] = (notes[index] ?? 0) ^ (1 << digit);
  return change(state, state.entries, notes);
}

/** Takes back the last move (a digit, an erase or a note). */
export function undo(state: GameState): GameState {
  const move = state.history.at(-1);
  if (!move) return state;
  const entries = [...state.entries];
  const notes = [...state.notes];
  for (const cell of move) {
    entries[cell.index] = cell.entry;
    notes[cell.index] = cell.notes;
  }
  return { ...state, entries, notes, history: state.history.slice(0, -1) };
}

/** Help for a stuck player: a wrong digit to fix, or a cell filled in. */
export type Hint =
  | {
      readonly kind: 'mistake';
      /** A player digit that differs from the solution. */
      readonly index: number;
      readonly message: string;
    }
  | {
      readonly kind: 'fill';
      readonly index: number;
      readonly digit: number;
      /** The single that places it; missing if no technique could. */
      readonly technique?: TechniqueName;
      /** A short sentence naming the technique. */
      readonly message: string;
    };

export interface HintResult {
  /** The game after the hint: unchanged for a mistake, else one cell filled. */
  readonly state: GameState;
  /** Nothing once the puzzle is solved. */
  readonly hint: Hint | undefined;
}

/**
 * Helps the player. A wrong player digit is pointed out first (the state is
 * unchanged). Otherwise the next cell found by the easiest technique is
 * filled in as an ordinary player move.
 */
export function hint(state: GameState): HintResult {
  const cells = state.givens.map((_, index) => valueAt(state, index));
  const wrong = cells.findIndex(
    (digit, index) => digit !== 0 && digit !== state.solution[index],
  );
  if (wrong !== -1) {
    return {
      state,
      hint: {
        kind: 'mistake',
        index: wrong,
        message: `The ${String(cells[wrong])} in ${where(wrong)} is wrong.`,
      },
    };
  }
  const step = nextStep(cells);
  if (step) {
    return {
      state: place(state, step.index, step.digit),
      hint: {
        kind: 'fill',
        index: step.index,
        digit: step.digit,
        technique: step.technique,
        message: stepMessage(step),
      },
    };
  }
  // A graded puzzle never gets here, but a hint should still help.
  const index = cells.indexOf(0);
  const digit = state.solution[index];
  if (index === -1 || digit === undefined) return { state, hint: undefined };
  return {
    state: place(state, index, digit),
    hint: {
      kind: 'fill',
      index,
      digit,
      message: `This cell is ${String(digit)}.`,
    },
  };
}

function where(index: number): string {
  return `row ${String(rowOf(index) + 1)}, column ${String(colOf(index) + 1)}`;
}

function stepMessage(step: Step): string {
  const single = step.unit
    ? `Only place for ${String(step.digit)} in this ${step.unit}`
    : `Only ${String(step.digit)} fits in this cell`;
  if (step.uses.length === 0) return `${single}.`;
  const first = step.uses[0] ?? '';
  const article = first.startsWith('X') ? 'an' : 'a';
  return `${single} (after ${article} ${step.uses.join(', then ')}).`;
}

/** What the view needs to know about a game beyond its cells. */
export interface Status {
  /** Every cell is filled and no digit repeats in a row, column or box. */
  readonly solved: boolean;
  /** The player has a move they could undo. */
  readonly hasMove: boolean;
  /**
   * Cells (lowest index first) whose digit repeats in their row, column or
   * box. Rule breaks only: a wrong digit that breaks no rule isn't here.
   */
  readonly clashes: readonly number[];
  /** Rows, then columns, then boxes holding 1–9 once each. */
  readonly completed: readonly Unit[];
}

/** A row, column or box, numbered 0–8 (boxes in reading order). */
export interface Unit {
  readonly kind: 'row' | 'column' | 'box';
  readonly index: number;
}

const unitsByKind = [
  ['row', rows],
  ['column', cols],
  ['box', boxes],
] as const;

export function status(state: GameState): Status {
  const cells = state.givens.map((_, index) => valueAt(state, index));
  return {
    solved: cells.every((digit) => digit !== 0) && isConsistent(cells),
    hasMove: state.history.length > 0,
    clashes: cells.flatMap((digit, index) =>
      digit !== 0 && (peers[index] ?? []).some((peer) => cells[peer] === digit)
        ? [index]
        : [],
    ),
    completed: unitsByKind.flatMap(([kind, units]) =>
      units.flatMap((unit, index) =>
        new Set(unit.map((cell) => cells[cell])).size === 9 &&
        unit.every((cell) => cells[cell] !== 0)
          ? [{ kind, index }]
          : [],
      ),
    ),
  };
}

/**
 * A game as plain JSON, for game storage. Grids are 81 digits, 0 for empty.
 * `notes` holds each cell's noted digits (`'147'`, or `''` for none).
 * `history` holds one string per move, oldest first: the cells it changed as
 * `index-entry-notes` before the move, joined by commas (`'0-0-,9-0-47'`).
 */
export interface SavedGame {
  readonly difficulty: Difficulty;
  readonly givens: string;
  readonly solution: string;
  readonly entries: string;
  readonly notes: readonly string[];
  readonly history: readonly string[];
}

export function serialize(state: GameState): SavedGame {
  return {
    difficulty: state.difficulty,
    givens: state.givens.join(''),
    solution: state.solution.join(''),
    entries: state.entries.join(''),
    notes: state.notes.map(writeNotes),
    history: state.history.map((move) =>
      move
        .map(
          (cell) =>
            `${String(cell.index)}-${String(cell.entry)}-${writeNotes(cell.notes)}`,
        )
        .join(','),
    ),
  };
}

/**
 * Rebuilds a saved game, or returns `undefined` if the data is damaged: not
 * three 81-digit grids, a solution that breaks the rules, givens that don't
 * match it or don't have it as their only solution, entries or notes on
 * givens, or garbled notes or moves. A save from before notes and undo
 * existed (no `notes` or `history`) comes back with neither.
 */
export function restore(saved: unknown): GameState | undefined {
  if (typeof saved !== 'object' || saved === null) return undefined;
  const fields = saved as Partial<Record<keyof SavedGame, unknown>>;
  const difficulty = difficulties.find((level) => level === fields.difficulty);
  const givens = readGrid(fields.givens);
  const solution = readGrid(fields.solution);
  const entries = readGrid(fields.entries);
  const notes =
    fields.notes === undefined ? givens?.map(() => 0) : readNotes(fields.notes);
  const history =
    fields.history === undefined ? [] : readHistory(fields.history);
  if (!difficulty || !givens || !solution || !entries) return undefined;
  if (!notes || !history) return undefined;
  const onGiven = (index: number) => (givens[index] ?? 0) !== 0;
  if (notes.some((mask, index) => mask !== 0 && onGiven(index))) {
    return undefined;
  }
  if (history.some((move) => move.some((cell) => onGiven(cell.index)))) {
    return undefined;
  }
  const complete =
    solution.every((digit) => digit !== 0) && isConsistent(solution);
  const matches = givens.every(
    (digit, index) =>
      (digit === 0 || digit === solution[index]) &&
      (digit === 0 || entries[index] === 0),
  );
  if (!complete || !matches || countSolutions(givens) !== 1) return undefined;
  return { difficulty, givens, solution, entries, notes, history };
}

function writeNotes(mask: number): string {
  return digitsOf(mask).join('');
}

/** A cell's noted digits as a bitmask, or `undefined` if not digits 1–9. */
function readNoteMask(value: unknown): number | undefined {
  if (typeof value !== 'string' || !/^[1-9]*$/.test(value)) return undefined;
  return value
    .split('')
    .reduce((mask, digit) => mask | (1 << Number(digit)), 0);
}

function readNotes(value: unknown): number[] | undefined {
  if (!Array.isArray(value) || value.length !== 81) return undefined;
  const masks = value.map(readNoteMask);
  return masks.every((mask) => mask !== undefined) ? masks : undefined;
}

function readHistory(value: unknown): Move[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const moves = value.map(readMove);
  return moves.every((move) => move !== undefined) ? moves : undefined;
}

function readMove(value: unknown): Move | undefined {
  if (typeof value !== 'string') return undefined;
  const cells = value.split(',').map((text) => {
    const match = /^(\d{1,2})-(\d)-([1-9]*)$/.exec(text);
    const notes = readNoteMask(match?.[3]);
    if (!match || notes === undefined) return undefined;
    const index = Number(match[1]);
    return isCell(index)
      ? { index, entry: Number(match[2]), notes }
      : undefined;
  });
  return cells.every((cell) => cell !== undefined) ? cells : undefined;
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

/** The state after a move, with the move recorded for undo; or `state` if nothing changed. */
function change(
  state: GameState,
  entries: Grid,
  notes: readonly number[],
): GameState {
  const move: CellBefore[] = [];
  entries.forEach((entry, index) => {
    const before = {
      entry: state.entries[index] ?? 0,
      notes: state.notes[index] ?? 0,
    };
    if (entry !== before.entry || notes[index] !== before.notes) {
      move.push({ index, ...before });
    }
  });
  if (move.length === 0) return state;
  return { ...state, entries, notes, history: [...state.history, move] };
}

const isCell = (index: number) =>
  Number.isInteger(index) && index >= 0 && index < 81;

const isDigit = (digit: number) =>
  Number.isInteger(digit) && digit >= 1 && digit <= 9;
