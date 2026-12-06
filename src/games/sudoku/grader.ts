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

/** How hard a puzzle is for a person, by the hardest technique it needs. */
export type Tier = 'easy' | 'medium' | 'hard';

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

const tiers: readonly Tier[] = ['easy', 'medium', 'hard'];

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

/** A technique makes one step of progress and returns true, or returns false. */
type Technique = (board: Board) => boolean;

const nakedSingle: Technique = (board) => {
  const index = board.candidates.findIndex((mask) => bitCount(mask) === 1);
  if (index === -1) return false;
  board.place(index, digitOf(board.candidates[index] ?? 0));
  return true;
};

const hiddenSingle: Technique = (board) => {
  for (const unit of units) {
    for (let digit = 1; digit <= 9; digit++) {
      const places = board.placesFor(unit, digit);
      if (places.length === 1 && places[0] !== undefined) {
        board.place(places[0], digit);
        return true;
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
  (size: number): Technique =>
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
        if (progress) return true;
      }
    }
    return false;
  };

/**
 * Hidden subset: n digits that fit in only the same n cells of a unit; those
 * cells lose every other candidate.
 */
const hiddenSubset =
  (size: number): Technique =>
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
        if (progress) return true;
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
  (from: readonly (readonly number[])[], to: readonly (readonly number[])[]) =>
  (board: Board): boolean => {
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
        if (progress) return true;
      }
    }
    return false;
  };

const pointing: Technique = lockedCandidates(boxes, [...rows, ...cols]);
const boxLineReduction: Technique = lockedCandidates([...rows, ...cols], boxes);

/**
 * Fish (X-Wing for 2, Swordfish for 3): in n rows a digit fits only within
 * the same n columns, so it leaves those columns' other rows (and the same
 * with rows and columns swapped).
 */
const fish =
  (size: number): Technique =>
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
          if (progress) return true;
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
      if (progress) return true;
    }
  }
  return false;
};

/** Techniques by tier, easiest first. */
const techniques: readonly (readonly Technique[])[] = [
  [nakedSingle, hiddenSingle],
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
