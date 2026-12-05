import { describe, expect, it } from 'vitest';
import {
  cluesFor,
  isSolved,
  lineStatus,
  marks,
  newPuzzle,
  paintLine,
  redo,
  restore,
  serialize,
  setCell,
  solveLine,
  solvesByLogic,
  undo,
  type GameState,
} from './rules';

/** A line from a drawing: `#` filled, `x` known empty, `.` unknown. */
const line = (text: string) =>
  text
    .split('')
    .map((c) => (c === '#' ? 'filled' : c === 'x' ? 'empty' : 'unknown'));

/** A solved line back as a drawing, or `undefined` if it can't fit its clue. */
const solve = (clue: number[], text: string) =>
  solveLine(clue, line(text))
    ?.map((cell) => (cell === 'filled' ? '#' : cell === 'empty' ? 'x' : '.'))
    .join('');

describe('Nonogram clues', () => {
  it('lists the runs of filled cells in each row and column, in order', () => {
    const clues = cluesFor(['##.#', '....', '#..#']);

    expect(clues.rows).toEqual([[2, 1], [], [1, 1]]);
    expect(clues.cols).toEqual([[1, 1], [1], [], [1, 1]]);
  });
});

describe('Nonogram line solver', () => {
  it('fills the middle of a 3 in 5 cells, where every placement overlaps', () => {
    expect(solve([3], '.....')).toBe('..#..');
  });

  it('fills a whole line whose clue leaves no room to move', () => {
    expect(solve([2, 2], '.....')).toBe('##x##');
  });

  it('crosses out every cell of a line with no runs', () => {
    expect(solve([], '....')).toBe('xxxx');
  });

  it('works around a known empty cell that splits the line', () => {
    // A 3 can't fit in the two cells before the cross, so it sits after it.
    expect(solve([3], '..x....')).toBe('xxx.##.');
  });

  it('crosses out cells too far from a known filled cell', () => {
    expect(solve([2], '...#...')).toBe('xx.#.xx');
  });

  it('reports a line that cannot match its clue', () => {
    expect(solve([2], '#x#')).toBeUndefined();
    expect(solve([1], '##.')).toBeUndefined();
  });
});

describe('Nonogram puzzle solver', () => {
  it('solves a picture that line logic alone pins down', () => {
    expect(solvesByLogic(['#.', '##'])).toBe(true);
  });

  it('cannot solve a picture whose clues fit two pictures', () => {
    // Rows [1], [1] and columns [1], [1] fit both diagonals.
    expect(solvesByLogic(['#.', '.#'])).toBe(false);
  });
});

/** A 3×3 plus sign: rows [1], [3], [1]; columns the same. */
const plus = { id: 'plus', name: 'Plus', picture: ['.#.', '###', '.#.'] };

/** Marks as a drawing: `#` filled, `x` crossed, `.` blank. */
const drawn = (game: GameState) =>
  marks(game).map((row) =>
    row
      .map((m) => (m === 'filled' ? '#' : m === 'crossed' ? 'x' : '.'))
      .join(''),
  );

/** Fills every `#` and crosses every `x` of a drawing, one cell at a time. */
function play(game: GameState, ...rows: string[]): GameState {
  let next = game;
  rows.forEach((text, row) => {
    text.split('').forEach((c, col) => {
      if (c === '#') next = setCell(next, { row, col }, 'filled');
      if (c === 'x') next = setCell(next, { row, col }, 'crossed');
    });
  });
  return next;
}

describe('Nonogram play', () => {
  it('starts with every cell blank and the clues to solve', () => {
    const game = newPuzzle(plus);

    expect(drawn(game)).toEqual(['...', '...', '...']);
    expect(game.clues.rows).toEqual([[1], [3], [1]]);
    expect(isSolved(game)).toBe(false);
  });

  it('marks a row done once its filled cells match the clue', () => {
    const game = play(newPuzzle(plus), '...', '###');

    expect(lineStatus(game, 'row', 1)).toBe('done');
    expect(lineStatus(game, 'row', 0)).toBe('open');
    expect(lineStatus(game, 'col', 1)).toBe('open');
  });

  it('flags a line that can no longer match its clue', () => {
    expect(lineStatus(play(newPuzzle(plus), '##.'), 'row', 0)).toBe('error');
    // Crossing the middle of row 1 leaves no room for its 3.
    expect(lineStatus(play(newPuzzle(plus), '...', '.x.'), 'row', 1)).toBe(
      'error',
    );
  });

  it('is solved when every line matches, crosses or not', () => {
    const game = play(newPuzzle(plus), 'x#x', '###', '.#.');

    expect(isSolved(game)).toBe(true);
  });

  it('counts any picture that fits the clues as solved', () => {
    const twoWays = { id: 'diagonal', name: 'Diagonal', picture: ['#.', '.#'] };

    expect(isSolved(play(newPuzzle(twoWays), '.#', '#.'))).toBe(true);
  });

  it('paints a drag along the row or column it started in, over blank cells only', () => {
    const game = setCell(newPuzzle(plus), { row: 1, col: 0 }, 'crossed');
    // A drag mostly downwards stays in column 0.
    const painted = paintLine(
      game,
      { row: 0, col: 0 },
      { row: 2, col: 1 },
      'filled',
    );

    expect(drawn(painted)).toEqual(['#..', 'x..', '#..']);
  });

  it('clears a drag that starts on a filled cell, leaving crosses', () => {
    const game = play(newPuzzle(plus), '##x');
    const cleared = paintLine(
      game,
      { row: 0, col: 0 },
      { row: 0, col: 2 },
      'blank',
    );

    expect(drawn(cleared)).toEqual(['..x', '...', '...']);
  });

  it('undoes and redoes marks, and a new mark ends the redo trail', () => {
    const one = setCell(newPuzzle(plus), { row: 0, col: 0 }, 'filled');
    const two = setCell(one, { row: 0, col: 1 }, 'crossed');

    expect(drawn(undo(two))[0]).toBe('#..');
    expect(drawn(redo(undo(two)))[0]).toBe('#x.');
    const branched = setCell(undo(two), { row: 0, col: 2 }, 'filled');
    expect(redo(branched)).toBe(branched);
    expect(undo(newPuzzle(plus)).history.past).toHaveLength(0);
  });

  it('restores saved marks for the same puzzle', () => {
    const game = play(newPuzzle(plus), 'x#.', '###');
    const restored = restore(serialize(game), plus);

    expect(restored && drawn(restored)).toEqual(['x#.', '###', '...']);
  });

  it.each([
    ['nothing', undefined],
    ['the wrong size', { marks: ['..', '..'] }],
    ['unknown marks', { marks: ['..?', '...', '...'] }],
  ])('rejects %s as saved marks', (_, saved) => {
    expect(restore(saved, plus)).toBeUndefined();
  });
});
