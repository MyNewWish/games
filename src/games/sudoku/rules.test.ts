import { describe, expect, it } from 'vitest';
import { parseGrid, solve } from './solver.ts';
import {
  erase,
  hint,
  isGiven,
  newGame,
  place,
  readDifficulty,
  restore,
  resume,
  serialize,
  startGame,
  status,
  valueAt,
  type GameState,
} from './rules.ts';

/** Project Euler problem 96, grid 01, and its published solution. */
const euler01 =
  '003020600900305001001806400008102900700000008006708200002609500800203009005010300';
const euler01Solution =
  '483921657967345821251876493548132976729564138136798245372689514814253769695417382';

function grid(text: string) {
  const parsed = parseGrid(text);
  if (!parsed) throw new Error('invalid test grid');
  return parsed;
}

const fresh = () =>
  startGame({ givens: grid(euler01), solution: grid(euler01Solution) }, 'easy');

/** Cell index from 1-based row and column. */
const at = (row: number, col: number) => (row - 1) * 9 + (col - 1);

describe('place', () => {
  it('puts a digit in an empty cell', () => {
    const game = place(fresh(), at(1, 1), 4);
    expect(valueAt(game, at(1, 1))).toBe(4);
  });

  it('replaces a player digit', () => {
    const game = place(place(fresh(), at(1, 1), 4), at(1, 1), 7);
    expect(valueAt(game, at(1, 1))).toBe(7);
  });

  it('never changes a given', () => {
    // r1c3 holds the clue 3.
    const game = place(fresh(), at(1, 3), 5);
    expect(valueAt(game, at(1, 3))).toBe(3);
  });
});

describe('erase', () => {
  it('clears a player digit', () => {
    const game = erase(place(fresh(), at(1, 1), 4), at(1, 1));
    expect(valueAt(game, at(1, 1))).toBe(0);
  });

  it('leaves a given alone', () => {
    expect(valueAt(erase(fresh(), at(1, 3)), at(1, 3))).toBe(3);
  });
});

/** Fills every empty cell with the published solution. */
function solved(): GameState {
  let game = fresh();
  grid(euler01Solution).forEach((digit, index) => {
    game = place(game, index, digit);
  });
  return game;
}

describe('status', () => {
  it('is not solved at the start', () => {
    expect(status(fresh()).solved).toBe(false);
  });

  it('is solved once every cell holds the solution', () => {
    expect(status(solved()).solved).toBe(true);
  });

  it('is not solved with one cell left empty', () => {
    expect(status(erase(solved(), at(1, 1))).solved).toBe(false);
  });

  it('is not solved when a full grid breaks the rules', () => {
    // r1c1 should be 4; 9 repeats in row 1.
    expect(status(place(solved(), at(1, 1), 9)).solved).toBe(false);
  });
});
describe('save and restore', () => {
  const midGame = () => place(place(fresh(), at(1, 1), 4), at(1, 2), 9);

  it('round-trips a game in progress through JSON', () => {
    const saved: unknown = JSON.parse(JSON.stringify(serialize(midGame())));
    expect(restore(saved)).toEqual(midGame());
  });

  it('keeps the difficulty', () => {
    const game = startGame(
      { givens: grid(euler01), solution: grid(euler01Solution) },
      'hard',
    );
    expect(restore(serialize(game))?.difficulty).toBe('hard');
  });

  const valid = () =>
    JSON.parse(JSON.stringify(serialize(midGame()))) as Record<string, unknown>;

  it.each([
    ['nothing', undefined],
    ['a string', 'sudoku'],
    ['an empty object', {}],
    ['an unknown difficulty', { ...valid(), difficulty: 'expert' }],
    ['short givens', { ...valid(), givens: euler01.slice(1) }],
    ['letters in the entries', { ...valid(), entries: 'x'.repeat(81) }],
    [
      'a solution that breaks the rules',
      { ...valid(), solution: '1'.repeat(81) },
    ],
    [
      'givens that disagree with the solution',
      // r1c1 is 4 in the solution.
      { ...valid(), givens: `5${euler01.slice(1)}`, entries: '0'.repeat(81) },
    ],
    [
      'an entry on top of a given',
      { ...valid(), entries: `003${'0'.repeat(78)}` },
    ],
    [
      'givens with more than one solution',
      {
        ...valid(),
        givens: '0'.repeat(81),
        entries: '0'.repeat(81),
      },
    ],
  ])('rejects %s', (_, saved) => {
    expect(restore(saved)).toBeUndefined();
  });
});

describe('hint', () => {
  it('points out a wrong player digit before filling anything', () => {
    // r1c2 should be 8; r1c1's 4 is right.
    const game = place(place(fresh(), at(1, 1), 4), at(1, 2), 5);
    const result = hint(game);
    expect(result.hint).toEqual({
      kind: 'mistake',
      index: at(1, 2),
      message: 'The 5 in row 1, column 2 is wrong.',
    });
    expect(result.state).toBe(game);
  });

  it('fills the only place for a digit in a box', () => {
    // Euler 01's top-left box: 6 is in rows 1 and 3 and in column 3, so r2c2
    // is its only place.
    const result = hint(fresh());
    expect(result.hint).toEqual({
      kind: 'fill',
      index: at(2, 2),
      digit: 6,
      technique: 'hidden single',
      message: 'Only place for 6 in this box.',
    });
    expect(valueAt(result.state, at(2, 2))).toBe(6);
  });

  it('is a player move like any other, so the cell can be erased', () => {
    const { state } = hint(fresh());
    expect(isGiven(state, at(2, 2))).toBe(false);
    expect(valueAt(erase(state, at(2, 2)), at(2, 2))).toBe(0);
  });

  it.each(['easy', 'medium', 'hard'] as const)(
    'always fills the right digit, all the way through a %s puzzle',
    (difficulty) => {
      let game = newGame(difficulty, seeded(7));
      for (let i = 0; i < 81 && !status(game).solved; i++) {
        const { state, hint: given } = hint(game);
        if (given?.kind !== 'fill') throw new Error('expected a fill');
        expect(given.digit).toBe(game.solution[given.index]);
        game = state;
      }
      expect(status(game).solved).toBe(true);
    },
  );

  it('names the techniques a harder step needs', () => {
    // SudokuWiki's "Naked Pairs" example: singles stall, so some step must
    // mention a pair.
    const givens = grid(
      '400000938032094100095300240370609004529001673604703090957008300003900400240030709',
    );
    const solution = solve(givens);
    if (!solution) throw new Error('expected a solution');
    let game = startGame({ givens, solution }, 'medium');
    const messages: string[] = [];
    while (!status(game).solved) {
      const result = hint(game);
      if (result.hint) messages.push(result.hint.message);
      game = result.state;
    }
    expect(messages.some((message) => / pair/.test(message))).toBe(true);
  });

  it('gives nothing once the puzzle is solved', () => {
    expect(hint(solved()).hint).toBeUndefined();
  });
});

function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('newGame', () => {
  it('starts an unsolved Easy game from a seed, the same every time', () => {
    let a = 1;
    const random = () => (a = (a * 16807) % 2147483647) / 2147483647;
    const game = newGame('easy', random);
    a = 1;
    expect(newGame('easy', random)).toEqual(game);
    expect(game.difficulty).toBe('easy');
    expect(status(game).solved).toBe(false);
  });
});

describe('resume', () => {
  it('gives back the saved game of the asked difficulty', () => {
    const game = place(fresh(), at(1, 1), 4);
    expect(resume(serialize(game), 'easy')).toEqual(game);
  });

  it('ignores a saved game of another difficulty', () => {
    expect(resume(serialize(fresh()), 'hard')).toBeUndefined();
  });

  it('ignores a solved game', () => {
    let game = fresh();
    grid(euler01Solution).forEach((digit, index) => {
      game = place(game, index, digit);
    });
    expect(status(game).solved).toBe(true);
    expect(resume(serialize(game), 'easy')).toBeUndefined();
  });

  it('ignores missing or damaged data', () => {
    expect(resume(undefined, 'easy')).toBeUndefined();
    expect(resume({ difficulty: 'easy' }, 'easy')).toBeUndefined();
  });
});

describe('readDifficulty', () => {
  it('reads Easy, Medium and Hard', () => {
    expect(readDifficulty('easy')).toBe('easy');
    expect(readDifficulty('medium')).toBe('medium');
    expect(readDifficulty('hard')).toBe('hard');
  });

  it('rejects anything else', () => {
    expect(readDifficulty('expert')).toBeUndefined();
    expect(readDifficulty(2)).toBeUndefined();
    expect(readDifficulty(undefined)).toBeUndefined();
  });
});
