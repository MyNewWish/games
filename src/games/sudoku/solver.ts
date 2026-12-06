import {
  bitCount,
  candidatesAt,
  digitOf,
  isConsistent,
  type Grid,
} from './grid.ts';

export { parseGrid, type Grid } from './grid.ts';

/**
 * Counts a puzzle's solutions, stopping at the second: 0 (impossible),
 * 1 (unique) or 2 (two or more).
 */
export function countSolutions(grid: Grid): 0 | 1 | 2 {
  if (!isConsistent(grid)) return 0;
  let found = 0;
  search([...grid], () => {
    found += 1;
    return found >= 2;
  });
  return found as 0 | 1 | 2;
}

/** The first solution found, or `undefined` if the puzzle has none. */
export function solve(grid: Grid): Grid | undefined {
  if (!isConsistent(grid)) return undefined;
  let solution: Grid | undefined;
  search([...grid], (cells) => {
    solution = [...cells];
    return true;
  });
  return solution;
}

/**
 * Backtracking with constraint propagation: fill every cell that has one
 * candidate, then branch on the cell with the fewest. Calls `onSolution` for
 * each solution; returns true to stop the search.
 */
function search(
  cells: number[],
  onSolution: (cells: Grid) => boolean,
): boolean {
  const placed: number[] = [];
  const undo = () => {
    for (const index of placed) cells[index] = 0;
  };
  for (;;) {
    let best = -1;
    let bestMask = 0;
    let bestCount = 10;
    let forced = false;
    for (let index = 0; index < 81; index++) {
      if (cells[index] !== 0) continue;
      const mask = candidatesAt(cells, index);
      const count = bitCount(mask);
      if (count === 0) {
        undo();
        return false;
      }
      if (count === 1) {
        cells[index] = digitOf(mask);
        placed.push(index);
        forced = true;
      } else if (count < bestCount) {
        best = index;
        bestMask = mask;
        bestCount = count;
      }
    }
    if (forced) continue;
    if (best === -1) {
      const stop = onSolution(cells);
      undo();
      return stop;
    }
    for (let digit = 1; digit <= 9; digit++) {
      if ((bestMask & (1 << digit)) === 0) continue;
      cells[best] = digit;
      if (search(cells, onSolution)) {
        cells[best] = 0;
        undo();
        return true;
      }
    }
    cells[best] = 0;
    undo();
    return false;
  }
}
