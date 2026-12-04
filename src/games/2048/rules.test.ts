import { describe, expect, it } from 'vitest';
import {
  isFinished,
  keepPlaying,
  move,
  newGame,
  restore,
  serialize,
  values,
  type GameState,
} from './rules';

/** Randomness that returns the given values in turn. */
const sequence =
  (...numbers: number[]) =>
  () => {
    const value = numbers.shift();
    if (value === undefined) throw new Error('ran out of random values');
    return value;
  };

/** A game in progress with these cells and score. */
function gameWith(cells: number[][], score = 0): GameState {
  const game = restore({ cells, score, won: false, keepPlaying: false });
  if (!game) throw new Error('invalid test board');
  return game;
}

/** Spawns a 2 in the first empty cell. */
const spawnFirst = () => sequence(0, 0);

describe('2048 rules', () => {
  it('starts a new game with two tiles and no score', () => {
    // Each spawn draws the value (< 0.9 is a 2, else a 4), then the empty
    // cell, counting empty cells row by row from the top left.
    const game = newGame(sequence(0.5, 0, 0.95, 0.99));

    expect(values(game)).toEqual([
      [2, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 4],
    ]);
    expect(game.score).toBe(0);
    expect(game.won).toBe(false);
    expect(game.over).toBe(false);
  });

  it('restores a saved game', () => {
    const saved = {
      cells: [
        [2, 4, 8, 16],
        [0, 0, 0, 0],
        [0, 2048, 0, 0],
        [0, 0, 0, 2],
      ],
      score: 1234,
      won: true,
      keepPlaying: true,
    };

    const game = restore(saved);

    expect(game && values(game)).toEqual(saved.cells);
    expect(game?.score).toBe(1234);
    expect(game?.won).toBe(true);
    expect(game?.keepPlaying).toBe(true);
  });

  it('slides tiles left, merges equal pairs, scores them and spawns a tile', () => {
    const game = gameWith(
      [
        [2, 2, 0, 4],
        [0, 0, 0, 0],
        [0, 8, 0, 8],
        [0, 0, 0, 2],
      ],
      10,
    );

    const next = move(game, 'left', spawnFirst());

    expect(values(next)).toEqual([
      [4, 4, 2, 0],
      [0, 0, 0, 0],
      [16, 0, 0, 0],
      [2, 0, 0, 0],
    ]);
    expect(next.score).toBe(10 + 4 + 16);
  });

  const start = [
    [2, 0, 0, 2],
    [0, 4, 0, 0],
    [0, 4, 0, 0],
    [8, 0, 0, 0],
  ];

  it.each([
    [
      'right',
      [
        [2, 0, 0, 4],
        [0, 0, 0, 4],
        [0, 0, 0, 4],
        [0, 0, 0, 8],
      ],
      4,
    ],
    [
      'up',
      [
        [2, 8, 2, 2],
        [8, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ],
      8,
    ],
    [
      'down',
      [
        [2, 0, 0, 0],
        [0, 0, 0, 0],
        [2, 0, 0, 0],
        [8, 8, 0, 2],
      ],
      8,
    ],
  ] as const)('moves %s', (direction, expected, score) => {
    const next = move(gameWith(start), direction, spawnFirst());

    expect(values(next)).toEqual(expected);
    expect(next.score).toBe(score);
  });

  it('merges each tile at most once per move, nearest the edge first', () => {
    const game = gameWith([
      [2, 2, 2, 2],
      [4, 4, 8, 0],
      [2, 2, 2, 0],
      [0, 0, 0, 0],
    ]);

    const next = move(game, 'left', spawnFirst());

    expect(values(next)).toEqual([
      [4, 4, 2, 0],
      [8, 8, 0, 0],
      [4, 2, 0, 0],
      [0, 0, 0, 0],
    ]);
    expect(next.score).toBe(4 + 4 + 8 + 4);
  });

  it('does not spawn or score when nothing can move that way', () => {
    const game = gameWith([
      [2, 4, 0, 0],
      [8, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ]);

    const next = move(game, 'left', sequence());

    expect(values(next)).toEqual(values(game));
    expect(next.score).toBe(0);
  });

  it('wins on making 2048, then ignores moves until the player keeps going', () => {
    const game = gameWith([
      [1024, 1024, 0, 0],
      [2, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ]);

    const won = move(game, 'left', spawnFirst());

    expect(won.won).toBe(true);
    expect(isFinished(won)).toBe(true);
    expect(move(won, 'right', sequence())).toBe(won);

    const going = keepPlaying(won);
    expect(isFinished(going)).toBe(false);
    // [2048, 2, 0, 0] after the winning move and its spawn.
    expect(values(move(going, 'right', spawnFirst()))[0]).toEqual([
      2, 0, 2048, 2,
    ]);
  });

  it('is over when the spawned tile leaves no move, and not otherwise', () => {
    const game = gameWith([
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 4],
      [0, 8, 16, 32],
    ]);

    // Row 3 becomes [8, 16, 32, _] and the new tile fills the last gap.
    const withTwo = move(game, 'left', sequence(0, 0));
    const withFour = move(game, 'left', sequence(0.95, 0));

    expect(values(withTwo)[3]).toEqual([8, 16, 32, 2]);
    expect(withTwo.over).toBe(true);
    expect(isFinished(withTwo)).toBe(true);
    // A 4 under the 4 above it can still merge.
    expect(values(withFour)[3]).toEqual([8, 16, 32, 4]);
    expect(withFour.over).toBe(false);
  });

  it('saves a game so it restores the same board, score and win state', () => {
    const played = keepPlaying(
      move(
        gameWith([
          [1024, 1024, 0, 0],
          [0, 0, 0, 0],
          [0, 0, 0, 0],
          [0, 0, 0, 0],
        ]),
        'left',
        spawnFirst(),
      ),
    );

    const saved = serialize(played);

    expect(saved).toEqual({
      cells: [
        [2048, 2, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ],
      score: 2048,
      won: true,
      keepPlaying: true,
    });
    const restored = restore(JSON.parse(JSON.stringify(saved)));
    expect(restored && serialize(restored)).toEqual(saved);
  });

  it('restores a saved board with no moves left as over', () => {
    const game = gameWith([
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 4],
      [4, 2, 4, 2],
    ]);

    expect(game.over).toBe(true);
  });

  it.each([
    ['nothing', undefined],
    ['text', 'board'],
    [
      'a short row',
      {
        cells: [
          [2, 0, 0],
          [0, 0, 0, 0],
          [0, 0, 0, 0],
          [0, 0, 0, 0],
        ],
        score: 0,
        won: false,
        keepPlaying: false,
      },
    ],
    [
      'a value that is not a power of two',
      {
        cells: [
          [3, 0, 0, 0],
          [0, 0, 0, 0],
          [0, 0, 0, 0],
          [0, 0, 0, 0],
        ],
        score: 0,
        won: false,
        keepPlaying: false,
      },
    ],
    [
      'a negative score',
      {
        cells: [
          [2, 0, 0, 0],
          [0, 0, 0, 0],
          [0, 0, 0, 0],
          [0, 0, 0, 0],
        ],
        score: -4,
        won: false,
        keepPlaying: false,
      },
    ],
    [
      'a missing flag',
      {
        cells: [
          [2, 0, 0, 0],
          [0, 0, 0, 0],
          [0, 0, 0, 0],
          [0, 0, 0, 0],
        ],
        score: 0,
        won: false,
      },
    ],
  ])('does not restore %s', (_, saved) => {
    expect(restore(saved)).toBeUndefined();
  });
});
