import { describe, expect, it } from 'vitest';
import { parseGrid } from './solver.ts';
import {
  erase,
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
    [...euler01Solution].forEach((digit, index) => {
      game = place(game, index, Number(digit));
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
