import { describe, expect, it } from 'vitest';
import { seededRandom } from './generator.ts';
import { parseGrid, solve } from './solver.ts';
import {
  erase,
  hint,
  isGiven,
  newGame,
  notesAt,
  place,
  readDifficulty,
  restore,
  resume,
  serialize,
  startGame,
  status,
  toggleNote,
  undo,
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

describe('notes', () => {
  it('toggles a note on and off in an empty cell', () => {
    const noted = toggleNote(toggleNote(fresh(), at(1, 1), 7), at(1, 1), 4);
    expect(notesAt(noted, at(1, 1))).toEqual([4, 7]);
    expect(notesAt(toggleNote(noted, at(1, 1), 7), at(1, 1))).toEqual([4]);
  });

  it('never notes a given or a filled cell', () => {
    expect(notesAt(toggleNote(fresh(), at(1, 3), 5), at(1, 3))).toEqual([]);
    const filled = place(fresh(), at(1, 1), 4);
    expect(notesAt(toggleNote(filled, at(1, 1), 5), at(1, 1))).toEqual([]);
  });

  it('placing a digit clears that note from its row, column and box', () => {
    // r1c1 is placed. r1c9 shares the row, r9c1 the column, r2c2 the box;
    // r5c5 shares none of them.
    let game = fresh();
    for (const cell of [at(1, 9), at(9, 1), at(2, 2), at(5, 5)]) {
      game = toggleNote(toggleNote(game, cell, 4), cell, 8);
    }
    game = place(game, at(1, 1), 4);
    expect(notesAt(game, at(1, 9))).toEqual([8]);
    expect(notesAt(game, at(9, 1))).toEqual([8]);
    expect(notesAt(game, at(2, 2))).toEqual([8]);
    expect(notesAt(game, at(5, 5))).toEqual([4, 8]);
  });

  it('placing a digit clears the cell’s own notes; undo brings them back', () => {
    const noted = toggleNote(toggleNote(fresh(), at(1, 1), 4), at(1, 1), 7);
    const placed = place(noted, at(1, 1), 4);
    expect(notesAt(erase(placed, at(1, 1)), at(1, 1))).toEqual([]);
    expect(notesAt(undo(placed), at(1, 1))).toEqual([4, 7]);
  });

  it('erasing a cell with no digit clears its notes', () => {
    const noted = toggleNote(fresh(), at(1, 1), 7);
    expect(notesAt(erase(noted, at(1, 1)), at(1, 1))).toEqual([]);
  });
});

describe('undo', () => {
  it('steps back through every move, notes included', () => {
    const start = fresh();
    const noted = toggleNote(start, at(1, 9), 4);
    const placed = place(noted, at(1, 1), 4);
    const replaced = place(placed, at(1, 1), 5);
    expect(valueAt(undo(replaced), at(1, 1))).toBe(4);
    // Undoing the placement brings back the note it cleared.
    const beforePlace = undo(undo(replaced));
    expect(valueAt(beforePlace, at(1, 1))).toBe(0);
    expect(notesAt(beforePlace, at(1, 9))).toEqual([4]);
    expect(notesAt(undo(beforePlace), at(1, 9))).toEqual([]);
  });

  it('undoes an erase', () => {
    const erased = erase(place(fresh(), at(1, 1), 4), at(1, 1));
    expect(valueAt(undo(erased), at(1, 1))).toBe(4);
  });

  it('does nothing with no moves to undo', () => {
    const start = fresh();
    expect(undo(start)).toBe(start);
  });

  it('records nothing for a move that changes nothing', () => {
    const placed = place(fresh(), at(1, 1), 4);
    const again = place(erase(fresh(), at(1, 3)), at(1, 1), 4);
    expect(valueAt(undo(again), at(1, 1))).toBe(0);
    expect(placed).toEqual(again);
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
describe('status: clashes', () => {
  it('has none at the start', () => {
    expect(status(fresh()).clashes).toEqual([]);
  });

  it('marks an entry and the given it repeats in its row', () => {
    // r1c3 holds the clue 3.
    const game = place(fresh(), at(1, 1), 3);
    expect(status(game).clashes).toEqual([at(1, 1), at(1, 3)]);
  });

  it('marks two entries repeating in a column', () => {
    const game = place(place(fresh(), at(1, 1), 5), at(3, 1), 5);
    expect(status(game).clashes).toEqual([at(1, 1), at(3, 1)]);
  });

  it('marks two entries repeating in a box only', () => {
    // r1c2 and r3c1 share a box but not a row or column.
    const game = place(place(fresh(), at(1, 2), 5), at(3, 1), 5);
    expect(status(game).clashes).toEqual([at(1, 2), at(3, 1)]);
  });

  it('never marks a wrong entry that breaks no rule', () => {
    // r1c1 should be 4; 5 is wrong but nothing else in its row, column or box is 5.
    expect(status(place(fresh(), at(1, 1), 5)).clashes).toEqual([]);
  });
});

describe('status: completed units', () => {
  /** Row 1 from the solution, all but r1c1. */
  const rowAlmostDone = () => {
    let game = fresh();
    [8, 3, 9, 2, 1, 6, 5, 7].forEach((digit, i) => {
      game = place(game, at(1, i + 2), digit);
    });
    return game;
  };

  it('has none at the start', () => {
    expect(status(fresh()).completed).toEqual([]);
  });

  it('reports a row once its last cell is filled', () => {
    expect(status(rowAlmostDone()).completed).toEqual([]);
    expect(status(place(rowAlmostDone(), at(1, 1), 4)).completed).toEqual([
      { kind: 'row', index: 0 },
    ]);
  });

  it('never reports a full row that repeats a digit', () => {
    // 9 is already in r1c4.
    expect(status(place(rowAlmostDone(), at(1, 1), 9)).completed).toEqual([]);
  });

  it('reports a column and a box', () => {
    // Column 2 and the top-left box from the solution.
    const column = [8, 6, 5, 4, 2, 3, 7, 1, 9];
    const box = [4, 8, 3, 9, 6, 7, 2, 5, 1];
    let game = fresh();
    column.forEach((digit, i) => {
      game = place(game, at(i + 1, 2), digit);
    });
    box.forEach((digit, i) => {
      game = place(game, at(Math.floor(i / 3) + 1, (i % 3) + 1), digit);
    });
    expect(status(game).completed).toEqual([
      { kind: 'column', index: 1 },
      { kind: 'box', index: 0 },
    ]);
  });
});

describe('status: has a move', () => {
  it('has no move at the start', () => {
    expect(status(fresh()).hasMove).toBe(false);
  });

  it('has a move after a note', () => {
    expect(status(toggleNote(fresh(), at(1, 1), 4)).hasMove).toBe(true);
  });

  it('has no move once every move is undone', () => {
    expect(status(undo(place(fresh(), at(1, 1), 4))).hasMove).toBe(false);
  });
});

describe('save and restore', () => {
  const midGame = () =>
    place(
      toggleNote(toggleNote(fresh(), at(1, 2), 9), at(1, 2), 1),
      at(1, 1),
      4,
    );
  const roundTrip = (game: GameState) =>
    restore(JSON.parse(JSON.stringify(serialize(game))));

  it('round-trips a game in progress through JSON', () => {
    expect(roundTrip(midGame())).toEqual(midGame());
  });

  it('keeps the notes and the undo history', () => {
    const restored = roundTrip(midGame());
    if (!restored) throw new Error('not restored');
    expect(notesAt(restored, at(1, 2))).toEqual([1, 9]);
    expect(valueAt(undo(restored), at(1, 1))).toBe(0);
    expect(notesAt(undo(undo(restored)), at(1, 2))).toEqual([9]);
  });

  it('saves only the most recent 200 moves for undo', () => {
    let game = fresh();
    for (let i = 0; i < 205; i++) game = toggleNote(game, at(1, 1), 7);
    const restored = roundTrip(game);
    if (!restored) throw new Error('not restored');
    expect(notesAt(restored, at(1, 1))).toEqual([7]);
    let back = restored;
    for (let i = 0; i < 200; i++) back = undo(back);
    // 200 undos from 205 toggles leaves 5 toggles: the note is on.
    expect(status(back).hasMove).toBe(false);
    expect(notesAt(back, at(1, 1))).toEqual([7]);
  });

  it('round-trips a digit placed over notes', () => {
    const game = place(toggleNote(fresh(), at(1, 1), 7), at(1, 1), 4);
    expect(roundTrip(game)).toEqual(game);
  });

  it('restores a save made before notes and undo, with neither', () => {
    const { difficulty, givens, solution, entries } = serialize(midGame());
    const restored = restore({ difficulty, givens, solution, entries });
    expect(restored && valueAt(restored, at(1, 1))).toBe(4);
    expect(restored && notesAt(restored, at(1, 2))).toEqual([]);
    expect(restored && status(restored).hasMove).toBe(false);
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
    ['notes that are not a list', { ...valid(), notes: 'x' }],
    ['notes for 80 cells', { ...valid(), notes: Array<string>(80).fill('') }],
    [
      'a 0 in the notes',
      { ...valid(), notes: ['0', ...Array<string>(80).fill('')] },
    ],
    // r1c1 holds the player's 4.
    [
      'notes on a player digit',
      { ...valid(), notes: ['7', ...Array<string>(80).fill('')] },
    ],
    ['a history that is not a list', { ...valid(), history: 'x' }],
    ['a garbled move', { ...valid(), history: ['up'] }],
    ['a move with no cells', { ...valid(), history: [''] }],
    ['a move off the grid', { ...valid(), history: ['81-0-'] }],
    // r1c3 holds the clue 3.
    ['a move on a given', { ...valid(), history: ['2-5-'] }],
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
      digit: 5,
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
      unit: 'box',
      uses: [],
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
      let game = newGame(difficulty, seededRandom(7));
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
    const uses: string[] = [];
    while (!status(game).solved) {
      const result = hint(game);
      if (result.hint?.kind === 'fill') uses.push(...result.hint.uses);
      game = result.state;
    }
    expect(uses.some((technique) => / pair/.test(technique))).toBe(true);
  });

  it('gives nothing once the puzzle is solved', () => {
    expect(hint(solved()).hint).toBeUndefined();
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
