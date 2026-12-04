/** Returns a number in [0, 1), like `Math.random`. */
export type Random = () => number;

export type Direction = 'up' | 'down' | 'left' | 'right';

export const SIZE = 4;

/** Making this tile wins the game. */
export const WIN_VALUE = 2048;

export interface Tile {
  /** Stable while the tile slides, so the renderer can animate it. */
  readonly id: number;
  readonly value: number;
  /** Set on a tile made by a merge in the last move: the two tiles' ids. */
  readonly mergedFrom?: readonly [number, number];
}

/** `board[row][col]`, row 0 at the top; `null` is an empty cell. */
export type Board = readonly (readonly (Tile | null)[])[];

export interface GameState {
  readonly board: Board;
  readonly score: number;
  /** Reached 2048 at some point in this game. */
  readonly won: boolean;
  /** Chose to keep going after winning. */
  readonly keepPlaying: boolean;
  /** No move is possible. */
  readonly over: boolean;
  readonly nextId: number;
}

/** What is saved between visits (a type, so it is a `JsonValue`). */
export type SavedGame = {
  readonly cells: readonly (readonly number[])[];
  readonly score: number;
  readonly won: boolean;
  readonly keepPlaying: boolean;
};

const emptyBoard = (): (Tile | null)[][] =>
  Array.from({ length: SIZE }, () => Array<Tile | null>(SIZE).fill(null));

/** Puts a 2 (90%) or a 4 in a random empty cell, if there is one. */
function spawn(state: GameState, random: Random): GameState {
  const empty: [number, number][] = [];
  state.board.forEach((cells, row) => {
    cells.forEach((tile, col) => {
      if (!tile) empty.push([row, col]);
    });
  });
  if (empty.length === 0) return state;
  const value = random() < 0.9 ? 2 : 4;
  const [row, col] = empty[
    Math.min(Math.floor(random() * empty.length), empty.length - 1)
  ] ?? [0, 0];
  const board = state.board.map((cells) => [...cells]);
  const target = board[row];
  if (target) target[col] = { id: state.nextId, value };
  return { ...state, board, nextId: state.nextId + 1 };
}

/** A fresh game: an empty board with two random tiles. */
export function newGame(random: Random): GameState {
  const empty: GameState = {
    board: emptyBoard(),
    score: 0,
    won: false,
    keepPlaying: false,
    over: false,
    nextId: 1,
  };
  return spawn(spawn(empty, random), random);
}

/** The cells of each line, in order from the edge the tiles slide towards. */
function lines(direction: Direction): [number, number][][] {
  const indexes = Array.from({ length: SIZE }, (_, i) => i);
  const reversed = [...indexes].reverse();
  switch (direction) {
    case 'left':
      return indexes.map((row) => indexes.map((col) => [row, col]));
    case 'right':
      return indexes.map((row) => reversed.map((col) => [row, col]));
    case 'up':
      return indexes.map((col) => indexes.map((row) => [row, col]));
    case 'down':
      return indexes.map((col) => reversed.map((row) => [row, col]));
  }
}

/**
 * Slides every tile as far as it goes in `direction`. Two equal tiles that
 * meet merge into one worth their sum, which scores that sum; a tile made by
 * a merge doesn't merge again in the same move. If anything moved, a new tile
 * spawns. Does nothing once the game is over or won (until `keepPlaying`).
 */
export function move(
  state: GameState,
  direction: Direction,
  random: Random,
): GameState {
  if (isFinished(state)) return state;

  const board = emptyBoard();
  let { score, won, nextId } = state;

  for (const line of lines(direction)) {
    const tiles = line.flatMap(([row, col]) => {
      const tile = state.board[row]?.[col];
      return tile ? [tile] : [];
    });
    const slid: Tile[] = [];
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      const following = tiles[i + 1];
      if (!tile) continue;
      if (following && following.value === tile.value) {
        const value = tile.value * 2;
        slid.push({
          id: nextId++,
          value,
          mergedFrom: [tile.id, following.id],
        });
        score += value;
        if (value === WIN_VALUE) won = true;
        i++;
      } else {
        slid.push({ id: tile.id, value: tile.value });
      }
    }
    slid.forEach((tile, i) => {
      const [row, col] = line[i] ?? [0, 0];
      const cells = board[row];
      if (cells) cells[col] = tile;
    });
  }

  const after: GameState = { ...state, board, score, won, nextId };
  const moved = values(after).some((cells, row) =>
    cells.some((value, col) => value !== (state.board[row]?.[col]?.value ?? 0)),
  );
  if (!moved) return state;

  const spawned = spawn(after, random);
  return { ...spawned, over: !canMove(spawned.board) };
}

/** Whether any move would change the board. */
function canMove(board: Board): boolean {
  return board.some((cells, row) =>
    cells.some((tile, col) => {
      if (!tile) return true;
      const right = cells[col + 1];
      const below = board[row + 1]?.[col];
      return right?.value === tile.value || below?.value === tile.value;
    }),
  );
}

/** Over, or won and not yet chosen to keep going: moves do nothing. */
export function isFinished(state: GameState): boolean {
  return state.over || (state.won && !state.keepPlaying);
}

/** After winning: carry on playing past 2048. */
export function keepPlaying(state: GameState): GameState {
  return { ...state, keepPlaying: true };
}

/** The board as numbers, row by row; 0 is an empty cell. */
export function values(state: GameState): number[][] {
  return state.board.map((cells) => cells.map((tile) => tile?.value ?? 0));
}

/** What to save so `restore` can bring this game back. */
export function serialize(state: GameState): SavedGame {
  const { score, won, keepPlaying } = state;
  return { cells: values(state), score, won, keepPlaying };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** 0 (empty) or a power of two from 2 up. */
const isCellValue = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isSafeInteger(value) &&
  (value === 0 || (value >= 2 && Number.isInteger(Math.log2(value))));

const isCells = (value: unknown): value is number[][] =>
  Array.isArray(value) &&
  value.length === SIZE &&
  value.every(
    (row) =>
      Array.isArray(row) && row.length === SIZE && row.every(isCellValue),
  );

/** A saved game back in play, or `undefined` if `saved` isn't a valid one. */
export function restore(saved: unknown): GameState | undefined {
  if (!isRecord(saved)) return undefined;
  const { cells, score, won, keepPlaying } = saved;
  if (
    !isCells(cells) ||
    typeof score !== 'number' ||
    !Number.isInteger(score) ||
    score < 0 ||
    typeof won !== 'boolean' ||
    typeof keepPlaying !== 'boolean'
  ) {
    return undefined;
  }
  let nextId = 1;
  const board = cells.map((row) =>
    row.map((value) => (value === 0 ? null : { id: nextId++, value })),
  );
  return { board, score, won, keepPlaying, over: !canMove(board), nextId };
}
