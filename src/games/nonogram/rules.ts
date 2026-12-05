/** The lengths of the filled runs in one row or column, in order. */
export type Clue = readonly number[];

export interface Clues {
  readonly rows: readonly Clue[];
  readonly cols: readonly Clue[];
}

/** What is known about one cell while solving. */
export type LineCell = 'unknown' | 'filled' | 'empty';

/** The runs of `#` in one line of a drawing. */
function runsOf(cells: readonly boolean[]): number[] {
  const runs: number[] = [];
  let run = 0;
  for (const filled of cells) {
    if (filled) run++;
    else if (run > 0) {
      runs.push(run);
      run = 0;
    }
  }
  if (run > 0) runs.push(run);
  return runs;
}

/** The clues for a picture drawn as rows of `#` (filled) and `.` (empty). */
export function cluesFor(picture: readonly string[]): Clues {
  const grid = picture.map((row) => row.split('').map((c) => c === '#'));
  const width = grid[0]?.length ?? 0;
  return {
    rows: grid.map(runsOf),
    cols: Array.from({ length: width }, (_, col) =>
      runsOf(grid.map((row) => row[col] ?? false)),
    ),
  };
}

/**
 * Everything one line's clue forces, given what is already known: each
 * cell comes back `filled` or `empty` if every way of placing the runs
 * agrees on it, else `unknown`. Returns `undefined` if no placement fits.
 */
export function solveLine(
  clue: Clue,
  line: readonly LineCell[],
): LineCell[] | undefined {
  const n = line.length;
  const runs = clue.length;
  const canBeEmpty = (i: number) => line[i] !== 'filled';
  const canBeFilled = (i: number) => line[i] !== 'empty';

  /** Where run `k` starting at `i` leaves the next run to start, if it fits. */
  const after = (k: number, i: number): number | undefined => {
    const length = clue[k] ?? 0;
    const end = i + length;
    if (end > n) return undefined;
    for (let j = i; j < end; j++) if (!canBeFilled(j)) return undefined;
    if (end === n) return n;
    return canBeEmpty(end) ? end + 1 : undefined;
  };

  // fits[k][i]: runs k… can be placed in cells i… .
  const memo = new Map<number, boolean>();
  const fits = (k: number, i: number): boolean => {
    const key = k * (n + 2) + i;
    const known = memo.get(key);
    if (known !== undefined) return known;
    let result: boolean;
    if (k === runs) {
      result = true;
      for (let j = i; j < n; j++) if (!canBeEmpty(j)) result = false;
    } else if (i >= n) {
      result = false;
    } else {
      const next = after(k, i);
      result =
        (canBeEmpty(i) && fits(k, i + 1)) ||
        (next !== undefined && fits(k + 1, next));
    }
    memo.set(key, result);
    return result;
  };
  if (!fits(0, 0)) return undefined;

  // Walk every placement that fits, noting what each cell can be.
  const mayFill = Array<boolean>(n).fill(false);
  const mayEmpty = Array<boolean>(n).fill(false);
  const seen = new Set<number>();
  const walk = (k: number, i: number) => {
    const key = k * (n + 2) + i;
    if (seen.has(key)) return;
    seen.add(key);
    if (k === runs) {
      for (let j = i; j < n; j++) mayEmpty[j] = true;
      return;
    }
    if (i >= n) return;
    if (canBeEmpty(i) && fits(k, i + 1)) {
      mayEmpty[i] = true;
      walk(k, i + 1);
    }
    const next = after(k, i);
    if (next !== undefined && fits(k + 1, next)) {
      const end = i + (clue[k] ?? 0);
      for (let j = i; j < end; j++) mayFill[j] = true;
      if (end < n) mayEmpty[end] = true;
      walk(k + 1, next);
    }
  };
  walk(0, 0);

  return line.map((_, i) =>
    mayFill[i] && mayEmpty[i] ? 'unknown' : mayFill[i] ? 'filled' : 'empty',
  );
}

/**
 * Solves a grid line by line from its clues alone, repeating until nothing
 * changes. Cells logic can't settle stay `unknown`; `undefined` means the
 * clues contradict each other.
 */
export function solveByLines(clues: Clues): LineCell[][] | undefined {
  const width = clues.cols.length;
  const grid: LineCell[][] = clues.rows.map(() =>
    Array<LineCell>(width).fill('unknown'),
  );
  let changed = true;
  while (changed) {
    changed = false;
    for (const [r, clue] of clues.rows.entries()) {
      const row = grid[r] ?? [];
      const solved = solveLine(clue, row);
      if (!solved) return undefined;
      solved.forEach((cell, c) => {
        if (row[c] !== cell) {
          row[c] = cell;
          changed = true;
        }
      });
    }
    for (const [c, clue] of clues.cols.entries()) {
      const column = grid.map((row) => row[c] ?? 'unknown');
      const solved = solveLine(clue, column);
      if (!solved) return undefined;
      solved.forEach((cell, r) => {
        const row = grid[r];
        if (row && row[c] !== cell) {
          row[c] = cell;
          changed = true;
        }
      });
    }
  }
  return grid;
}

/** Whether a picture's clues lead to it by line logic alone: one answer, no guessing. */
export function solvesByLogic(picture: readonly string[]): boolean {
  const solved = solveByLines(cluesFor(picture));
  return (
    solved !== undefined && solved.every((row) => !row.includes('unknown'))
  );
}

export interface Puzzle {
  /** Stable, so saved progress survives the pack being reordered. */
  readonly id: string;
  readonly name: string;
  /** Rows of `#` (filled) and `.` (empty). */
  readonly picture: readonly string[];
}

/** What the player has put in a cell. */
export type Mark = 'blank' | 'filled' | 'crossed';

export interface Cell {
  readonly row: number;
  readonly col: number;
}

type Marks = readonly (readonly Mark[])[];

export interface GameState {
  readonly puzzle: Puzzle;
  readonly clues: Clues;
  readonly marks: Marks;
  /** Earlier marks to undo to, and undone marks to redo. */
  readonly history: {
    readonly past: readonly Marks[];
    readonly future: readonly Marks[];
  };
}

/** What is saved between visits (a type, so it is a `JsonValue`). */
export type SavedMarks = {
  /** One string per row: `#` filled, `x` crossed, `.` blank. */
  readonly marks: readonly string[];
};

export type LineStatus = 'open' | 'done' | 'error';

/** A fresh puzzle with every cell blank. */
export function newPuzzle(puzzle: Puzzle): GameState {
  const clues = cluesFor(puzzle.picture);
  return {
    puzzle,
    clues,
    marks: clues.rows.map(() => Array<Mark>(clues.cols.length).fill('blank')),
    history: { past: [], future: [] },
  };
}

export function marks(state: GameState): Marks {
  return state.marks;
}

/** Moves to new marks, which can be undone. */
function remember(state: GameState, next: Marks): GameState {
  const changed = next.some((row, r) =>
    row.some((mark, c) => mark !== state.marks[r]?.[c]),
  );
  if (!changed) return state;
  return {
    ...state,
    marks: next,
    history: { past: [...state.history.past, state.marks], future: [] },
  };
}

const inside = (state: GameState, { row, col }: Cell) =>
  row >= 0 &&
  row < state.clues.rows.length &&
  col >= 0 &&
  col < state.clues.cols.length;

/** Puts `mark` in one cell. */
export function setCell(state: GameState, cell: Cell, mark: Mark): GameState {
  if (!inside(state, cell)) return state;
  const next = state.marks.map((row, r) =>
    r === cell.row ? row.map((m, c) => (c === cell.col ? mark : m)) : row,
  );
  return remember(state, next);
}

/**
 * Paints a drag from `from` towards `to`, along `from`'s row or column
 * (whichever the drag mostly follows). `from` gets `mark`. Filling or
 * crossing paints only blank cells; `blank` clears only cells marked like
 * `from` was.
 */
export function paintLine(
  state: GameState,
  from: Cell,
  to: Cell,
  mark: Mark,
): GameState {
  if (!inside(state, from)) return state;
  const alongRow = Math.abs(to.col - from.col) >= Math.abs(to.row - from.row);
  const end = alongRow
    ? {
        row: from.row,
        col: Math.min(Math.max(to.col, 0), state.clues.cols.length - 1),
      }
    : {
        row: Math.min(Math.max(to.row, 0), state.clues.rows.length - 1),
        col: from.col,
      };
  const original = state.marks[from.row]?.[from.col] ?? 'blank';
  const onLine = (r: number, c: number) =>
    alongRow
      ? r === from.row &&
        c >= Math.min(from.col, end.col) &&
        c <= Math.max(from.col, end.col)
      : c === from.col &&
        r >= Math.min(from.row, end.row) &&
        r <= Math.max(from.row, end.row);
  const next = state.marks.map((row, r) =>
    row.map((m, c) => {
      if (!onLine(r, c)) return m;
      if (r === from.row && c === from.col) return mark;
      if (mark === 'blank') return m === original ? 'blank' : m;
      return m === 'blank' ? mark : m;
    }),
  );
  return remember(state, next);
}

export function undo(state: GameState): GameState {
  const previous = state.history.past.at(-1);
  if (!previous) return state;
  return {
    ...state,
    marks: previous,
    history: {
      past: state.history.past.slice(0, -1),
      future: [state.marks, ...state.history.future],
    },
  };
}

export function redo(state: GameState): GameState {
  const [next, ...rest] = state.history.future;
  if (!next) return state;
  return {
    ...state,
    marks: next,
    history: { past: [...state.history.past, state.marks], future: rest },
  };
}

const lineOf = (
  state: GameState,
  kind: 'row' | 'col',
  index: number,
): Mark[] =>
  kind === 'row'
    ? [...(state.marks[index] ?? [])]
    : state.marks.map((row) => row[index] ?? 'blank');

/**
 * `done` when a line's filled cells match its clue; `error` when its filled
 * and crossed cells leave no way to match it; otherwise `open`.
 */
export function lineStatus(
  state: GameState,
  kind: 'row' | 'col',
  index: number,
): LineStatus {
  const clue =
    (kind === 'row' ? state.clues.rows : state.clues.cols)[index] ?? [];
  const line = lineOf(state, kind, index);
  const runs = runsOf(line.map((m) => m === 'filled'));
  if (runs.length === clue.length && runs.every((run, i) => run === clue[i])) {
    return 'done';
  }
  const known = line.map((m): LineCell =>
    m === 'filled' ? 'filled' : m === 'crossed' ? 'empty' : 'unknown',
  );
  return solveLine(clue, known) ? 'open' : 'error';
}

/** Every row and column matches its clue. */
export function isSolved(state: GameState): boolean {
  return (
    state.clues.rows.every((_, r) => lineStatus(state, 'row', r) === 'done') &&
    state.clues.cols.every((_, c) => lineStatus(state, 'col', c) === 'done')
  );
}

const symbols: Record<Mark, string> = { blank: '.', filled: '#', crossed: 'x' };

/** What to save so `restore` can bring these marks back. */
export function serialize(state: GameState): SavedMarks {
  return {
    marks: state.marks.map((row) => row.map((m) => symbols[m]).join('')),
  };
}

/** Saved marks back on `puzzle`, or `undefined` if they don't fit it. */
export function restore(saved: unknown, puzzle: Puzzle): GameState | undefined {
  if (typeof saved !== 'object' || saved === null || !('marks' in saved))
    return undefined;
  const rows: unknown = saved.marks;
  const fresh = newPuzzle(puzzle);
  const width = fresh.clues.cols.length;
  if (
    !Array.isArray(rows) ||
    rows.length !== fresh.clues.rows.length ||
    !rows.every(
      (row): row is string =>
        typeof row === 'string' && row.length === width && /^[.#x]*$/.test(row),
    )
  ) {
    return undefined;
  }
  const marksBack = rows.map((row) =>
    row
      .split('')
      .map((c): Mark =>
        c === '#' ? 'filled' : c === 'x' ? 'crossed' : 'blank',
      ),
  );
  return { ...fresh, marks: marksBack };
}
