import { describe, expect, it } from 'vitest';
import {
  minesLeft,
  newGame,
  chord,
  open,
  solvesWithoutGuessing,
  restore,
  serialize,
  status,
  toggleFlag,
  view,
  type GameState,
} from './rules';

/**
 * A game from a drawing, one string per row: `.` hidden safe cell, `*` hidden
 * mine, `f` flag on a safe cell, `F` flag on a mine, `o` opened safe cell,
 * `X` the mine that went off.
 */
function board(...rows: string[]): GameState {
  const game = restore({ board: rows, placed: true, noGuess: false });
  if (!game) throw new Error('invalid test board');
  return game;
}

/** Repeatable randomness from a seed (mulberry32). */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where the mines are in a game, as drawn rows (`*` mine). */
const mineMap = (game: GameState) =>
  serialize(game).board.map((row) =>
    row.replace(/[^*FX]/g, '.').replace(/[FX]/g, '*'),
  );

describe('Minesweeper new game', () => {
  it.each([
    ['beginner', 9, 9, 10],
    ['intermediate', 16, 16, 40],
    ['expert', 16, 30, 99],
  ] as const)(
    'deals a %s board of %i×%i with %i mines',
    (level, rows, cols, mines) => {
      const game = newGame(level, { noGuess: false });

      expect(view(game)).toHaveLength(rows);
      expect(view(game)[0]).toHaveLength(cols);
      expect(
        view(game)
          .flat()
          .every((cell) => cell === 'hidden'),
      ).toBe(true);
      expect(minesLeft(game)).toBe(mines);
      expect(status(game)).toBe('ready');
    },
  );

  it('places the mines on the first open, never on or next to that cell', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const game = open(
        newGame('beginner', { noGuess: false }),
        { row: 4, col: 4 },
        seeded(seed),
      );
      const mines = mineMap(game);

      expect(mines.join('').split('*')).toHaveLength(11);
      expect(mines.slice(3, 6).map((row) => row.slice(3, 6))).toEqual([
        '...',
        '...',
        '...',
      ]);
      expect(view(game)[4]?.[4]).toBe(0);
      expect(status(game)).toBe('playing');
    }
  });

  it('keeps the first open safe in a corner too', () => {
    const game = open(
      newGame('expert', { noGuess: false }),
      { row: 0, col: 0 },
      seeded(9),
    );

    expect(view(game)[0]?.[0]).toBe(0);
  });
});

describe('Minesweeper rules', () => {
  it('shows how many mines touch each opened cell', () => {
    const game = board(
      'oooo', //
      'oo*o',
      'oooo',
      '*ooo',
    );

    expect(view(game)).toEqual([
      [0, 1, 1, 1],
      [0, 1, 'hidden', 1],
      [1, 2, 1, 1],
      ['hidden', 1, 0, 0],
    ]);
  });

  it('opens a numbered cell on its own', () => {
    const game = open(board('....', '.*..', '....', '....'), {
      row: 0,
      col: 0,
    });

    expect(view(game)[0]).toEqual([1, 'hidden', 'hidden', 'hidden']);
    expect(status(game)).toBe('playing');
  });

  it('opens every connected cell with no mines near, out to the numbers', () => {
    const game = open(
      board(
        '....', //
        '....',
        '...*',
        '...*',
      ),
      { row: 0, col: 0 },
    );

    expect(view(game)).toEqual([
      [0, 0, 0, 0],
      [0, 0, 1, 1],
      // Every safe cell is now open, so the game is won and the mines flagged.
      [0, 0, 2, 'flagged'],
      [0, 0, 2, 'flagged'],
    ]);
  });

  it('wins once every safe cell is open, flagging the mines left', () => {
    const game = open(board('.o', 'o*'), { row: 0, col: 0 });

    expect(status(game)).toBe('won');
    expect(view(game)).toEqual([
      [1, 1],
      [1, 'flagged'],
    ]);
  });

  it('loses on opening a mine, showing every mine and wrong flag', () => {
    const game = open(board('*o*', 'f.F'), { row: 0, col: 0 });

    expect(status(game)).toBe('lost');
    expect(view(game)).toEqual([
      ['exploded', 3, 'mine'],
      ['wrong-flag', 'hidden', 'flagged'],
    ]);
  });

  it('never opens a flagged cell, by click or by a spreading open', () => {
    const flagged = board('f.', '..', '.*');

    expect(open(flagged, { row: 0, col: 0 })).toBe(flagged);
    expect(view(open(flagged, { row: 0, col: 1 }))[0]).toEqual(['flagged', 0]);
  });

  it('ignores every action once the game is over', () => {
    const lost = open(board('*.', '..'), { row: 0, col: 0 });

    expect(open(lost, { row: 1, col: 1 })).toBe(lost);
  });
});

describe('Minesweeper no-guessing solver', () => {
  it('clears a board where every step follows from one number', () => {
    expect(
      solvesWithoutGuessing(board('...', '...', '..*'), { row: 0, col: 0 }),
    ).toBe(true);
  });

  it('clears a board that needs two numbers compared', () => {
    // After the first open the bottom row reads 1, 2, 1 over three hidden
    // cells: only comparing the 1 and the 2 shows the right corner is a mine.
    expect(
      solvesWithoutGuessing(board('...', '...', '*.*'), { row: 0, col: 0 }),
    ).toBe(true);
  });

  it('gives up on a 50/50 between two cells', () => {
    expect(
      solvesWithoutGuessing(board('..', '..', '*.'), { row: 0, col: 0 }),
    ).toBe(false);
  });

  it.each(['beginner', 'intermediate', 'expert'] as const)(
    'deals only logic-solvable %s boards when no-guessing is on',
    (level) => {
      for (const seed of [1, 2, 3]) {
        const start = { row: 4, col: 4 };
        const game = open(
          newGame(level, { noGuess: true }),
          start,
          seeded(seed),
        );

        expect(solvesWithoutGuessing(game, start)).toBe(true);
        expect(minesLeft(game)).toBe(
          newGame(level, { noGuess: true }).mineCount,
        );
      }
    },
  );
});

describe('Minesweeper flags and chords', () => {
  it('flags and unflags a hidden cell, counting mines left', () => {
    const game = board('*.', '..');
    const flagged = toggleFlag(game, { row: 0, col: 1 });

    expect(minesLeft(game)).toBe(1);
    expect(view(flagged)[0]).toEqual(['hidden', 'flagged']);
    expect(minesLeft(flagged)).toBe(0);
    expect(view(toggleFlag(flagged, { row: 0, col: 1 }))[0]).toEqual([
      'hidden',
      'hidden',
    ]);
  });

  it('cannot flag an opened cell', () => {
    const game = board('*o', '..');

    expect(toggleFlag(game, { row: 0, col: 1 })).toBe(game);
  });

  it('chords a number with as many flags as mines, opening the rest around it', () => {
    const game = chord(board('F...', '.o..', '....', '...*'), {
      row: 1,
      col: 1,
    });

    expect(view(game)).toEqual([
      ['flagged', 1, 0, 0],
      [1, 1, 0, 0],
      [0, 0, 1, 1],
      [0, 0, 1, 'flagged'],
    ]);
    expect(status(game)).toBe('won');
  });

  it('does nothing when the flags around a number do not match it', () => {
    const game = board('*..', '.o.', '...');

    expect(chord(game, { row: 1, col: 1 })).toBe(game);
  });

  it('loses when a chord opens a mine behind a wrong flag', () => {
    const game = chord(board('f*.', '.o.', '...'), { row: 1, col: 1 });

    expect(status(game)).toBe('lost');
    expect(view(game)[0]).toEqual(['wrong-flag', 'exploded', 'hidden']);
  });
});

describe('Minesweeper saved games', () => {
  it('restores a saved game as it was', () => {
    const game = toggleFlag(
      open(board('*...', '....', '..*.'), { row: 0, col: 3 }),
      {
        row: 0,
        col: 0,
      },
    );
    const restored = restore(serialize(game));

    expect(restored && view(restored)).toEqual(view(game));
    expect(restored && minesLeft(restored)).toBe(minesLeft(game));
    expect(restored && status(restored)).toBe('playing');
  });

  it('restores a game that has not placed its mines yet', () => {
    const restored = restore(
      serialize(newGame('intermediate', { noGuess: true })),
    );

    expect(restored && status(restored)).toBe('ready');
    expect(restored && minesLeft(restored)).toBe(40);
  });

  it.each([
    ['nothing', undefined],
    ['a number', 7],
    [
      'rows of different lengths',
      { board: ['...', '..'], placed: true, noGuess: false },
    ],
    ['unknown cell marks', { board: ['.?'], placed: true, noGuess: false }],
    [
      'two exploded mines',
      { board: ['XX', '..'], placed: true, noGuess: false },
    ],
    [
      'an unplaced board without a mine count',
      { board: ['..'], placed: false, noGuess: false },
    ],
  ])('rejects %s', (_, saved) => {
    expect(restore(saved)).toBeUndefined();
  });
});
