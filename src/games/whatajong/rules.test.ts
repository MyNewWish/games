import { describe, expect, it } from 'vitest';
import {
  availablePairs,
  cardsMatch,
  deckFor,
  freeTiles,
  isFree,
  isTaijituActive,
  materialOf,
  newGame,
  pointsFor,
  restore,
  select,
  serialize,
  status,
  type GameState,
  type SavedGame,
  type SavedTile,
  type Tile,
} from './rules';

/** Randomness that must not be drawn. */
const noRandom = () => {
  throw new Error('drew a random number');
};

/** A repeatable stream of random numbers (mulberry32). */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A board from `[id, card, x, y, z]` rows (a tile is 2 cells wide and tall). */
function gameWith(
  tiles: SavedTile[],
  extra: Partial<SavedGame> = {},
): GameState {
  const game = restore({
    difficulty: 'easy',
    tiles,
    selected: null,
    points: 0,
    dragonRun: null,
    phoenixRun: null,
    temporaryMaterial: null,
    ...extra,
  });
  if (!game) throw new Error('invalid test board');
  return game;
}

const tile = (game: GameState, id: string): Tile => {
  const found = game.tiles.find((t) => t.id === id);
  if (!found) throw new Error(`no tile ${id}`);
  return found;
};

/** Picks the tiles in turn and returns the final state and outcome. */
function pick(game: GameState, ids: string[], random: () => number = noRandom) {
  let state = game;
  let outcome: ReturnType<typeof select>['outcome'] = { kind: 'ignored' };
  for (const id of ids) ({ state, outcome } = select(state, id, random));
  return { state, outcome };
}

const ids = (tiles: readonly Tile[]) => tiles.map((t) => t.id).sort();

describe('free tiles', () => {
  // a is under e; b sits between a and c; c and d have an open side.
  const game = gameWith([
    ['a', 'bam1', 0, 0, 0],
    ['b', 'bam2', 2, 0, 0],
    ['c', 'bam3', 4, 0, 0],
    ['d', 'bam4', 0, 2, 0],
    ['e', 'bam5', 0, 0, 1],
  ]);

  it('are uncovered and open on the left or right', () => {
    expect(ids(freeTiles(game))).toEqual(['c', 'd', 'e']);
    expect(isFree(game, tile(game, 'a'))).toBe(false);
    expect(isFree(game, tile(game, 'b'))).toBe(false);
  });

  it('counts a tile half a tile above or below a neighbour as blocking', () => {
    const offset = gameWith([
      ['a', 'bam1', 0, 1, 0],
      ['b', 'bam2', 2, 0, 0],
      ['c', 'bam3', 4, 1, 0],
    ]);
    expect(isFree(offset, tile(offset, 'b'))).toBe(false);
  });

  it('opens up when the covering tile is cleared', () => {
    const covered = gameWith([
      ['a', 'bam1', 0, 0, 0],
      ['b', 'dot1', 0, 0, 1],
      ['c', 'dot1', 4, 0, 0],
    ]);
    const { state } = pick(covered, ['b', 'c']);
    expect(ids(freeTiles(state))).toEqual(['a']);
  });
});

describe('matching', () => {
  it('pairs identical cards, any two flowers, and a frog with its lotus', () => {
    expect(cardsMatch('bam1', 'bam1')).toBe(true);
    expect(cardsMatch('flower1', 'flower3')).toBe(true);
    expect(cardsMatch('frogr', 'lotusr')).toBe(true);
    expect(cardsMatch('lotusb', 'frogb')).toBe(true);
    expect(cardsMatch('frogr', 'lotusb')).toBe(false);
    expect(cardsMatch('bam1', 'bam2')).toBe(false);
    expect(cardsMatch('windn', 'winds')).toBe(false);
  });

  it('selects, then lets go of a tile picked twice', () => {
    const game = gameWith([
      ['a', 'bam1', 0, 0, 0],
      ['b', 'bam1', 4, 0, 0],
    ]);
    const first = select(game, 'a', noRandom);
    expect(first.outcome.kind).toBe('selected');
    expect(first.state.selected).toBe('a');
    const again = select(first.state, 'a', noRandom);
    expect(again.outcome.kind).toBe('deselected');
    expect(again.state.selected).toBeNull();
  });

  it('ignores blocked tiles', () => {
    const game = gameWith([
      ['a', 'bam1', 0, 0, 0],
      ['b', 'bam2', 2, 0, 0],
      ['c', 'bam1', 4, 0, 0],
    ]);
    expect(select(game, 'b', noRandom).outcome.kind).toBe('ignored');
  });

  it('clears a matching pair and scores it', () => {
    const game = gameWith([
      ['a', 'windn', 0, 0, 0],
      ['b', 'windn', 4, 0, 0],
      ['c', 'bam1', 0, 4, 0],
      ['d', 'bam1', 4, 4, 0],
    ]);
    const { state, outcome } = pick(game, ['a', 'b']);
    expect(ids(state.tiles)).toEqual(['c', 'd']);
    // A wind tile is worth 3.
    expect(outcome).toMatchObject({ kind: 'match', points: [3, 3] });
    expect(state.points).toBe(6);
    expect(state.selected).toBeNull();
  });

  it('lets go of both tiles when they do not match', () => {
    const game = gameWith([
      ['a', 'bam1', 0, 0, 0],
      ['b', 'bam2', 4, 0, 0],
      ['c', 'bam1', 8, 0, 0],
      ['d', 'bam2', 12, 0, 0],
    ]);
    const { state, outcome } = pick(game, ['a', 'b']);
    expect(outcome.kind).toBe('mismatch');
    expect(state.selected).toBeNull();
    expect(state.tiles).toEqual(game.tiles);
    expect(state.points).toBe(0);
  });
});

describe('game end', () => {
  it('is won when the board is empty', () => {
    const game = gameWith([
      ['a', 'bam1', 0, 0, 0],
      ['b', 'bam1', 4, 0, 0],
    ]);
    expect(status(game)).toBe('playing');
    expect(status(pick(game, ['a', 'b']).state)).toBe('won');
  });

  it('is lost when no free pair is left', () => {
    // After the dots go, the bams are stacked: the top one can't pair.
    const game = gameWith([
      ['a', 'bam1', 0, 0, 0],
      ['b', 'bam1', 0, 0, 1],
      ['c', 'dot1', 4, 0, 0],
      ['d', 'dot1', 8, 0, 0],
    ]);
    expect(availablePairs(game)).toHaveLength(1);
    const { state } = pick(game, ['c', 'd']);
    expect(status(state)).toBe('lost');
    expect(select(state, 'b', noRandom).outcome.kind).toBe('ignored');
  });
});

describe('dragon runs', () => {
  const game = gameWith([
    ['d1', 'dragonr', 0, 0, 0],
    ['d2', 'dragonr', 4, 0, 0],
    ['c1', 'crack1', 0, 4, 0],
    ['c2', 'crack1', 4, 4, 0],
    ['f1', 'flower1', 0, 8, 0],
    ['f2', 'flower2', 4, 8, 0],
    ['b1', 'bam1', 0, 12, 0],
    ['b2', 'bam1', 4, 12, 0],
  ]);

  it('start with a dragon and multiply tiles of its color by the combo', () => {
    let { state, outcome } = pick(game, ['d1', 'd2']);
    expect(state.dragonRun).toEqual({ color: 'r', combo: 1 });
    expect(outcome).toMatchObject({ points: [2, 2] });

    ({ state, outcome } = pick(state, ['c1', 'c2']));
    expect(state.dragonRun).toEqual({ color: 'r', combo: 2 });
    // crack 1 (1 point) × 2
    expect(outcome).toMatchObject({ points: [2, 2] });

    // Flowers are red too: combo 3, 4 points × 3.
    ({ state, outcome } = pick(state, ['f1', 'f2']));
    expect(state.dragonRun).toEqual({ color: 'r', combo: 3 });
    expect(outcome).toMatchObject({ points: [12, 12] });

    // Green bams end the run.
    ({ state, outcome } = pick(state, ['b1', 'b2']));
    expect(state.dragonRun).toBeNull();
    expect(outcome).toMatchObject({ points: [1, 1] });
    expect(state.points).toBe(4 + 4 + 24 + 2);
  });

  it('end after a combo of 10', () => {
    const atTen = gameWith(
      [
        ['a', 'crack1', 0, 0, 0],
        ['b', 'crack1', 4, 0, 0],
        ['c', 'bam1', 8, 0, 0],
        ['d', 'bam1', 12, 0, 0],
      ],
      { dragonRun: { color: 'r', combo: 10 } },
    );
    const { state, outcome } = pick(atTen, ['a', 'b']);
    expect(state.dragonRun).toBeNull();
    expect(outcome).toMatchObject({ points: [1, 1] });
  });
});

describe('phoenix runs', () => {
  it('multiply consecutive numbers by twice the combo', () => {
    const game = gameWith([
      ['p1', 'phoenix', 0, 0, 0],
      ['p2', 'phoenix', 4, 0, 0],
      ['a1', 'bam9', 0, 4, 0],
      ['a2', 'bam9', 4, 4, 0],
      ['b1', 'dot1', 0, 8, 0],
      ['b2', 'dot1', 4, 8, 0],
      ['c1', 'crack3', 0, 12, 0],
      ['c2', 'crack3', 4, 12, 0],
      ['w1', 'windn', 8, 0, 0],
      ['w2', 'windn', 12, 0, 0],
    ]);
    let { state, outcome } = pick(game, ['p1', 'p2']);
    expect(state.phoenixRun).toEqual({ number: null, combo: 1 });
    // phoenix (2 points) × 2
    expect(outcome).toMatchObject({ points: [4, 4] });

    // Any number continues the run, then 9 wraps round to 1.
    ({ state, outcome } = pick(state, ['a1', 'a2']));
    expect(state.phoenixRun).toEqual({ number: 9, combo: 2 });
    expect(outcome).toMatchObject({ points: [4, 4] });
    ({ state, outcome } = pick(state, ['b1', 'b2']));
    expect(state.phoenixRun).toEqual({ number: 1, combo: 3 });
    expect(outcome).toMatchObject({ points: [6, 6] });

    // 3 does not follow 1.
    ({ state, outcome } = pick(state, ['c1', 'c2']));
    expect(state.phoenixRun).toBeNull();
    expect(outcome).toMatchObject({ points: [1, 1] });
  });

  it('do not start during a dragon run', () => {
    const game = gameWith(
      [
        ['p1', 'phoenix', 0, 0, 0],
        ['p2', 'phoenix', 4, 0, 0],
      ],
      { dragonRun: { color: 'k', combo: 1 } },
    );
    const { state } = pick(game, ['p1', 'p2']);
    // The black phoenix keeps the black dragon run going instead.
    expect(state.dragonRun).toEqual({ color: 'k', combo: 2 });
    expect(state.phoenixRun).toBeNull();
  });
});

describe('elements', () => {
  it('add a point per uncovered element and a multiplier per free one', () => {
    const game = gameWith([
      ['e1', 'elementr', 0, 0, 0],
      ['e2', 'elementr', 2, 0, 0],
      ['e3', 'elementr', 8, 0, 0],
      ['e4', 'elementg', 12, 0, 0],
      ['x', 'bam1', 8, 0, 1],
      ['c1', 'crack1', 0, 4, 0],
      ['c2', 'crack1', 4, 4, 0],
    ]);
    // e1 and e2 are free; e3 is covered; e4 is green.
    expect(pointsFor(game, tile(game, 'c1'))).toBe((1 + 2) * 2);
    // An element on the board counts itself: (5 + 2) × 2.
    expect(pointsFor(game, tile(game, 'e1'))).toBe(14);
    // Green: e4 is uncovered and free, (1 + 1) × 1.
    expect(pointsFor(game, tile(game, 'x'))).toBe(2);
  });
});

describe('taijitu', () => {
  it('scores triple when two touching taijitu are cleared', () => {
    const game = gameWith([
      ['a', 'taijitur', 0, 0, 0],
      ['b', 'taijitur', 2, 0, 0],
      ['c', 'taijitug', 0, 4, 0],
      ['d', 'taijitug', 6, 4, 0],
    ]);
    expect(isTaijituActive(game, tile(game, 'a'))).toBe(true);
    expect(isTaijituActive(game, tile(game, 'c'))).toBe(false);
    const { outcome } = pick(game, ['a', 'b']);
    expect(outcome).toMatchObject({ points: [24, 24], effects: ['taijitu'] });
    const apart = pick(game, ['c', 'd']);
    expect(apart.outcome).toMatchObject({ points: [8, 8], effects: [] });
  });
});

describe('mutations', () => {
  it('swap two number suits on every tile', () => {
    const game = gameWith([
      ['m1', 'mutation1', 0, 0, 0],
      ['m2', 'mutation1', 4, 0, 0],
      ['a', 'crack3', 0, 4, 0],
      ['b', 'bam5', 4, 4, 0],
      ['c', 'dot7', 8, 4, 0],
    ]);
    const { state, outcome } = pick(game, ['m1', 'm2']);
    expect(outcome).toMatchObject({ effects: ['mutation'] });
    expect(state.tiles.map((t) => t.cardId)).toEqual([
      'bam3',
      'crack5',
      'dot7',
    ]);
  });
});

describe('gems', () => {
  const game = gameWith([
    ['g1', 'gemb', 0, 8, 0],
    ['g2', 'gemb', 4, 8, 0],
    ['l', 'dot1', 0, 0, 0],
    ['m', 'dot2', 2, 0, 0],
    ['r', 'dot1', 4, 0, 0],
    ['w1', 'windn', 0, 12, 0],
    ['w2', 'windn', 4, 12, 0],
  ]);

  it('turn tiles of their color to topaz, which frees them, until the next pair', () => {
    expect(isFree(game, tile(game, 'm'))).toBe(false);
    let { state, outcome } = pick(game, ['g1', 'g2']);
    expect(outcome).toMatchObject({ effects: ['gem'] });
    expect(state.temporaryMaterial).toBe('topaz');
    expect(materialOf(state, tile(state, 'm'))).toBe('topaz');
    expect(materialOf(state, tile(state, 'w1'))).toBe('bone');
    expect(isFree(state, tile(state, 'm'))).toBe(true);

    // Topaz adds a point: (1 + 1) each.
    ({ state, outcome } = pick(state, ['l', 'r']));
    expect(outcome).toMatchObject({ points: [2, 2] });
    expect(state.temporaryMaterial).toBeNull();
  });
});

describe('shadows', () => {
  it('turn their suit black while free', () => {
    const game = gameWith([
      ['s', 'shadowr', 0, 0, 0],
      ['c1', 'crack1', 0, 4, 0],
      ['c2', 'crack1', 4, 4, 0],
      ['s2', 'shadowr', 8, 8, 0],
    ]);
    const blackRun = gameWith(serialize(game).tiles, {
      dragonRun: { color: 'k', combo: 1 },
    });
    // Black cracks keep a black dragon run going: (1) × 2.
    const { state, outcome } = pick(blackRun, ['c1', 'c2']);
    expect(state.dragonRun).toEqual({ color: 'k', combo: 2 });
    expect(outcome).toMatchObject({ points: [2, 2] });
  });
});

describe('winds', () => {
  it('blow tiles above the bottom level one tile over when they land supported', () => {
    const game = gameWith([
      ['a', 'bam1', 0, 0, 0],
      ['b', 'bam2', 2, 0, 0],
      ['top', 'dot1', 0, 0, 1],
      ['edge', 'dot2', 4, 0, 1],
      ['w1', 'winde', 0, 4, 0],
      ['w2', 'winde', 4, 4, 0],
      ['c', 'bam3', 4, 0, 0],
    ]);
    const { state, outcome } = pick(game, ['w1', 'w2']);
    expect(outcome).toMatchObject({ effects: ['wind'] });
    // "edge" would hang over air, so it stays; "top" slides onto b and c.
    expect(tile(state, 'edge')).toMatchObject({ x: 4, z: 1 });
    expect(tile(state, 'top')).toMatchObject({ x: 2, z: 1 });
  });

  it('move a tile onto supporting tiles beside it', () => {
    const game = gameWith([
      ['a', 'bam1', 0, 0, 0],
      ['b', 'bam2', 2, 0, 0],
      ['top', 'dot1', 0, 0, 1],
      ['w1', 'winde', 0, 4, 0],
      ['w2', 'winde', 4, 4, 0],
    ]);
    const { state } = pick(game, ['w1', 'w2']);
    expect(tile(state, 'top')).toMatchObject({ x: 2, y: 0, z: 1 });
    // A west wind blows it back.
    const back = gameWith([
      ...serialize(state).tiles,
      ['v1', 'windw', 8, 0, 0],
      ['v2', 'windw', 12, 0, 0],
    ]);
    expect(tile(pick(back, ['v1', 'v2']).state, 'top')).toMatchObject({ x: 0 });
  });
});

describe('jumps', () => {
  const game = gameWith([
    ['frog', 'frogr', 0, 0, 0],
    ['crack', 'crack5', 4, 0, 0],
    ['dot', 'dot5', 8, 0, 0],
    ['sparrow', 'sparrowb', 12, 0, 0],
    ['lotus', 'lotusr', 0, 4, 0],
    ['bam', 'bam5', 4, 4, 0],
  ]);

  it('a frog hops onto a tile of its color', () => {
    const { state, outcome } = pick(game, ['frog', 'crack']);
    expect(outcome).toEqual({ kind: 'jump', jump: 'frog', moved: ['frog'] });
    expect(tile(state, 'frog')).toMatchObject({ x: 4, y: 0, z: 1 });
    expect(isFree(state, tile(state, 'crack'))).toBe(false);
  });

  it('a frog and a tile of another color just mismatch', () => {
    expect(pick(game, ['frog', 'dot']).outcome.kind).toBe('mismatch');
  });

  it('a sparrow swaps places with a tile of its color, or any tile picking it', () => {
    const swap = pick(game, ['sparrow', 'dot']);
    expect(swap.outcome).toMatchObject({ kind: 'jump', jump: 'sparrow' });
    expect(tile(swap.state, 'sparrow')).toMatchObject({ x: 8, y: 0 });
    expect(tile(swap.state, 'dot')).toMatchObject({ x: 12, y: 0 });

    const { state } = pick(game, ['bam', 'sparrow']);
    expect(tile(state, 'bam')).toMatchObject({ x: 12, y: 0 });
    expect(tile(state, 'sparrow')).toMatchObject({ x: 4, y: 4 });
  });

  it('a tile of the lotus color hops onto the lotus', () => {
    const { state, outcome } = pick(game, ['crack', 'lotus']);
    expect(outcome).toMatchObject({ kind: 'jump', jump: 'lotus' });
    expect(tile(state, 'crack')).toMatchObject({ x: 0, y: 4, z: 1 });
  });

  it('a frog and its lotus clear as a pair', () => {
    const { outcome } = pick(game, ['frog', 'lotus']);
    expect(outcome).toMatchObject({ kind: 'match', points: [2, 2] });
  });
});

describe('jokers', () => {
  it('re-deal the remaining cards onto the same places', () => {
    const game = gameWith([
      ['j1', 'joker', 0, 12, 0],
      ['j2', 'joker', 4, 12, 0],
      ['a', 'bam1', 0, 0, 0],
      ['b', 'bam2', 2, 0, 0],
      ['c', 'bam1', 4, 0, 0],
      ['d', 'bam2', 6, 0, 0],
      ['e', 'dot3', 2, 0, 1],
      ['f', 'dot3', 10, 0, 0],
    ]);
    const { state, outcome } = pick(game, ['j1', 'j2'], seeded(7));
    expect(outcome).toMatchObject({ effects: ['joker'] });
    const places = (g: GameState) =>
      g.tiles.map(
        (t) => `${t.id}@${String(t.x)},${String(t.y)},${String(t.z)}`,
      );
    expect(places(state)).toEqual(places(game).slice(2));
    const cards = (g: GameState) => g.tiles.map((t) => t.cardId).sort();
    expect(cards(state)).toEqual(cards(game).slice(0, 6));
    expect(availablePairs(state).length).toBeGreaterThan(0);
  });
});

describe('dealing', () => {
  it('always has the number suits, winds, three dragons and flowers', () => {
    const easy = deckFor('easy', noRandom);
    expect(easy).toHaveLength(27 + 4 + 3 + 3);
    expect(easy).toContain('dragonr');
    expect(easy).not.toContain('dragonk');
  });

  it('adds one group from each special tier on Medium', () => {
    // With 0 every time, each tier's shuffle puts its second group first.
    const medium = deckFor('medium', () => 0);
    expect(medium.slice(37)).toEqual([
      'lotusr',
      'lotusb',
      'lotusg',
      'taijitur',
      'taijitug',
      'taijitub',
      'gemr',
      'gemg',
      'gemb',
      'gemk',
    ]);
  });

  it('adds the black dragon, two groups per tier and a shadow on Hard', () => {
    const hard = deckFor('hard', () => 0);
    expect(hard.slice(37)).toEqual([
      'dragonk',
      ...['lotusr', 'lotusb', 'lotusg', 'sparrowr', 'sparrowb', 'sparrowg'],
      ...['taijitur', 'taijitug', 'taijitub', 'phoenix'],
      ...['gemr', 'gemg', 'gemb', 'gemk', 'joker'],
      'shadowr',
    ]);
  });

  it('deals every card twice onto the first slots of the board', () => {
    // The deal starts with the same draws as deckFor.
    const deck = deckFor('hard', seeded(1));
    const game = newGame('hard', seeded(1));
    expect(game.tiles).toHaveLength(2 * deck.length);
    expect(new Set(game.tiles.map((t) => t.cardId))).toEqual(new Set(deck));
    expect(game.tiles[0]).toMatchObject({ id: 't1', x: 2, y: 0, z: 0 });
    const counts = new Map<string, number>();
    for (const t of game.tiles) {
      counts.set(t.cardId, (counts.get(t.cardId) ?? 0) + 1);
    }
    expect([...counts.values()].every((n) => n === 2)).toBe(true);
    expect(game.points).toBe(0);
    expect(status(game)).toBe('playing');
  });

  it('deals the same game from the same random numbers', () => {
    expect(newGame('easy', seeded(5))).toEqual(newGame('easy', seeded(5)));
    expect(newGame('easy', seeded(5))).not.toEqual(newGame('easy', seeded(6)));
  });
});

describe('saving', () => {
  it('restores what it serialized', () => {
    const game = newGame('medium', seeded(3));
    const saved = JSON.parse(JSON.stringify(serialize(game))) as unknown;
    expect(restore(saved)).toEqual(game);
  });

  it('keeps runs, the gem material and the selection', () => {
    const game = gameWith(
      [
        ['a', 'bam1', 0, 0, 0],
        ['b', 'bam1', 4, 0, 0],
      ],
      {
        selected: 'a',
        points: 12,
        dragonRun: { color: 'g', combo: 3 },
        phoenixRun: { number: 4, combo: 2 },
        temporaryMaterial: 'jade',
      },
    );
    expect(restore(serialize(game))).toEqual(game);
  });

  it.each([
    ['nothing', undefined],
    ['a number', 3],
    ['an unknown difficulty', { ...serialize(gameWith([])), difficulty: 'x' }],
  ])('rejects %s', (_, saved) => {
    expect(restore(saved)).toBeNull();
  });

  const base = serialize(
    gameWith([
      ['a', 'bam1', 0, 0, 0],
      ['b', 'bam1', 4, 0, 0],
    ]),
  );
  it.each<[string, Partial<SavedGame> | Record<string, unknown>]>([
    ['an unknown card', { tiles: [['a', 'bam0', 0, 0, 0]] }],
    [
      'two tiles with one id',
      {
        tiles: [
          ['a', 'bam1', 0, 0, 0],
          ['a', 'bam1', 4, 0, 0],
        ],
      },
    ],
    [
      'two tiles in one place',
      {
        tiles: [
          ['a', 'bam1', 0, 0, 0],
          ['b', 'bam1', 0, 0, 0],
        ],
      },
    ],
    ['a tile off the board', { tiles: [['a', 'bam1', -2, 0, 0]] }],
    ['a selection not on the board', { selected: 'z' }],
    ['negative points', { points: -1 }],
    ['an unknown material', { temporaryMaterial: 'gold' }],
    ['a dragon run of no color', { dragonRun: { color: 'x', combo: 1 } }],
    ['a run over the top', { phoenixRun: { number: 1, combo: 11 } }],
  ])('rejects %s', (_, change) => {
    expect(restore({ ...base, ...change })).toBeNull();
  });
});
