import { describe, expect, it } from 'vitest';
import {
  brokenCages,
  cageMet,
  clear,
  conflicts,
  countSolutions,
  solutionOf,
  enter,
  generatePuzzle,
  isSolved,
  newGame,
  notes,
  redo,
  resetPuzzle,
  restore,
  serialize,
  toggleNote,
  undo,
  values,
  type GameState,
  type Puzzle,
} from './rules';

/**
 * A 4×4 puzzle whose only solution (checked by brute force over all 576
 * 4×4 Latin squares) is
 *
 *   1 2 3 4
 *   3 4 1 2
 *   4 1 2 3
 *   2 3 4 1
 *
 * Cells are numbered row by row: 0–3 on the top row, 12–15 on the bottom.
 */
const worked: Puzzle = {
  size: 4,
  cages: [
    { cells: [0, 1], op: '+', target: 3 },
    { cells: [2, 3], op: '+', target: 7 },
    { cells: [4, 8], op: '+', target: 7 },
    { cells: [5, 9], op: '-', target: 3 },
    { cells: [6, 7], op: '/', target: 2 },
    { cells: [10, 11, 15], op: '*', target: 6 },
    { cells: [12, 13, 14], op: '*', target: 24 },
  ],
};

const answer = ['1234', '3412', '4123', '2341'];

/** Enters a drawing of digits (`.` leaves a cell alone), row by row. */
function fill(game: GameState, ...rows: string[]): GameState {
  let next = game;
  rows.forEach((text, row) => {
    text.split('').forEach((c, col) => {
      if (c !== '.') next = enter(next, { row, col }, Number(c));
    });
  });
  return next;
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

describe('Mathdoku cage arithmetic', () => {
  it.each([
    ['3−', { op: '-', target: 3 }, [1, 4], true],
    ['3− either way round', { op: '-', target: 3 }, [4, 1], true],
    ['2÷', { op: '/', target: 2 }, [2, 4], true],
    ['2÷ the other way', { op: '/', target: 2 }, [4, 2], true],
    ['12×', { op: '*', target: 12 }, [3, 4, 1], true],
    ['7+', { op: '+', target: 7 }, [3, 4], true],
    ['a wrong sum', { op: '+', target: 7 }, [2, 4], false],
    ['a wrong quotient', { op: '/', target: 3 }, [2, 4], false],
  ] as const)('checks %s', (_, rule, numbers, expected) => {
    expect(cageMet({ cells: numbers.map((_, i) => i), ...rule }, numbers)).toBe(
      expected,
    );
  });
});

describe('Mathdoku solver', () => {
  it('finds the one solution of the worked puzzle', () => {
    expect(countSolutions(worked, 2)).toBe(1);
  });

  it('counts both solutions of a puzzle that has two', () => {
    // Brute force over every 4×4 Latin square finds exactly two that fit:
    // 1234/3412/4321/2143 and 1234/3412/4123/2341.
    const twoWays: Puzzle = {
      size: 4,
      cages: [
        { cells: [0, 4], op: '/', target: 3 },
        { cells: [1, 2], op: '+', target: 5 },
        { cells: [3, 7], op: '/', target: 2 },
        { cells: [5, 6, 10], op: '*', target: 8 },
        { cells: [8, 12], op: '-', target: 2 },
        { cells: [9, 13], op: '-', target: 2 },
        { cells: [11, 15, 14], op: '*', target: 12 },
      ],
    };

    expect(countSolutions(twoWays, 5)).toBe(2);
  });

  it('gives the solution of the worked puzzle', () => {
    expect(solutionOf(worked)).toEqual(answer.join('').split('').map(Number));
  });

  it('stops counting at the limit for a puzzle with many solutions', () => {
    // Every row a 10+ cage: any 4×4 Latin square fits.
    const loose: Puzzle = {
      size: 4,
      cages: [0, 1, 2, 3].map((row) => ({
        cells: [0, 1, 2, 3].map((col) => row * 4 + col),
        op: '+' as const,
        target: 10,
      })),
    };

    expect(countSolutions(loose, 2)).toBe(2);
  });
});

describe('Mathdoku play', () => {
  it('starts with an empty grid', () => {
    expect(values(newGame(worked))).toEqual([
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ]);
  });

  it('is solved once the grid is filled correctly', () => {
    const game = fill(newGame(worked), ...answer);

    expect(isSolved(game)).toBe(true);
    expect(conflicts(game)).toEqual([]);
  });

  it('marks numbers repeated in a row or column', () => {
    const game = fill(newGame(worked), '1..1', '.', '.', '1...');

    expect(conflicts(game).sort((a, b) => a - b)).toEqual([0, 3, 12]);
    expect(conflicts(clear(game, { row: 0, col: 0 }))).toEqual([]);
  });

  it('breaks a full cage that misses its target, but not a partly filled one', () => {
    const partial = fill(newGame(worked), '2');
    const full = fill(newGame(worked), '13');

    expect(brokenCages(partial)).toEqual([]);
    expect(brokenCages(full)).toEqual([0]);
  });

  it('is not solved by a full grid with a broken cage', () => {
    // A Latin square that misses several cages.
    const game = fill(newGame(worked), '4321', '1234', '2143', '3412');

    expect(isSolved(game)).toBe(false);
  });

  it('adds and removes notes, and an entered number clears matching notes in its row and column', () => {
    let game = toggleNote(newGame(worked), { row: 0, col: 1 }, 3);
    game = toggleNote(game, { row: 0, col: 1 }, 2);
    game = toggleNote(game, { row: 2, col: 0 }, 3);
    game = toggleNote(game, { row: 1, col: 1 }, 3);

    expect(notes(game, { row: 0, col: 1 })).toEqual([2, 3]);
    expect(
      notes(toggleNote(game, { row: 0, col: 1 }, 2), { row: 0, col: 1 }),
    ).toEqual([3]);

    const entered = enter(game, { row: 0, col: 0 }, 3);
    expect(notes(entered, { row: 0, col: 1 })).toEqual([2]);
    expect(notes(entered, { row: 2, col: 0 })).toEqual([]);
    expect(notes(entered, { row: 1, col: 1 })).toEqual([3]);
  });

  it('undoes and redoes entries and notes; a new entry ends the redo trail', () => {
    const one = enter(newGame(worked), { row: 0, col: 0 }, 1);
    const two = toggleNote(one, { row: 0, col: 1 }, 2);

    expect(notes(undo(two), { row: 0, col: 1 })).toEqual([]);
    expect(values(undo(undo(two)))[0]).toEqual([0, 0, 0, 0]);
    expect(notes(redo(undo(two)), { row: 0, col: 1 })).toEqual([2]);
    const branched = enter(undo(two), { row: 3, col: 3 }, 1);
    expect(redo(branched)).toBe(branched);
  });

  it('shows single-cell cages as givens that cannot be changed and survive a reset', () => {
    const withGiven: Puzzle = {
      size: 4,
      cages: [{ cells: [0], op: '=', target: 1 }, ...worked.cages.slice(1)],
    };
    const game = newGame(withGiven);

    expect(values(game)[0]?.[0]).toBe(1);
    expect(enter(game, { row: 0, col: 0 }, 2)).toBe(game);
    const played = fill(game, '.2', '3');
    expect(values(resetPuzzle(played))).toEqual(values(game));
  });

  it('ignores numbers outside 1 to the grid size', () => {
    const game = newGame(worked);

    expect(enter(game, { row: 0, col: 0 }, 5)).toBe(game);
    expect(enter(game, { row: 0, col: 0 }, 0)).toBe(game);
  });

  it('restores a saved game with its puzzle, numbers and notes', () => {
    const game = toggleNote(fill(newGame(worked), '12'), { row: 1, col: 0 }, 4);
    const restored = restore(JSON.parse(JSON.stringify(serialize(game))));

    expect(restored && values(restored)).toEqual(values(game));
    expect(restored && notes(restored, { row: 1, col: 0 })).toEqual([4]);
    expect(restored?.puzzle).toEqual(worked);
  });

  it.each([
    ['nothing', undefined],
    [
      'a puzzle with cages that miss cells',
      { size: 4, cages: [], values: [], notes: [] },
    ],
    [
      'numbers out of range',
      { ...serialize(newGame(worked)), values: Array<number>(16).fill(9) },
    ],
  ])('rejects %s as a saved game', (_, saved) => {
    expect(restore(saved)).toBeUndefined();
  });
});

describe('Mathdoku puzzle generator', () => {
  it.each([4, 5, 6, 7])(
    'makes puzzles %i wide with one solution and sound cages',
    (size) => {
      for (const seed of [1, 2, 3]) {
        const puzzle = generatePuzzle(size, seeded(seed));
        const covered = puzzle.cages
          .flatMap((cage) => cage.cells)
          .sort((a, b) => a - b);

        expect(puzzle.size).toBe(size);
        expect(covered).toEqual(
          Array.from({ length: size * size }, (_, i) => i),
        );
        for (const cage of puzzle.cages) {
          expect(cage.cells.length).toBeLessThanOrEqual(4);
          if (cage.op === '-' || cage.op === '/')
            expect(cage.cells).toHaveLength(2);
          if (cage.op === '=') expect(cage.cells).toHaveLength(1);
          // Each cage is one connected piece.
          const inCage = new Set(cage.cells);
          const queue = cage.cells.slice(0, 1);
          const reached = new Set(queue);
          for (const cell of queue) {
            const col = cell % size;
            const touching = [cell - size, cell + size];
            if (col > 0) touching.push(cell - 1);
            if (col < size - 1) touching.push(cell + 1);
            for (const next of touching) {
              if (inCage.has(next) && !reached.has(next)) {
                reached.add(next);
                queue.push(next);
              }
            }
          }
          expect(reached.size).toBe(cage.cells.length);
        }
        expect(countSolutions(puzzle, 2)).toBe(1);

        // The solution is a Latin square that meets every cage, and ÷ cages
        // divide exactly.
        const solution = solutionOf(puzzle) ?? [];
        const lines = Array.from({ length: size }, (_, i) => [
          solution.slice(i * size, i * size + size),
          solution.filter((_, cell) => cell % size === i),
        ]).flat();
        for (const line of lines) {
          expect([...line].sort((a, b) => a - b)).toEqual(
            Array.from({ length: size }, (_, i) => i + 1),
          );
        }
        for (const cage of puzzle.cages) {
          const numbers = cage.cells.map((cell) => solution[cell] ?? 0);
          expect(cageMet(cage, numbers)).toBe(true);
          if (cage.op === '/') {
            expect(Math.max(...numbers) % Math.min(...numbers)).toBe(0);
          }
        }
      }
    },
  );
});
