/**
 * Whatajong's rules: Mahjong solitaire on one board, with the original's
 * special tiles. Pure functions over plain data, no DOM.
 *
 * Randomness is injected (`random: () => number`, values in [0, 1)). The
 * draws come in this order:
 *
 * - `newGame`: first `deckFor`, on Medium and Hard, shuffles the three
 *   special-tile tiers (each a Fisher–Yates shuffle from the last item down,
 *   one draw per step), then on Hard draws the shadow's color. Then the deal: it removes free tiles
 *   pair by pair from the full board (two draws per pair: the first tile's
 *   index among the free tiles, then the second's among those left),
 *   retrying until the board empties, then shuffles the pairs (Fisher–Yates
 *   again) and lays them back in reverse removal order, so the board can
 *   always be cleared.
 * - `select`: draws only when a joker pair is cleared, which re-deals the
 *   remaining tiles the same way.
 */
import {
  bams,
  cardOf,
  cracks,
  dots,
  dragons,
  elements,
  flowers,
  frogs,
  gems,
  isCardId,
  isNumberSuit,
  jokers,
  lotuses,
  mutations,
  phoenixes,
  shadows,
  sparrows,
  taijitus,
  winds,
  type Card,
  type CardId,
  type Color,
  type Suit,
} from './cards';
import { MAP_HEIGHT, MAP_WIDTH, SLOTS } from './map';

export type Random = () => number;

export type Difficulty = 'easy' | 'medium' | 'hard';
export const difficulties: readonly Difficulty[] = ['easy', 'medium', 'hard'];

/** A gem's material: it lasts until the next pair is cleared. */
export type TemporaryMaterial = 'topaz' | 'garnet' | 'jade' | 'quartz';
export type Material = 'bone' | TemporaryMaterial;

export type Position = { x: number; y: number; z: number };

/**
 * A tile on the board. `x`, `y` are in half-tile cells (a tile covers
 * `x..x+1`, `y..y+1`); `z` is the level, 0 at the bottom.
 */
export type Tile = { id: string; cardId: CardId } & Position;

/** Clearing tiles of the dragon's color multiplies their points. */
export type DragonRun = { color: Color; combo: number };
/** Clearing consecutive numbers (9 wraps to 1) multiplies points. */
export type PhoenixRun = { number: number | null; combo: number };

export type GameState = {
  difficulty: Difficulty;
  /** Tiles still on the board. */
  tiles: readonly Tile[];
  /** The id of the tile picked first, waiting for its partner. */
  selected: string | null;
  points: number;
  dragonRun: DragonRun | null;
  phoenixRun: PhoenixRun | null;
  temporaryMaterial: TemporaryMaterial | null;
};

export type Status = 'playing' | 'won' | 'lost';

/** What a special tile did when its pair was cleared. */
export type Effect = 'taijitu' | 'mutation' | 'gem' | 'joker' | 'wind';

/** A pair that didn't match but moved: a frog or lotus hop, a sparrow swap. */
export type Jump = 'frog' | 'sparrow' | 'lotus';

export type Outcome =
  | { kind: 'ignored' }
  | { kind: 'selected' }
  | { kind: 'deselected' }
  | { kind: 'mismatch'; tiles: readonly [Tile, Tile] }
  | { kind: 'jump'; jump: Jump; moved: readonly string[] }
  | {
      kind: 'match';
      cleared: readonly [Tile, Tile];
      /** Points scored for each cleared tile. */
      points: readonly [number, number];
      effects: readonly Effect[];
    };

/** The maximum combo of a dragon or phoenix run; the next tile ends it. */
const MAX_COMBO = 10;

// --- Board geometry -------------------------------------------------------

type Lookup = (x: number, y: number, z: number) => Tile | null;

const key = (x: number, y: number, z: number) =>
  `${String(x)},${String(y)},${String(z)}`;

/** Finds tiles by the cell their top-left corner sits on. */
function lookupOf(tiles: readonly Tile[]): Lookup {
  const byCell = new Map<string, Tile>();
  for (const tile of tiles) {
    const cell = key(tile.x, tile.y, tile.z);
    if (!byCell.has(cell)) byCell.set(cell, tile);
  }
  return (x, y, z) => byCell.get(key(x, y, z)) ?? null;
}

/** A tile whose corner is within one cell of `position`, `dz` levels up. */
function overlapping(find: Lookup, position: Position, dz: number) {
  for (const dx of [-1, 0, 1]) {
    for (const dy of [-1, 0, 1]) {
      const tile = find(position.x + dx, position.y + dy, position.z + dz);
      if (tile) return tile;
    }
  }
  return null;
}

/** Whether tiles `dz` levels up cover `position` with nothing hanging over air. */
function fullyCovered(find: Lookup, position: Position, dz: number) {
  const at = (dx: number, dy: number) =>
    !!find(position.x + dx, position.y + dy, position.z + dz);
  const left = at(-1, 0);
  const right = at(1, 0);
  const top = at(0, -1);
  const bottom = at(0, 1);
  const topLeft = at(-1, -1);
  const topRight = at(1, -1);
  const bottomLeft = at(-1, 1);
  const bottomRight = at(1, 1);
  return (
    at(0, 0) ||
    (left && right) ||
    (top && bottom) ||
    (topLeft && bottomRight) ||
    (topRight && bottomLeft) ||
    (topLeft && topRight && bottomLeft) ||
    (topLeft && topRight && bottomRight) ||
    (topLeft && bottomLeft && bottomRight) ||
    (topRight && bottomLeft && bottomRight)
  );
}

const isCovered = (find: Lookup, tile: Position) =>
  overlapping(find, tile, 1) !== null;

/** A tile is open on a side when nothing on its level touches that side. */
function openSides(find: Lookup, tile: Position) {
  const blocked = (dx: number) =>
    [-1, 0, 1].some((dy) => find(tile.x + dx, tile.y + dy, tile.z));
  return { left: !blocked(-2), right: !blocked(2) };
}

/** The plain rule: uncovered, and open on the left or right. */
function isFreePlain(find: Lookup, tile: Position) {
  if (isCovered(find, tile)) return false;
  const sides = openSides(find, tile);
  return sides.left || sides.right;
}

// --- Cards ------------------------------------------------------------------

/** Whether two cards make a pair: the same card, any two flowers, or a frog and its lotus. */
export function cardsMatch(a: CardId, b: CardId): boolean {
  if (a === b) return true;
  const cardA = cardOf(a);
  const cardB = cardOf(b);
  if (cardA.suit === 'flower' && cardB.suit === 'flower') return true;
  const frogAndLotus = (frog: Card, lotus: Card) =>
    frog.suit === 'frog' && lotus.suit === 'lotus' && frog.rank === lotus.rank;
  return frogAndLotus(cardA, cardB) || frogAndLotus(cardB, cardA);
}

const SHADOWED_SUIT: Record<string, Suit> = { g: 'bam', r: 'crack', b: 'dot' };

/** Number suits darkened by a free shadow tile of their color. */
function shadowedSuits(tiles: readonly Tile[], find: Lookup): Set<Suit> {
  const suits = new Set<Suit>();
  for (const tile of tiles) {
    const card = cardOf(tile.cardId);
    if (card.suit !== 'shadow' || !isFreePlain(find, tile)) continue;
    const suit = SHADOWED_SUIT[card.rank];
    if (suit) suits.add(suit);
  }
  return suits;
}

/** A card's colors; a shadowed number suit turns black. */
function colorsOf(
  cardId: CardId,
  shadowed: ReadonlySet<Suit>,
): readonly Color[] {
  const card = cardOf(cardId);
  if (isNumberSuit(card.suit) && shadowed.has(card.suit)) return ['k'];
  return card.colors;
}

const TEMPORARY_COLOR: Record<TemporaryMaterial, Color> = {
  topaz: 'b',
  garnet: 'r',
  jade: 'g',
  quartz: 'k',
};

const GEM_MATERIAL: Record<Color, TemporaryMaterial> = {
  r: 'garnet',
  g: 'jade',
  b: 'topaz',
  k: 'quartz',
};

const MATERIAL_POINTS: Record<Material, number> = {
  bone: 0,
  topaz: 1,
  garnet: 1,
  quartz: 1,
  jade: 2,
};

/**
 * Everything about a board that depends on the whole of it: which tiles are
 * free, what each is made of right now, which suits are shadowed.
 */
type Board = {
  readonly state: GameState;
  readonly find: Lookup;
  readonly shadowed: ReadonlySet<Suit>;
};

function boardOf(state: GameState): Board {
  const find = lookupOf(state.tiles);
  return { state, find, shadowed: shadowedSuits(state.tiles, find) };
}

function materialOn(board: Board, tile: Tile): Material {
  const temporary = board.state.temporaryMaterial;
  const card = cardOf(tile.cardId);
  if (!temporary || !card.colors.includes(TEMPORARY_COLOR[temporary])) {
    return 'bone';
  }
  // A shadowed number tile turns its material black.
  if (isNumberSuit(card.suit) && board.shadowed.has(card.suit)) return 'quartz';
  return temporary;
}

function isFreeOn(board: Board, tile: Tile) {
  if (isCovered(board.find, tile)) return false;
  // Topaz tiles only need to be uncovered.
  if (materialOn(board, tile) === 'topaz') return true;
  const sides = openSides(board.find, tile);
  return sides.left || sides.right;
}

const tileById = (state: GameState, id: string | null) =>
  id === null ? undefined : state.tiles.find((tile) => tile.id === id);

// --- Queries ----------------------------------------------------------------

/** What `tile` is made of now: bone, or a gem's material for its color. */
export function materialOf(state: GameState, tile: Tile): Material {
  return materialOn(boardOf(state), tile);
}

/** Whether `tile` can be picked. */
export function isFree(state: GameState, tile: Tile): boolean {
  return isFreeOn(boardOf(state), tile);
}

export function freeTiles(state: GameState): Tile[] {
  const board = boardOf(state);
  return state.tiles.filter((tile) => isFreeOn(board, tile));
}

/** Every pair of free tiles that match. */
export function availablePairs(state: GameState): [Tile, Tile][] {
  const free = freeTiles(state);
  const pairs: [Tile, Tile][] = [];
  free.forEach((a, i) => {
    for (const b of free.slice(i + 1)) {
      if (cardsMatch(a.cardId, b.cardId)) pairs.push([a, b]);
    }
  });
  return pairs;
}

export function status(state: GameState): Status {
  if (state.tiles.length === 0) return 'won';
  return availablePairs(state).length === 0 ? 'lost' : 'playing';
}

/** Number suits currently turned black by a free shadow tile. */
export function shadowedSuitsOf(state: GameState): ReadonlySet<Suit> {
  return boardOf(state).shadowed;
}

/** A taijitu glows when a free tile it matches touches one of its sides. */
export function isTaijituActive(state: GameState, tile: Tile): boolean {
  if (cardOf(tile.cardId).suit !== 'taijitu') return false;
  const board = boardOf(state);
  // The first tile touching each side: left, right, top, bottom.
  const sides = [
    [-2, 0],
    [2, 0],
    [0, -2],
    [0, 2],
  ] as const;
  const neighbours = sides.map(([sx, sy]) => {
    for (const shift of [-1, 0, 1]) {
      const dx = sx === 0 ? shift : sx;
      const dy = sy === 0 ? shift : sy;
      const found = board.find(tile.x + dx, tile.y + dy, tile.z);
      if (found) return found;
    }
    return null;
  });
  return neighbours.some(
    (other) =>
      other !== null &&
      cardsMatch(tile.cardId, other.cardId) &&
      isFreeOn(board, other),
  );
}

/**
 * Points for clearing `tile` on this board (already without the pair being
 * cleared): its card's points plus its material's, plus one per uncovered
 * element tile of its color; times the dragon combo plus twice the phoenix
 * combo plus one per free element of its color (at least 1).
 */
function pointsOn(board: Board, tile: Tile): number {
  const card = cardOf(tile.cardId);
  const raw = card.points + MATERIAL_POINTS[materialOn(board, tile)];
  let visibleElements = 0;
  let freeElements = 0;
  for (const color of colorsOf(tile.cardId, board.shadowed)) {
    for (const other of board.state.tiles) {
      if (other.cardId !== `element${color}`) continue;
      if (!isCovered(board.find, other)) visibleElements += 1;
      if (isFreePlain(board.find, other)) freeElements += 1;
    }
  }
  const multiplier =
    (board.state.dragonRun?.combo ?? 0) +
    (board.state.phoenixRun?.combo ?? 0) * 2 +
    freeElements;
  return (raw + visibleElements) * Math.max(1, multiplier);
}

/** What clearing `tile` now would score, before any taijitu bonus. */
export function pointsFor(state: GameState, tile: Tile): number {
  return pointsOn(boardOf(state), tile);
}

/** Two adjacent taijitu tiles on the same level score triple. */
export function taijituMultiplier(a: Tile, b: Tile): number {
  if (a.z !== b.z) return 1;
  if (cardOf(a.cardId).suit !== 'taijitu') return 1;
  if (cardOf(b.cardId).suit !== 'taijitu') return 1;
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return (dx === 2 && dy < 1) || (dx < 1 && dy === 2) ? 3 : 1;
}

// --- Runs -------------------------------------------------------------------

function nextDragonRun(
  run: DragonRun | null,
  cardId: CardId,
  shadowed: ReadonlySet<Suit>,
): DragonRun | null {
  const card = cardOf(cardId);
  const started: DragonRun | null =
    card.suit === 'dragon' ? { color: card.rank as Color, combo: 1 } : null;
  if (!run) return started;
  if (!colorsOf(cardId, shadowed).includes(run.color)) return started;
  return run.combo === MAX_COMBO ? null : { ...run, combo: run.combo + 1 };
}

const numberOf = (cardId: CardId) => {
  const card = cardOf(cardId);
  return isNumberSuit(card.suit) ? Number(card.rank) : null;
};

function nextPhoenixRun(
  run: PhoenixRun | null,
  cardId: CardId,
  dragonRun: DragonRun | null,
): PhoenixRun | null {
  // A phoenix starts a run, unless a dragon run is going.
  const started: PhoenixRun | null =
    cardOf(cardId).suit === 'phoenix' && !dragonRun
      ? { number: null, combo: 1 }
      : null;
  if (!run) return started;
  const number = numberOf(cardId);
  const next = run.number === 9 ? 1 : (run.number ?? 0) + 1;
  if (number === null || (run.number !== null && number !== next)) {
    return started;
  }
  return run.combo === MAX_COMBO ? null : { number, combo: run.combo + 1 };
}

// --- Special tiles ------------------------------------------------------------

const MUTATION_SWAPS: Record<string, readonly [Suit, Suit]> = {
  mutation1: ['crack', 'bam'],
  mutation2: ['dot', 'crack'],
  mutation3: ['bam', 'dot'],
};

/** A mutation swaps two number suits on every tile: crack 3 ↔ bam 3. */
function mutate(tiles: readonly Tile[], cardId: CardId): Tile[] {
  const swap = MUTATION_SWAPS[cardId];
  if (!swap) return [...tiles];
  const [a, b] = swap;
  return tiles.map((tile) => {
    const card = cardOf(tile.cardId);
    if (card.suit === a) return { ...tile, cardId: `${b}${card.rank}` };
    if (card.suit === b) return { ...tile, cardId: `${a}${card.rank}` };
    return tile;
  });
}

const WIND_PUSH: Record<string, readonly ['x' | 'y', number]> = {
  n: ['y', -2],
  s: ['y', 2],
  e: ['x', 2],
  w: ['x', -2],
};

/**
 * A wind blows every tile above the bottom level one tile toward its
 * direction, if it would land on free space fully resting on tiles below.
 * Front tiles move first, so a row can slide together.
 */
function blow(tiles: readonly Tile[], direction: string): Tile[] {
  const push = WIND_PUSH[direction];
  const next = [...tiles];
  if (!push) return next;
  const [axis, bias] = push;
  const sign = Math.sign(bias);
  const size = axis === 'x' ? MAP_WIDTH : MAP_HEIGHT;
  const highest = Math.max(0, ...tiles.map((tile) => tile.z));
  for (let z = 1; z <= highest; z++) {
    const level = next
      .filter((tile) => tile.z === z)
      .sort((a, b) => sign * (b[axis] - a[axis]));
    for (const tile of level) {
      const value = tile[axis];
      if (value === 0 && sign === -1) continue;
      if (value === size - 1 && sign === 1) continue;
      const find = lookupOf(next);
      for (let step = Math.abs(bias); step > 0; step--) {
        const moved = { ...tile, [axis]: value + step * sign };
        // The tile itself still counts, so only full-tile moves get through.
        if (overlapping(find, moved, 0)) continue;
        if (!fullyCovered(find, moved, -1)) continue;
        next[next.indexOf(tile)] = moved;
        break;
      }
    }
  }
  return next;
}

const DEAL_ATTEMPTS = 1000;

/**
 * An order to clear these positions in, pair by pair, each pair free when
 * taken. Picks at random among the free tiles; starts over when it gets
 * stuck. `null` if it never empties the board.
 */
function clearingOrder(
  positions: readonly Tile[],
  random: Random,
): Tile[] | null {
  for (let attempt = 0; attempt < DEAL_ATTEMPTS; attempt++) {
    let remaining = [...positions];
    const order: Tile[] = [];
    for (;;) {
      const find = lookupOf(remaining);
      const free = remaining.filter((tile) => isFreePlain(find, tile));
      if (free.length <= 1) break;
      const taken = new Set<Tile>();
      while (free.length > 1) {
        for (let i = 0; i < 2; i++) {
          const [tile] = free.splice(Math.floor(random() * free.length), 1);
          if (tile) {
            taken.add(tile);
            order.push(tile);
          }
        }
      }
      remaining = remaining.filter((tile) => !taken.has(tile));
    }
    if (remaining.length === 0) return order;
  }
  return null;
}

function shuffle<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i] as T;
    result[i] = result[j] as T;
    result[j] = a;
  }
  return result;
}

/**
 * Puts the pairs on these positions so the board can be cleared: the pair
 * shuffled first goes where the clearing order ends.
 */
function layPairs(
  positions: readonly Tile[],
  pairs: readonly (readonly [CardId, CardId])[],
  random: Random,
): Tile[] {
  const order = clearingOrder(positions, random) ?? [...positions];
  const shuffled = shuffle(pairs, random);
  const laid: Tile[] = [];
  for (let i = 0; i + 1 < order.length; i += 2) {
    const first = order[order.length - 1 - i];
    const second = order[order.length - 2 - i];
    const pair = shuffled[i / 2];
    if (!first || !second || !pair) continue;
    laid.push({ ...first, cardId: pair[0] }, { ...second, cardId: pair[1] });
  }
  return laid;
}

/** A joker re-deals the remaining tiles onto their places, still clearable. */
function reshuffle(tiles: readonly Tile[], random: Random): Tile[] {
  const pairs: [CardId, CardId][] = [];
  const used = new Set<Tile>();
  for (const [i, tile] of tiles.entries()) {
    if (used.has(tile)) continue;
    const partner = tiles
      .slice(i + 1)
      .find(
        (other) => !used.has(other) && cardsMatch(tile.cardId, other.cardId),
      );
    if (!partner) continue;
    used.add(tile).add(partner);
    pairs.push([tile.cardId, partner.cardId]);
  }
  // Tiles without a partner (never in a normal game) keep their cards.
  const leftovers = tiles.filter((tile) => !used.has(tile));
  const paired = tiles.filter((tile) => used.has(tile));
  const laid = layPairs(paired, pairs, random);
  const byId = new Map([...laid, ...leftovers].map((tile) => [tile.id, tile]));
  return tiles.map((tile) => byId.get(tile.id) ?? tile);
}

// --- Moves --------------------------------------------------------------------

/**
 * When a pair doesn't match, a frog hops onto a free tile of its color, a
 * sparrow swaps places with one (or any tile swaps with a sparrow picked
 * second), and a tile hops onto a lotus of its color picked second.
 */
function resolveJump(
  board: Board,
  first: Tile,
  second: Tile,
): { jump: Jump; tiles: Tile[]; moved: string[] } | null {
  const firstCard = cardOf(first.cardId);
  const secondCard = cardOf(second.cardId);
  const hasColor = (color: string, tile: Tile) =>
    (colorsOf(tile.cardId, board.shadowed) as readonly string[]).includes(
      color,
    );
  const moveTo = (tile: Tile, to: Position) =>
    board.state.tiles.map((other) =>
      other.id === tile.id ? { ...other, ...to } : other,
    );
  const onTop = (tile: Tile) => ({ x: tile.x, y: tile.y, z: tile.z + 1 });

  if (firstCard.suit === 'frog' && hasColor(firstCard.rank, second)) {
    return {
      jump: 'frog',
      tiles: moveTo(first, onTop(second)),
      moved: [first.id],
    };
  }
  if (
    (firstCard.suit === 'sparrow' && hasColor(firstCard.rank, second)) ||
    secondCard.suit === 'sparrow'
  ) {
    const swapped = board.state.tiles.map((tile) => {
      if (tile.id === first.id)
        return { ...tile, x: second.x, y: second.y, z: second.z };
      if (tile.id === second.id)
        return { ...tile, x: first.x, y: first.y, z: first.z };
      return tile;
    });
    return { jump: 'sparrow', tiles: swapped, moved: [first.id, second.id] };
  }
  if (secondCard.suit === 'lotus' && hasColor(secondCard.rank, first)) {
    return {
      jump: 'lotus',
      tiles: moveTo(first, onTop(second)),
      moved: [first.id],
    };
  }
  return null;
}

/** Clears a matching pair: runs, mutations, points, then gem, joker and wind. */
function clearPair(
  state: GameState,
  first: Tile,
  second: Tile,
  random: Random,
): { state: GameState; outcome: Outcome } {
  const effects: Effect[] = [];
  let tiles: Tile[] = state.tiles.filter(
    (tile) => tile.id !== first.id && tile.id !== second.id,
  );
  // The tile picked second decides the runs and the special effect.
  const shadowed = shadowedSuits(tiles, lookupOf(tiles));
  const dragonRun = nextDragonRun(state.dragonRun, second.cardId, shadowed);
  const phoenixRun = nextPhoenixRun(state.phoenixRun, second.cardId, dragonRun);
  const card = cardOf(second.cardId);
  if (card.suit === 'mutation') {
    tiles = mutate(tiles, second.cardId);
    effects.push('mutation');
  }
  const multiplier = taijituMultiplier(first, second);
  if (multiplier > 1) effects.push('taijitu');

  const scoring = boardOf({ ...state, tiles, dragonRun, phoenixRun });
  const points = [
    pointsOn(scoring, first) * multiplier,
    pointsOn(scoring, second) * multiplier,
  ] as const;

  let temporaryMaterial: TemporaryMaterial | null = null;
  if (card.suit === 'gem') {
    temporaryMaterial = GEM_MATERIAL[card.rank as Color];
    effects.push('gem');
  }
  if (card.suit === 'joker') {
    tiles = reshuffle(tiles, random);
    effects.push('joker');
  }
  if (card.suit === 'wind') {
    tiles = blow(tiles, card.rank);
    effects.push('wind');
  }

  return {
    state: {
      ...state,
      tiles,
      selected: null,
      points: state.points + points[0] + points[1],
      dragonRun,
      phoenixRun,
      temporaryMaterial,
    },
    outcome: { kind: 'match', cleared: [first, second], points, effects },
  };
}

/**
 * Picks a tile. The first pick selects it; picking it again lets go. A
 * second tile that matches clears the pair; one that doesn't may make a
 * frog, sparrow or lotus jump; otherwise both are let go.
 */
export function select(
  state: GameState,
  id: string,
  random: Random,
): { state: GameState; outcome: Outcome } {
  const ignored = { state, outcome: { kind: 'ignored' } } as const;
  const tile = tileById(state, id);
  if (!tile || status(state) !== 'playing') return ignored;
  const board = boardOf(state);
  if (!isFreeOn(board, tile)) return ignored;

  const first = tileById(state, state.selected);
  if (!first) {
    return { state: { ...state, selected: id }, outcome: { kind: 'selected' } };
  }
  if (first.id === id) {
    return {
      state: { ...state, selected: null },
      outcome: { kind: 'deselected' },
    };
  }
  if (cardsMatch(first.cardId, tile.cardId)) {
    return clearPair(state, first, tile, random);
  }
  const jumped = resolveJump(board, first, tile);
  if (jumped) {
    return {
      state: { ...state, tiles: jumped.tiles, selected: null },
      outcome: { kind: 'jump', jump: jumped.jump, moved: jumped.moved },
    };
  }
  return {
    state: { ...state, selected: null },
    outcome: { kind: 'mismatch', tiles: [first, tile] },
  };
}

// --- Dealing --------------------------------------------------------------------

const pick = (groups: readonly (readonly Card[])[], count: number) =>
  groups.slice(0, count).flat();

/**
 * The cards to deal, one entry per pair. Every game has the three number
 * suits, the winds, the red, green and blue dragons and the flowers. Medium
 * adds one group from each tier of special tiles; Hard adds two from each,
 * the black dragon and one shadow.
 */
export function deckFor(difficulty: Difficulty, random: Random): CardId[] {
  const base = [
    ...bams,
    ...cracks,
    ...dots,
    ...winds,
    ...dragons.filter((dragon) => dragon.rank !== 'k'),
    ...flowers,
  ];
  if (difficulty === 'easy') return base.map((card) => card.id);
  const tier1 = shuffle([frogs, lotuses, sparrows], random);
  const tier2 = shuffle([mutations, taijitus, phoenixes], random);
  const tier3 = shuffle([elements, gems, jokers], random);
  if (difficulty === 'medium') {
    const deck = [
      ...base,
      ...pick(tier1, 1),
      ...pick(tier2, 1),
      ...pick(tier3, 1),
    ];
    return deck.map((card) => card.id);
  }
  const shadow = shadows[Math.floor(random() * shadows.length)];
  const deck = [
    ...base,
    ...dragons.filter((dragon) => dragon.rank === 'k'),
    ...pick(tier1, 2),
    ...pick(tier2, 2),
    ...pick(tier3, 2),
    ...(shadow ? [shadow] : []),
  ];
  return deck.map((card) => card.id);
}

export function newGame(difficulty: Difficulty, random: Random): GameState {
  const deck = deckFor(difficulty, random);
  const positions = SLOTS.slice(0, deck.length * 2).map((slot, i) => ({
    id: `t${String(i + 1)}`,
    cardId: '',
    ...slot,
  }));
  const pairs = deck.map((cardId) => [cardId, cardId] as const);
  const tiles = layPairs(positions, pairs, random).sort(
    (a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)),
  );
  return {
    difficulty,
    tiles,
    selected: null,
    points: 0,
    dragonRun: null,
    phoenixRun: null,
    temporaryMaterial: null,
  };
}

// --- Saving -------------------------------------------------------------------

export type SavedTile = [
  id: string,
  cardId: string,
  x: number,
  y: number,
  z: number,
];

export type SavedGame = {
  difficulty: Difficulty;
  tiles: SavedTile[];
  selected: string | null;
  points: number;
  dragonRun: { color: Color; combo: number } | null;
  phoenixRun: { number: number | null; combo: number } | null;
  temporaryMaterial: TemporaryMaterial | null;
};

export function serialize(state: GameState): SavedGame {
  return {
    difficulty: state.difficulty,
    tiles: state.tiles.map((tile) => [
      tile.id,
      tile.cardId,
      tile.x,
      tile.y,
      tile.z,
    ]),
    selected: state.selected,
    points: state.points,
    dragonRun: state.dragonRun && { ...state.dragonRun },
    phoenixRun: state.phoenixRun && { ...state.phoenixRun },
    temporaryMaterial: state.temporaryMaterial,
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isCount = (value: unknown, max = Infinity): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= max;

const colors: readonly unknown[] = ['r', 'g', 'b', 'k'];
const temporaryMaterials: readonly unknown[] = [
  'topaz',
  'garnet',
  'jade',
  'quartz',
];

function restoreTile(value: unknown): Tile | null {
  if (!Array.isArray(value) || value.length !== 5) return null;
  const [id, cardId, x, y, z] = value as unknown[];
  if (typeof id !== 'string' || id === '' || !isCardId(cardId)) return null;
  if (!isCount(x, MAP_WIDTH) || !isCount(y, MAP_HEIGHT) || !isCount(z, 20)) {
    return null;
  }
  return { id, cardId, x, y, z };
}

function restoreRun<Run extends DragonRun | PhoenixRun>(
  value: unknown,
  check: (run: Record<string, unknown>) => Run | null,
): Run | null | undefined {
  if (value === null) return null;
  if (!isRecord(value) || !isCount(value.combo, MAX_COMBO) || value.combo < 1) {
    return undefined;
  }
  return check(value) ?? undefined;
}

/** A saved game, or `null` if it is missing or invalid. */
export function restore(saved: unknown): GameState | null {
  if (!isRecord(saved)) return null;
  const { difficulty, selected, points, temporaryMaterial } = saved;
  if (!difficulties.includes(difficulty as Difficulty)) return null;
  if (!Array.isArray(saved.tiles) || !isCount(points)) return null;

  const tiles: Tile[] = [];
  const ids = new Set<string>();
  const cells = new Set<string>();
  for (const value of saved.tiles as unknown[]) {
    const tile = restoreTile(value);
    if (!tile || ids.has(tile.id)) return null;
    const cell = key(tile.x, tile.y, tile.z);
    if (cells.has(cell)) return null;
    ids.add(tile.id);
    cells.add(cell);
    tiles.push(tile);
  }
  if (
    selected !== null &&
    !(typeof selected === 'string' && ids.has(selected))
  ) {
    return null;
  }
  if (
    temporaryMaterial !== null &&
    !temporaryMaterials.includes(temporaryMaterial)
  ) {
    return null;
  }
  const dragonRun = restoreRun<DragonRun>(saved.dragonRun, (run) =>
    colors.includes(run.color)
      ? { color: run.color as Color, combo: run.combo as number }
      : null,
  );
  const phoenixRun = restoreRun<PhoenixRun>(saved.phoenixRun, (run) =>
    run.number === null || isCount(run.number, 9)
      ? { number: run.number, combo: run.combo as number }
      : null,
  );
  if (dragonRun === undefined || phoenixRun === undefined) return null;

  return {
    difficulty: difficulty as Difficulty,
    tiles,
    selected: selected,
    points,
    dragonRun,
    phoenixRun,
    temporaryMaterial: temporaryMaterial as TemporaryMaterial | null,
  };
}
