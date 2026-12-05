/** Returns a number in [0, 1), like `Math.random`. */
export type Random = () => number;

/** `=` marks a one-cell cage: its number is given. */
export type Op = '+' | '-' | '*' | '/' | '=';

export interface Cage {
  /** Cell indexes, row by row (`row * size + col`). */
  readonly cells: readonly number[];
  readonly op: Op;
  readonly target: number;
}

export interface Puzzle {
  readonly size: number;
  readonly cages: readonly Cage[];
}

export interface Cell {
  readonly row: number;
  readonly col: number;
}

/** The numbers and notes on the grid; 0 is an empty cell. */
interface Grid {
  readonly values: readonly number[];
  /** Each cell's notes, sorted. */
  readonly notes: readonly (readonly number[])[];
}

export interface GameState extends Grid {
  readonly puzzle: Puzzle;
  /** Cells whose number comes with the puzzle. */
  readonly givens: ReadonlySet<number>;
  readonly history: {
    readonly past: readonly Grid[];
    readonly future: readonly Grid[];
  };
}

/** What is saved between visits (a type, so it is a `JsonValue`). */
export type SavedGame = {
  readonly size: number;
  readonly cages: readonly {
    readonly cells: readonly number[];
    readonly op: Op;
    readonly target: number;
  }[];
  readonly values: readonly number[];
  /** Each cell's notes as a string of digits, e.g. `"135"`. */
  readonly notes: readonly string[];
};

// ── Arithmetic ─────────────────────────────────────────────────────────────

/** Whether a full cage's numbers make its target (order doesn't matter). */
export function cageMet(cage: Cage, numbers: readonly number[]): boolean {
  if (numbers.length !== cage.cells.length) return false;
  switch (cage.op) {
    case '=':
      return numbers[0] === cage.target;
    case '+':
      return numbers.reduce((a, b) => a + b, 0) === cage.target;
    case '*':
      return numbers.reduce((a, b) => a * b, 1) === cage.target;
    case '-':
    case '/': {
      if (numbers.length !== 2) return false;
      const big = Math.max(...numbers);
      const small = Math.min(...numbers);
      return cage.op === '-'
        ? big - small === cage.target
        : big === small * cage.target;
    }
  }
}

// ── Solving ────────────────────────────────────────────────────────────────

/**
 * Every way to fill each cage that meets its target and doesn't repeat a
 * number within one of the cage's rows or columns.
 */
function cageOptions(puzzle: Puzzle): number[][][] {
  const { size } = puzzle;
  return puzzle.cages.map((cage) => {
    const options: number[][] = [];
    const picked: number[] = [];
    const place = (k: number) => {
      if (k === cage.cells.length) {
        if (cageMet(cage, picked)) options.push([...picked]);
        return;
      }
      const cell = cage.cells[k] ?? 0;
      for (let value = 1; value <= size; value++) {
        const clash = cage.cells.slice(0, k).some((other, j) => {
          if (picked[j] !== value) return false;
          return (
            Math.floor(other / size) === Math.floor(cell / size) ||
            other % size === cell % size
          );
        });
        if (clash) continue;
        picked.push(value);
        place(k + 1);
        picked.pop();
      }
    };
    place(0);
    return options;
  });
}

/** Up to `limit` solutions, found by backtracking from the most constrained cell. */
function solutions(puzzle: Puzzle, limit: number): number[][] {
  const { size } = puzzle;
  const total = size * size;
  const options = cageOptions(puzzle);
  const cageOf = Array<number>(total).fill(-1);
  const slot = Array<number>(total).fill(0);
  puzzle.cages.forEach((cage, c) => {
    cage.cells.forEach((cell, k) => {
      cageOf[cell] = c;
      slot[cell] = k;
    });
  });
  if (cageOf.includes(-1)) return [];

  const grid = Array<number>(total).fill(0);
  const rowUsed = Array.from({ length: size }, () =>
    Array<boolean>(size + 1).fill(false),
  );
  const colUsed = Array.from({ length: size }, () =>
    Array<boolean>(size + 1).fill(false),
  );
  const found: number[][] = [];

  /** The numbers `cell` could take now. */
  const candidates = (cell: number): number[] => {
    const c = cageOf[cell] ?? 0;
    const cage = puzzle.cages[c];
    const row = Math.floor(cell / size);
    const col = cell % size;
    const possible = new Set<number>();
    for (const option of options[c] ?? []) {
      const fits = cage?.cells.every(
        (other, k) => grid[other] === 0 || grid[other] === option[k],
      );
      const value = option[slot[cell] ?? 0] ?? 0;
      if (fits && !rowUsed[row]?.[value] && !colUsed[col]?.[value])
        possible.add(value);
    }
    return [...possible];
  };

  const search = () => {
    if (found.length >= limit) return;
    let best = -1;
    let bestCandidates: number[] = [];
    for (let cell = 0; cell < total; cell++) {
      if (grid[cell] !== 0) continue;
      const here = candidates(cell);
      if (best === -1 || here.length < bestCandidates.length) {
        best = cell;
        bestCandidates = here;
        if (here.length <= 1) break;
      }
    }
    if (best === -1) {
      found.push([...grid]);
      return;
    }
    const row = Math.floor(best / size);
    const col = best % size;
    for (const value of bestCandidates) {
      grid[best] = value;
      (rowUsed[row] ?? [])[value] = true;
      (colUsed[col] ?? [])[value] = true;
      search();
      (rowUsed[row] ?? [])[value] = false;
      (colUsed[col] ?? [])[value] = false;
      grid[best] = 0;
      if (found.length >= limit) return;
    }
  };
  search();
  return found;
}

/** The puzzle's solution (row by row), or the first one found if it has several. */
export function solutionOf(puzzle: Puzzle): number[] | undefined {
  return solutions(puzzle, 1)[0];
}

/** How many solutions the puzzle has, counting no higher than `limit`. */
export function countSolutions(puzzle: Puzzle, limit: number): number {
  return solutions(puzzle, limit).length;
}

// ── Generating ─────────────────────────────────────────────────────────────

const pick = <T>(items: readonly T[], random: Random): T | undefined =>
  items[Math.min(Math.floor(random() * items.length), items.length - 1)];

function shuffle<T>(items: readonly T[], random: Random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(Math.floor(random() * (i + 1)), i);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** A random Latin square: a shifted base square with rows, columns and numbers shuffled. */
function latinSquare(size: number, random: Random): number[] {
  const rows = shuffle(
    Array.from({ length: size }, (_, i) => i),
    random,
  );
  const cols = shuffle(
    Array.from({ length: size }, (_, i) => i),
    random,
  );
  const symbols = shuffle(
    Array.from({ length: size }, (_, i) => i + 1),
    random,
  );
  return Array.from({ length: size * size }, (_, cell) => {
    const r = rows[Math.floor(cell / size)] ?? 0;
    const c = cols[cell % size] ?? 0;
    return symbols[(r + c) % size] ?? 1;
  });
}

/** Splits the grid into connected cages of 1–4 cells, mostly 2 and 3. */
function cageShapes(size: number, random: Random): number[][] {
  const owner = Array<number>(size * size).fill(-1);
  const shapes: number[][] = [];
  const touching = (cell: number) => {
    const col = cell % size;
    const out = [cell - size, cell + size];
    if (col > 0) out.push(cell - 1);
    if (col < size - 1) out.push(cell + 1);
    return out.filter((n) => n >= 0 && n < size * size);
  };
  for (const start of shuffle(
    owner.map((_, i) => i),
    random,
  )) {
    if (owner[start] !== -1) continue;
    const roll = random();
    const want = roll < 0.08 ? 1 : roll < 0.48 ? 2 : roll < 0.85 ? 3 : 4;
    const shape = [start];
    owner[start] = shapes.length;
    while (shape.length < want) {
      const free = shape.flatMap(touching).filter((n) => owner[n] === -1);
      const next = pick(free, random);
      if (next === undefined) break;
      owner[next] = shapes.length;
      shape.push(next);
    }
    shapes.push(shape);
  }
  return shapes;
}

/** An operation and target for a cage over these numbers. */
function cageRule(
  cells: readonly number[],
  numbers: readonly number[],
  random: Random,
): Cage {
  if (cells.length === 1) return { cells, op: '=', target: numbers[0] ?? 1 };
  const sum = numbers.reduce((a, b) => a + b, 0);
  const product = numbers.reduce((a, b) => a * b, 1);
  if (cells.length === 2) {
    const big = Math.max(...numbers);
    const small = Math.min(...numbers);
    const roll = random();
    if (big % small === 0 && roll < 0.45)
      return { cells, op: '/', target: big / small };
    if (roll < 0.7) return { cells, op: '-', target: big - small };
    return roll < 0.85
      ? { cells, op: '+', target: sum }
      : { cells, op: '*', target: product };
  }
  return random() < 0.5
    ? { cells, op: '+', target: sum }
    : { cells, op: '*', target: product };
}

/** Tries before falling back to making cells given. */
const SHAPE_ATTEMPTS = 30;

/**
 * A new puzzle with exactly one solution: a random Latin square split into
 * cages, each with a random operation. If random cages keep allowing more
 * than one solution, cells where solutions differ become given cells.
 */
export function generatePuzzle(size: number, random: Random): Puzzle {
  const square = latinSquare(size, random);
  const numbersIn = (cells: readonly number[]) =>
    cells.map((cell) => square[cell] ?? 1);
  const rulesFor = (shapes: readonly (readonly number[])[]) =>
    shapes.map((cells) => cageRule(cells, numbersIn(cells), random));

  let puzzle: Puzzle = { size, cages: [] };
  for (let attempt = 0; attempt < SHAPE_ATTEMPTS; attempt++) {
    puzzle = { size, cages: rulesFor(cageShapes(size, random)) };
    if (countSolutions(puzzle, 2) === 1) return puzzle;
  }

  // Split off a cell where two solutions differ as a given, until unique.
  for (;;) {
    const found = solutions(puzzle, 2);
    const [first, second] = found;
    if (!first || !second) return puzzle;
    const differs = first.findIndex((value, cell) => value !== second[cell]);
    const cages = puzzle.cages.flatMap((cage) => {
      if (!cage.cells.includes(differs)) return [cage];
      const rest = cage.cells.filter((cell) => cell !== differs);
      return [
        { cells: [differs], op: '=' as const, target: square[differs] ?? 1 },
        ...pieces(rest, size).map((piece) =>
          cageRule(piece, numbersIn(piece), random),
        ),
      ];
    });
    puzzle = { size, cages };
  }
}

/** Splits cells into their connected pieces. */
function pieces(cells: readonly number[], size: number): number[][] {
  const left = new Set(cells);
  const found: number[][] = [];
  for (const start of cells) {
    if (!left.delete(start)) continue;
    const piece = [start];
    for (const cell of piece) {
      const col = cell % size;
      const touching = [cell - size, cell + size];
      if (col > 0) touching.push(cell - 1);
      if (col < size - 1) touching.push(cell + 1);
      for (const next of touching) {
        if (left.delete(next)) piece.push(next);
      }
    }
    found.push(piece);
  }
  return found;
}

// ── Playing ────────────────────────────────────────────────────────────────

/** A fresh game: given cells filled in, every other cell empty. */
export function newGame(puzzle: Puzzle): GameState {
  const total = puzzle.size * puzzle.size;
  const givens = new Set<number>();
  const cellValues = Array<number>(total).fill(0);
  for (const cage of puzzle.cages) {
    const [cell] = cage.cells;
    if (cage.op === '=' && cell !== undefined) {
      givens.add(cell);
      cellValues[cell] = cage.target;
    }
  }
  return {
    puzzle,
    givens,
    values: cellValues,
    notes: Array.from({ length: total }, () => []),
    history: { past: [], future: [] },
  };
}

const indexOf = (state: GameState, { row, col }: Cell): number | undefined => {
  const { size } = state.puzzle;
  return row >= 0 && row < size && col >= 0 && col < size
    ? row * size + col
    : undefined;
};

/** Moves to a new grid, which can be undone. */
function remember(state: GameState, next: Grid): GameState {
  return {
    ...state,
    values: next.values,
    notes: next.notes,
    history: {
      past: [
        ...state.history.past,
        { values: state.values, notes: state.notes },
      ],
      future: [],
    },
  };
}

/** The numbers on the grid, `[row][col]`; 0 is empty. */
export function values(state: GameState): number[][] {
  const { size } = state.puzzle;
  return Array.from({ length: size }, (_, row) =>
    state.values.slice(row * size, row * size + size),
  );
}

export function notes(state: GameState, cell: Cell): readonly number[] {
  const index = indexOf(state, cell);
  return index === undefined ? [] : (state.notes[index] ?? []);
}

/**
 * Puts a number in a cell (1 to the grid size), clearing that cell's notes
 * and the same number from notes in its row and column. Given cells don't
 * change.
 */
export function enter(state: GameState, cell: Cell, value: number): GameState {
  const index = indexOf(state, cell);
  const { size } = state.puzzle;
  if (index === undefined || state.givens.has(index)) return state;
  if (!Number.isInteger(value) || value < 1 || value > size) return state;
  if (state.values[index] === value) return state;
  const cellValues = state.values.map((v, i) => (i === index ? value : v));
  const cellNotes = state.notes.map((list, i) => {
    if (i === index) return [];
    const sameLine = Math.floor(i / size) === cell.row || i % size === cell.col;
    return sameLine && list.includes(value)
      ? list.filter((n) => n !== value)
      : list;
  });
  return remember(state, { values: cellValues, notes: cellNotes });
}

/** Empties a cell's number and notes. */
export function clear(state: GameState, cell: Cell): GameState {
  const index = indexOf(state, cell);
  if (index === undefined || state.givens.has(index)) return state;
  if (state.values[index] === 0 && (state.notes[index] ?? []).length === 0)
    return state;
  return remember(state, {
    values: state.values.map((v, i) => (i === index ? 0 : v)),
    notes: state.notes.map((list, i) => (i === index ? [] : list)),
  });
}

/** Adds a note to an empty cell, or takes it away. */
export function toggleNote(
  state: GameState,
  cell: Cell,
  value: number,
): GameState {
  const index = indexOf(state, cell);
  const { size } = state.puzzle;
  if (
    index === undefined ||
    state.givens.has(index) ||
    state.values[index] !== 0
  )
    return state;
  if (!Number.isInteger(value) || value < 1 || value > size) return state;
  const list = state.notes[index] ?? [];
  const next = list.includes(value)
    ? list.filter((n) => n !== value)
    : [...list, value].sort((a, b) => a - b);
  return remember(state, {
    values: state.values,
    notes: state.notes.map((l, i) => (i === index ? next : l)),
  });
}

export function undo(state: GameState): GameState {
  const previous = state.history.past.at(-1);
  if (!previous) return state;
  return {
    ...state,
    ...previous,
    history: {
      past: state.history.past.slice(0, -1),
      future: [
        { values: state.values, notes: state.notes },
        ...state.history.future,
      ],
    },
  };
}

export function redo(state: GameState): GameState {
  const [next, ...rest] = state.history.future;
  if (!next) return state;
  return {
    ...state,
    ...next,
    history: {
      past: [
        ...state.history.past,
        { values: state.values, notes: state.notes },
      ],
      future: rest,
    },
  };
}

/** Back to the start: only the given cells filled; can be undone. */
export function resetPuzzle(state: GameState): GameState {
  const fresh = newGame(state.puzzle);
  const same =
    fresh.values.every((v, i) => v === state.values[i]) &&
    state.notes.every((list) => list.length === 0);
  return same ? state : remember(state, fresh);
}

/** Cells whose number repeats in their row or column. */
export function conflicts(state: GameState): number[] {
  const { size } = state.puzzle;
  const clashing = new Set<number>();
  state.values.forEach((value, i) => {
    if (value === 0) return;
    state.values.forEach((other, j) => {
      if (j <= i || other !== value) return;
      const sameRow = Math.floor(i / size) === Math.floor(j / size);
      const sameCol = i % size === j % size;
      if (sameRow || sameCol) {
        clashing.add(i);
        clashing.add(j);
      }
    });
  });
  return [...clashing];
}

/** Indexes of cages that are full but don't make their target. */
export function brokenCages(state: GameState): number[] {
  return state.puzzle.cages.flatMap((cage, c) => {
    const numbers = cage.cells.map((cell) => state.values[cell] ?? 0);
    return numbers.includes(0) || cageMet(cage, numbers) ? [] : [c];
  });
}

/** The grid is full, with no repeats and every cage met. */
export function isSolved(state: GameState): boolean {
  return (
    !state.values.includes(0) &&
    conflicts(state).length === 0 &&
    brokenCages(state).length === 0
  );
}

// ── Saving ─────────────────────────────────────────────────────────────────

/** What to save so `restore` can bring this game back. */
export function serialize(state: GameState): SavedGame {
  return {
    size: state.puzzle.size,
    cages: state.puzzle.cages.map(({ cells, op, target }) => ({
      cells: [...cells],
      op,
      target,
    })),
    values: [...state.values],
    notes: state.notes.map((list) => list.join('')),
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const ops: readonly Op[] = ['+', '-', '*', '/', '='];

/** A saved game back in play, or `undefined` if `saved` isn't a valid one. */
export function restore(saved: unknown): GameState | undefined {
  if (!isRecord(saved)) return undefined;
  const { size, cages, values: savedValues, notes: savedNotes } = saved;
  if (
    typeof size !== 'number' ||
    !Number.isInteger(size) ||
    size < 4 ||
    size > 7
  )
    return undefined;
  const total = size * size;
  if (!Array.isArray(cages)) return undefined;
  const parsed: Cage[] = [];
  const seen = new Set<number>();
  for (const cage of cages as unknown[]) {
    if (!isRecord(cage)) return undefined;
    const { cells, op, target } = cage;
    if (
      !Array.isArray(cells) ||
      cells.length === 0 ||
      !ops.includes(op as Op) ||
      typeof target !== 'number' ||
      !Number.isInteger(target)
    ) {
      return undefined;
    }
    for (const cell of cells as unknown[]) {
      if (
        typeof cell !== 'number' ||
        !Number.isInteger(cell) ||
        cell < 0 ||
        cell >= total ||
        seen.has(cell)
      ) {
        return undefined;
      }
      seen.add(cell);
    }
    parsed.push({ cells: cells as number[], op: op as Op, target });
  }
  if (seen.size !== total) return undefined;
  if (
    !Array.isArray(savedValues) ||
    savedValues.length !== total ||
    !savedValues.every(
      (v) =>
        typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= size,
    ) ||
    !Array.isArray(savedNotes) ||
    savedNotes.length !== total ||
    !savedNotes.every((n) => typeof n === 'string' && /^[1-9]*$/.test(n))
  ) {
    return undefined;
  }
  const game = newGame({ size, cages: parsed });
  return {
    ...game,
    values: game.values.map((given, i) =>
      game.givens.has(i) ? given : (savedValues[i] as number),
    ),
    notes: (savedNotes as string[]).map((n) =>
      n
        .split('')
        .map(Number)
        .filter((v) => v <= size),
    ),
  };
}
