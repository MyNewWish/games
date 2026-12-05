/** Returns a number in [0, 1), like `Math.random`. */
export type Random = () => number;

export interface Cell {
  readonly row: number;
  readonly col: number;
}

/**
 * What the player sees in one cell: a number (0–8) for an opened cell; once
 * the game is lost, every mine shows, the one that went off is `exploded`
 * and flags on safe cells are `wrong-flag`.
 */
export type CellView =
  number | 'hidden' | 'flagged' | 'mine' | 'exploded' | 'wrong-flag';

export type Status = 'ready' | 'playing' | 'won' | 'lost';

export interface GameState {
  readonly rows: number;
  readonly cols: number;
  readonly mineCount: number;
  /** Mines are placed on the first open; until then every entry is false. */
  readonly placed: boolean;
  /** Indexed `row * cols + col`. */
  readonly mines: readonly boolean[];
  readonly opened: readonly boolean[];
  readonly flagged: readonly boolean[];
  /** The mine that went off, if the game is lost. */
  readonly exploded: number | undefined;
  readonly noGuess: boolean;
}

/** What is saved between visits (a type, so it is a `JsonValue`). */
export type SavedGame = {
  /** One string per row, drawn like the cells; see `restore`. */
  readonly board: readonly string[];
  readonly placed: boolean;
  readonly noGuess: boolean;
  /** Needed only before mines are placed. */
  readonly mineCount?: number;
};

export type Difficulty = 'beginner' | 'intermediate' | 'expert';

export const difficulties: Readonly<
  Record<
    Difficulty,
    { readonly rows: number; readonly cols: number; readonly mines: number }
  >
> = {
  beginner: { rows: 9, cols: 9, mines: 10 },
  intermediate: { rows: 16, cols: 16, mines: 40 },
  expert: { rows: 16, cols: 30, mines: 99 },
};

export interface GameOptions {
  /** Deal only boards that logic can clear from the first open. */
  readonly noGuess: boolean;
}

/** A fresh board with every cell hidden; the mines arrive on the first open. */
export function newGame(level: Difficulty, options: GameOptions): GameState {
  const { rows, cols, mines } = difficulties[level];
  const none = Array<boolean>(rows * cols).fill(false);
  return {
    rows,
    cols,
    mineCount: mines,
    placed: false,
    mines: none,
    opened: none,
    flagged: none,
    exploded: undefined,
    noGuess: options.noGuess,
  };
}

/** Mines minus flags placed (negative if the player over-flags). */
export function minesLeft(state: GameState): number {
  return state.mineCount - state.flagged.filter(Boolean).length;
}

/** How many times a no-guessing deal may move a mine before keeping the board. */
const NO_GUESS_REPAIRS = 3000;

/** Places the mines at random, keeping `start` (and, room allowing, its neighbours) clear. */
function dealMines(state: GameState, start: number, random: Random): boolean[] {
  const clear = new Set([start, ...neighbours(state, start)]);
  if (state.rows * state.cols - clear.size < state.mineCount) {
    clear.clear();
    clear.add(start);
  }
  const spots = state.mines.map((_, i) => i).filter((i) => !clear.has(i));
  // A partial Fisher–Yates shuffle: the first `mineCount` spots get mines.
  for (let i = 0; i < state.mineCount; i++) {
    const j =
      i +
      Math.min(Math.floor(random() * (spots.length - i)), spots.length - i - 1);
    [spots[i], spots[j]] = [spots[j] ?? 0, spots[i] ?? 0];
  }
  const mines = state.mines.map(() => false);
  for (const spot of spots.slice(0, state.mineCount)) mines[spot] = true;
  return mines;
}

function placeMines(
  state: GameState,
  start: number,
  random: Random,
): GameState {
  let mines = dealMines(state, start, random);
  if (!state.noGuess) return { ...state, mines, placed: true };
  // Where logic gets stuck, move a mine from the edge of the cleared area to
  // a cell away from it, then try again from the start. With nowhere to
  // move it, deal again.
  const pick = (cells: readonly number[]) =>
    cells[Math.min(Math.floor(random() * cells.length), cells.length - 1)];
  for (let repair = 0; repair < NO_GUESS_REPAIRS; repair++) {
    const board = { ...state, mines, placed: true };
    const { opened, knownMine, solved } = solve(board, start);
    if (solved) break;
    const nearOpened = (i: number) =>
      neighbours(board, i).some((n) => opened[n]);
    const unknown = mines.flatMap((_, i) =>
      opened[i] || knownMine[i] || i === start ? [] : [i],
    );
    const from = pick(unknown.filter((i) => mines[i] && nearOpened(i)));
    const to = pick(unknown.filter((i) => !mines[i] && !nearOpened(i)));
    if (from === undefined || to === undefined) {
      mines = dealMines(state, start, random);
      continue;
    }
    mines[from] = false;
    mines[to] = true;
  }
  return { ...state, mines, placed: true };
}

/** Indexes of the up-to-eight cells touching `index`. */
function neighbours(state: GameState, index: number): number[] {
  const { rows, cols } = state;
  const row = Math.floor(index / cols);
  const col = index % cols;
  const found: number[] = [];
  for (let r = row - 1; r <= row + 1; r++) {
    for (let c = col - 1; c <= col + 1; c++) {
      if ((r !== row || c !== col) && r >= 0 && r < rows && c >= 0 && c < cols)
        found.push(r * cols + c);
    }
  }
  return found;
}

const minesNear = (state: GameState, index: number) =>
  neighbours(state, index).filter((n) => state.mines[n]).length;

function cellView(state: GameState, index: number): CellView {
  if (state.opened[index]) return minesNear(state, index);
  if (state.exploded === undefined) {
    return state.flagged[index] ? 'flagged' : 'hidden';
  }
  if (index === state.exploded) return 'exploded';
  if (state.flagged[index])
    return state.mines[index] ? 'flagged' : 'wrong-flag';
  return state.mines[index] ? 'mine' : 'hidden';
}

/** The board as the player sees it, `[row][col]`. */
export function view(state: GameState): CellView[][] {
  return Array.from({ length: state.rows }, (_, row) =>
    Array.from({ length: state.cols }, (_, col) =>
      cellView(state, row * state.cols + col),
    ),
  );
}

const safeCount = (state: GameState) =>
  state.rows * state.cols - state.mineCount;

export function status(state: GameState): Status {
  if (state.exploded !== undefined) return 'lost';
  if (!state.placed) return 'ready';
  const openedCount = state.opened.filter(Boolean).length;
  return openedCount === safeCount(state) ? 'won' : 'playing';
}

const isOver = (state: GameState) => {
  const now = status(state);
  return now === 'won' || now === 'lost';
};

const indexOf = (state: GameState, { row, col }: Cell): number | undefined =>
  row >= 0 && row < state.rows && col >= 0 && col < state.cols
    ? row * state.cols + col
    : undefined;

/**
 * Opens the given cells, spreading out from any with no mines near. Flagged
 * cells stay shut. A mine among them loses; the last safe cell wins and
 * flags every mine.
 */
function openCells(state: GameState, start: readonly number[]): GameState {
  const opened = [...state.opened];
  const mine = start.find((i) => state.mines[i] && !state.flagged[i]);
  if (mine !== undefined) return { ...state, exploded: mine };

  const queue = start.filter((i) => !opened[i] && !state.flagged[i]);
  for (const i of queue) opened[i] = true;
  while (queue.length > 0) {
    const index = queue.pop() ?? 0;
    if (minesNear(state, index) > 0) continue;
    for (const n of neighbours(state, index)) {
      if (opened[n] || state.flagged[n] || state.mines[n]) continue;
      opened[n] = true;
      queue.push(n);
    }
  }
  const next = { ...state, opened };
  return status(next) === 'won'
    ? { ...next, flagged: state.mines.map(Boolean) }
    : next;
}

/**
 * Opens a cell. The first open of a game places the mines (using `random`),
 * never on or next to that cell. Returns `state` itself when nothing
 * changes: a flagged or opened cell, or a finished game.
 */
export function open(
  state: GameState,
  cell: Cell,
  random: Random = Math.random,
): GameState {
  const index = indexOf(state, cell);
  if (index === undefined || isOver(state)) return state;
  if (state.opened[index] || state.flagged[index]) return state;
  const ready = state.placed ? state : placeMines(state, index, random);
  return openCells(ready, [index]);
}

/** A number's rule: exactly `mines` of these hidden cells are mines. */
interface Constraint {
  readonly cells: readonly number[];
  readonly mines: number;
}

/**
 * Whether a player could clear this board from `start` by logic alone, with
 * no guessing. It uses what each number says on its own, compares pairs of
 * numbers whose hidden cells overlap, and counts the mines left. Flags and opened cells in `state` are ignored.
 */
export function solvesWithoutGuessing(state: GameState, start: Cell): boolean {
  const first = indexOf(state, start);
  if (first === undefined || !state.placed || state.mines[first]) return false;
  return solve(state, first).solved;
}

/** Clears what logic can from `first`; see `solvesWithoutGuessing`. */
function solve(state: GameState, first: number) {
  const total = state.rows * state.cols;
  const around = Array.from({ length: total }, (_, i) => neighbours(state, i));
  const count = around.map(
    (cells) => cells.filter((n) => state.mines[n]).length,
  );
  const opened = Array<boolean>(total).fill(false);
  const knownMine = Array<boolean>(total).fill(false);
  const safe = total - state.mineCount;
  let openedCount = 0;
  let mineCount = 0;
  /** Opened numbers that may still tell us something. */
  const live = new Set<number>();

  const reveal = (index: number) => {
    const queue = [index];
    while (queue.length > 0) {
      const i = queue.pop() ?? 0;
      if (opened[i]) continue;
      opened[i] = true;
      openedCount++;
      live.add(i);
      for (const n of around[i] ?? []) if (opened[n]) live.add(n);
      if (count[i] === 0) queue.push(...(around[i] ?? []));
    }
  };
  const markMine = (index: number) => {
    if (knownMine[index]) return;
    knownMine[index] = true;
    mineCount++;
    for (const n of around[index] ?? []) if (opened[n]) live.add(n);
  };
  const isUnknown = (i: number) => !opened[i] && !knownMine[i];

  /** What opened number `i` still says about its unknown neighbours. */
  const ruleOf = (i: number): Constraint => {
    const cells = (around[i] ?? []).filter(isUnknown);
    const flagged = (around[i] ?? []).filter((n) => knownMine[n]).length;
    return { cells, mines: (count[i] ?? 0) - flagged };
  };

  /** Applies a rule that `cells` hold `mines` mines; true if it settled any. */
  const settle = (cells: readonly number[], mines: number): boolean => {
    if (cells.length === 0) return false;
    if (mines === 0) {
      for (const cell of cells) reveal(cell);
      return true;
    }
    if (mines === cells.length) {
      for (const cell of cells) markMine(cell);
      return true;
    }
    return false;
  };

  /** Compares two numbers whose unknown cells overlap; true if it settled any. */
  const comparePair = (a: Constraint, b: Constraint): boolean => {
    const inB = new Set(b.cells);
    const onlyA = a.cells.filter((cell) => !inB.has(cell));
    const shared = a.cells.length - onlyA.length;
    if (shared === 0 || onlyA.length === 0) return false;
    // a's cells outside b hold a's mines minus those in the shared cells,
    // which number between `leastShared` and `mostShared`.
    const mostShared = Math.min(shared, b.mines);
    const leastShared = Math.max(0, b.mines - (b.cells.length - shared));
    if (a.mines - mostShared === onlyA.length)
      return settle(onlyA, onlyA.length);
    if (a.mines - leastShared === 0) return settle(onlyA, 0);
    return false;
  };

  reveal(first);
  while (openedCount < safe) {
    // Each number on its own, until nothing changes.
    while (live.size > 0) {
      const [i = 0] = live;
      live.delete(i);
      const rule = ruleOf(i);
      if (rule.cells.length === 0) continue;
      settle(rule.cells, rule.mines);
    }
    if (openedCount === safe) break;

    // Pairs of numbers sharing an unknown cell.
    let progress = false;
    const frontier = opened.flatMap((isOpen, i) =>
      isOpen && (around[i] ?? []).some(isUnknown) ? [i] : [],
    );
    for (const i of frontier) {
      const a = ruleOf(i);
      const partners = new Set<number>();
      for (const cell of a.cells) {
        for (const n of around[cell] ?? [])
          if (n !== i && opened[n]) partners.add(n);
      }
      for (const j of partners) {
        if (comparePair(a, ruleOf(j))) {
          progress = true;
          break;
        }
      }
      if (progress) break;
    }
    if (progress) continue;

    // The mines left over.
    const unknown = opened.flatMap((_, i) => (isUnknown(i) ? [i] : []));
    if (!settle(unknown, state.mineCount - mineCount)) break;
  }
  return { opened, knownMine, solved: openedCount === safe };
}

/** What to save so `restore` can bring this game back. */
export function serialize(state: GameState): SavedGame {
  const board = Array.from({ length: state.rows }, (_, row) =>
    Array.from({ length: state.cols }, (_, col) => {
      const i = row * state.cols + col;
      if (i === state.exploded) return 'X';
      if (state.opened[i]) return 'o';
      if (state.flagged[i]) return state.mines[i] ? 'F' : 'f';
      return state.mines[i] ? '*' : '.';
    }).join(''),
  );
  const saved = { board, placed: state.placed, noGuess: state.noGuess };
  return state.placed ? saved : { ...saved, mineCount: state.mineCount };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/**
 * A saved game back in play, or `undefined` if `saved` isn't a valid one.
 * Board characters: `.` hidden safe cell, `*` hidden mine, `f` flag on a
 * safe cell, `F` flag on a mine, `o` opened safe cell, `X` the mine that
 * went off.
 */
export function restore(saved: unknown): GameState | undefined {
  if (!isRecord(saved)) return undefined;
  const { board, placed, noGuess, mineCount } = saved;
  if (
    !Array.isArray(board) ||
    board.length === 0 ||
    typeof placed !== 'boolean' ||
    typeof noGuess !== 'boolean'
  ) {
    return undefined;
  }
  const first: unknown = board[0];
  if (typeof first !== 'string' || first.length === 0) return undefined;
  const cols = first.length;
  if (
    !board.every(
      (row): row is string =>
        typeof row === 'string' &&
        row.length === cols &&
        /^[.*fFoX]+$/.test(row),
    )
  ) {
    return undefined;
  }
  const cells = board.join('').split(''); // ASCII only, checked above
  const mines = cells.map((c) => c === '*' || c === 'F' || c === 'X');
  const opened = cells.map((c) => c === 'o');
  const flagged = cells.map((c) => c === 'f' || c === 'F');
  const explodedAt = cells.indexOf('X');
  const exploded = explodedAt === -1 ? undefined : explodedAt;
  if (cells.indexOf('X', explodedAt + 1) !== -1 && explodedAt !== -1) {
    return undefined;
  }

  let count = mines.filter(Boolean).length;
  if (!placed) {
    if (
      count > 0 ||
      opened.some(Boolean) ||
      typeof mineCount !== 'number' ||
      !Number.isInteger(mineCount) ||
      mineCount < 1 ||
      mineCount >= cells.length
    ) {
      return undefined;
    }
    count = mineCount;
  }
  return {
    rows: board.length,
    cols,
    mineCount: count,
    placed,
    mines,
    opened,
    flagged,
    exploded,
    noGuess,
  };
}

/** Flags a hidden cell, or takes its flag off. */
export function toggleFlag(state: GameState, cell: Cell): GameState {
  const index = indexOf(state, cell);
  if (index === undefined || isOver(state) || state.opened[index]) return state;
  const flagged = [...state.flagged];
  flagged[index] = !flagged[index];
  return { ...state, flagged };
}

/**
 * On an opened number with that many flags around it, opens every other
 * hidden cell around it. A wrong flag means a mine opens and the game is
 * lost. Otherwise returns `state` itself.
 */
export function chord(state: GameState, cell: Cell): GameState {
  const index = indexOf(state, cell);
  if (index === undefined || isOver(state) || !state.opened[index])
    return state;
  const around = neighbours(state, index);
  const flags = around.filter((n) => state.flagged[n]).length;
  const hidden = around.filter((n) => !state.opened[n] && !state.flagged[n]);
  if (flags !== minesNear(state, index) || hidden.length === 0) return state;
  return openCells(state, hidden);
}
