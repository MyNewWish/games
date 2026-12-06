import {
  allDigits,
  bitCount,
  boxes,
  colOf,
  cols,
  digitOf,
  isConsistent,
  peers,
  rowOf,
  rows,
  units,
  type Grid,
} from './grid.ts';

/** Every tier, easiest first. */
export const tiers = ['easy', 'medium', 'hard'] as const;

/** How hard a puzzle is for a person, by the hardest technique it needs. */
export type Tier = (typeof tiers)[number];

/** A record with one value per tier. */
export function byTier<T>(value: (tier: Tier) => T): Record<Tier, T> {
  return Object.fromEntries(tiers.map((tier) => [tier, value(tier)])) as Record<
    Tier,
    T
  >;
}

/**
 * Solves the puzzle the way a person would, always trying the easiest
 * technique first, and returns the hardest tier it needed:
 * - easy: naked and hidden singles
 * - medium: naked/hidden pairs, pointing pairs/triples, box-line reduction
 * - hard: naked/hidden triples and quads, X-Wing, Swordfish, XY-Wing
 *
 * Returns 'ungradable' if these techniques can't finish it (including
 * puzzles with no solution or more than one).
 */
export function grade(grid: Grid): Tier | 'ungradable' {
  if (!isConsistent(grid)) return 'ungradable';
  const board = new Board(grid);
  let hardest = 0;
  while (!board.solved()) {
    if (board.broken()) return 'ungradable';
    const tier = techniques.findIndex((tierTechniques) =>
      tierTechniques.some((technique) => technique(board)),
    );
    if (tier === -1) return 'ungradable';
    hardest = Math.max(hardest, tier);
  }
  if (!isConsistent(board.cells)) return 'ungradable';
  return tiers[hardest] ?? 'ungradable';
}

/** The name of a solving technique, as a person would say it. */
export type TechniqueName =
  | 'hidden single'
  | 'naked single'
  | 'naked pair'
  | 'hidden pair'
  | 'pointing pair'
  | 'pointing triple'
  | 'box-line reduction'
  | 'naked triple'
  | 'hidden triple'
  | 'naked quad'
  | 'hidden quad'
  | 'X-Wing'
  | 'Swordfish'
  | 'XY-Wing';

/** The kind of unit a hidden single was found in. */
export type UnitKind = 'row' | 'column' | 'box';

/** The next cell a person can fill, and how they'd find it. */
export interface Step {
  readonly index: number;
  readonly digit: number;
  /** The single that places the digit. */
  readonly technique: 'hidden single' | 'naked single';
  /** Where a hidden single was found. */
  readonly unit?: UnitKind;
  /**
   * Techniques that had to clear candidates first, easiest first and each
   * named once; empty when the single was there from the start.
   */
  readonly uses: readonly TechniqueName[];
}

/**
 * The next cell a person can fill from this grid, using the easiest
 * technique that makes progress (the same techniques, in the same order, as
 * `grade`). Returns `undefined` if the grid is full, breaks the rules, or
 * these techniques can't place another digit.
 */
export function nextStep(grid: Grid): Step | undefined {
  if (!isConsistent(grid)) return undefined;
  const board = new Board(grid);
  const uses: TechniqueName[] = [];
  while (!board.solved() && !board.broken()) {
    let move: Move | false = false;
    for (const technique of techniques.flat()) {
      move = technique(board);
      if (move) break;
    }
    if (!move) return undefined;
    if (move.placed) {
      const { index, digit, unit } = move.placed;
      const technique =
        move.technique === 'naked single' ? 'naked single' : 'hidden single';
      return unit
        ? { index, digit, technique, unit, uses }
        : { index, digit, technique, uses };
    }
    if (!uses.includes(move.technique)) uses.push(move.technique);
  }
  return undefined;
}

/** A grid being solved: placed digits plus each empty cell's candidates. */
class Board {
  readonly cells: number[];
  /** Candidate bitmask per cell; 0 for a filled cell. */
  readonly candidates: number[];

  constructor(grid: Grid) {
    this.cells = [...grid];
    this.candidates = this.cells.map(() => allDigits);
    this.cells.forEach((digit, index) => {
      if (digit !== 0) this.place(index, digit);
    });
  }

  place(index: number, digit: number) {
    this.cells[index] = digit;
    this.candidates[index] = 0;
    for (const peer of peers[index] ?? []) this.eliminate(peer, 1 << digit);
  }

  /** Removes digits from a cell's candidates; true if any were there. */
  eliminate(index: number, mask: number): boolean {
    const before = this.candidates[index] ?? 0;
    const after = before & ~mask;
    this.candidates[index] = after;
    return after !== before;
  }

  solved() {
    return this.cells.every((digit) => digit !== 0);
  }

  /** True if an empty cell has no candidates left. */
  broken() {
    return this.cells.some(
      (digit, index) => digit === 0 && this.candidates[index] === 0,
    );
  }

  /** The cells of a unit where a digit is still a candidate. */
  placesFor(unit: readonly number[], digit: number): number[] {
    return unit.filter(
      (index) => ((this.candidates[index] ?? 0) & (1 << digit)) !== 0,
    );
  }
}

/** One step of progress: a digit placed, or candidates cleared. */
interface Move {
  readonly technique: TechniqueName;
  readonly placed?: {
    readonly index: number;
    readonly digit: number;
    readonly unit?: UnitKind;
  };
}

/**
 * A technique makes one step of progress and says what it did, or returns
 * false.
 */
type Technique = (board: Board) => Move | false;

const nakedSingle: Technique = (board) => {
  const index = board.candidates.findIndex((mask) => bitCount(mask) === 1);
  if (index === -1) return false;
  const digit = digitOf(board.candidates[index] ?? 0);
  board.place(index, digit);
  return { technique: 'naked single', placed: { index, digit } };
};

/** Boxes first: a person cross-hatching a box spots those most easily. */
const unitsByKind: readonly (readonly [UnitKind, readonly number[]])[] = [
  ...boxes.map((unit) => ['box', unit] as const),
  ...rows.map((unit) => ['row', unit] as const),
  ...cols.map((unit) => ['column', unit] as const),
];

const hiddenSingle: Technique = (board) => {
  for (const [kind, unit] of unitsByKind) {
    for (let digit = 1; digit <= 9; digit++) {
      const places = board.placesFor(unit, digit);
      if (places.length === 1 && places[0] !== undefined) {
        board.place(places[0], digit);
        return {
          technique: 'hidden single',
          placed: { index: places[0], digit, unit: kind },
        };
      }
    }
  }
  return false;
};

/**
 * Naked subset: n cells of a unit whose candidates together are just n
 * digits; those digits leave the unit's other cells.
 */
const nakedSubset =
  (size: 2 | 3 | 4): Technique =>
  (board) => {
    for (const unit of units) {
      const open = unit.filter((index) => {
        const count = bitCount(board.candidates[index] ?? 0);
        return count >= 2 && count <= size;
      });
      for (const group of combinations(open, size)) {
        const digits = group.reduce(
          (mask, index) => mask | (board.candidates[index] ?? 0),
          0,
        );
        if (bitCount(digits) !== size) continue;
        let progress = false;
        for (const index of unit) {
          if (!group.includes(index)) {
            progress = board.eliminate(index, digits) || progress;
          }
        }
        if (progress) return { technique: `naked ${subsetNames[size]}` };
      }
    }
    return false;
  };

/**
 * Hidden subset: n digits that fit in only the same n cells of a unit; those
 * cells lose every other candidate.
 */
const hiddenSubset =
  (size: 2 | 3 | 4): Technique =>
  (board) => {
    for (const unit of units) {
      const digits = range1to9().filter((digit) => {
        const count = board.placesFor(unit, digit).length;
        return count >= 2 && count <= size;
      });
      for (const group of combinations(digits, size)) {
        const cells = new Set(
          group.flatMap((digit) => board.placesFor(unit, digit)),
        );
        if (cells.size !== size) continue;
        const keep = group.reduce((mask, digit) => mask | (1 << digit), 0);
        let progress = false;
        for (const index of cells) {
          progress = board.eliminate(index, allDigits & ~keep) || progress;
        }
        if (progress) return { technique: `hidden ${subsetNames[size]}` };
      }
    }
    return false;
  };

/**
 * Locked candidates. Pointing: a digit's places in a box all share a row or
 * column, so it leaves the rest of that line. Box-line reduction: a digit's
 * places in a row or column all share a box, so it leaves the rest of the box.
 */
const lockedCandidates =
  (
    from: readonly (readonly number[])[],
    to: readonly (readonly number[])[],
    name: (places: number) => TechniqueName,
  ): Technique =>
  (board) => {
    for (const unit of from) {
      for (let digit = 1; digit <= 9; digit++) {
        const places = board.placesFor(unit, digit);
        if (places.length < 2) continue;
        const target = to.find((other) =>
          places.every((index) => other.includes(index)),
        );
        if (!target) continue;
        let progress = false;
        for (const index of target) {
          if (!unit.includes(index)) {
            progress = board.eliminate(index, 1 << digit) || progress;
          }
        }
        if (progress) return { technique: name(places.length) };
      }
    }
    return false;
  };

const pointing = lockedCandidates(boxes, [...rows, ...cols], (places) =>
  places === 2 ? 'pointing pair' : 'pointing triple',
);
const boxLineReduction = lockedCandidates(
  [...rows, ...cols],
  boxes,
  () => 'box-line reduction',
);

/**
 * Fish (X-Wing for 2, Swordfish for 3): in n rows a digit fits only within
 * the same n columns, so it leaves those columns' other rows (and the same
 * with rows and columns swapped).
 */
const fish =
  (size: 2 | 3): Technique =>
  (board) => {
    for (const [lines, crossLines, lineOf, crossOf] of [
      [rows, cols, rowOf, colOf],
      [cols, rows, colOf, rowOf],
    ] as const) {
      for (let digit = 1; digit <= 9; digit++) {
        const positions = lines.map((line) =>
          board.placesFor(line, digit).map(crossOf),
        );
        const candidates = range(9).filter((line) => {
          const count = positions[line]?.length ?? 0;
          return count >= 2 && count <= size;
        });
        for (const group of combinations(candidates, size)) {
          const covered = new Set(
            group.flatMap((line) => positions[line] ?? []),
          );
          if (covered.size !== size) continue;
          let progress = false;
          for (const cross of covered) {
            for (const index of crossLines[cross] ?? []) {
              if (!group.includes(lineOf(index))) {
                progress = board.eliminate(index, 1 << digit) || progress;
              }
            }
          }
          if (progress) {
            return { technique: size === 2 ? 'X-Wing' : 'Swordfish' };
          }
        }
      }
    }
    return false;
  };

/**
 * XY-Wing: a pivot with candidates {x, y} sees one pincer with {x, z} and
 * another with {y, z}; one pincer must be z, so z leaves every cell that sees
 * both pincers.
 */
const xyWing: Technique = (board) => {
  const pairs = range(81).filter(
    (index) => bitCount(board.candidates[index] ?? 0) === 2,
  );
  for (const pivot of pairs) {
    const pivotMask = board.candidates[pivot] ?? 0;
    const wings = (peers[pivot] ?? []).filter((index) => {
      const mask = board.candidates[index] ?? 0;
      return bitCount(mask) === 2 && bitCount(mask & pivotMask) === 1;
    });
    for (const [first, second] of combinations(wings, 2)) {
      if (first === undefined || second === undefined) continue;
      const a = board.candidates[first] ?? 0;
      const b = board.candidates[second] ?? 0;
      const z = a & b & ~pivotMask;
      if (bitCount(z) !== 1 || (a & b & pivotMask) !== 0) continue;
      let progress = false;
      for (const index of peers[first] ?? []) {
        if (index !== second && peers[second]?.includes(index)) {
          progress = board.eliminate(index, z) || progress;
        }
      }
      if (progress) return { technique: 'XY-Wing' };
    }
  }
  return false;
};

/** Techniques by tier, easiest first. */
const techniques: readonly (readonly Technique[])[] = [
  [hiddenSingle, nakedSingle],
  [nakedSubset(2), hiddenSubset(2), pointing, boxLineReduction],
  [
    nakedSubset(3),
    hiddenSubset(3),
    nakedSubset(4),
    hiddenSubset(4),
    fish(2),
    fish(3),
    xyWing,
  ],
];

const subsetNames = { 2: 'pair', 3: 'triple', 4: 'quad' } as const;

function range(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i);
}

/** Every way to choose `size` items from `items`, in order. */
function combinations<T>(items: readonly T[], size: number): T[][] {
  if (size === 0) return [[]];
  return items.flatMap((item, i) =>
    combinations(items.slice(i + 1), size - 1).map((rest) => [item, ...rest]),
  );
}

function range1to9(): number[] {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9];
}
