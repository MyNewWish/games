import { describe, expect, it } from 'vitest';
import { countSolutions, parseGrid, solve } from './solver.ts';

/** Project Euler problem 96, grid 01: a published puzzle with one solution. */
const euler01 =
  '003020600900305001001806400008102900700000008006708200002609500800203009005010300';
const euler01Solution =
  '483921657967345821251876493548132976729564138136798245372689514814253769695417382';

function grid(text: string) {
  const parsed = parseGrid(text);
  if (!parsed) throw new Error('invalid test grid');
  return parsed;
}

describe('countSolutions', () => {
  it('finds exactly one solution for a published puzzle', () => {
    expect(countSolutions(grid(euler01))).toBe(1);
  });

  it('reports two or more when an 8/6 rectangle can be swapped', () => {
    // The Euler 01 solution with r1c2, r1c7, r2c2 and r2c7 blanked: 8 and 6
    // fit either way round.
    const twoWays =
      '4.3921.57' +
      '9.7345.21' +
      '251876493' +
      '548132976' +
      '729564138' +
      '136798245' +
      '372689514' +
      '814253769' +
      '695417382';
    expect(countSolutions(grid(twoWays))).toBe(2);
  });

  it('finds no solution when two givens clash', () => {
    // Euler 01 with a second 3 added to the top row.
    const clash =
      '303020600900305001001806400008102900700000008006708200002609500800203009005010300';
    expect(countSolutions(grid(clash))).toBe(0);
  });

  it('finds no solution for a full grid that breaks the rules', () => {
    // The Euler 01 solution with its first cell changed from 4 to 8.
    const broken =
      '883921657967345821251876493548132976729564138136798245372689514814253769695417382';
    expect(countSolutions(grid(broken))).toBe(0);
  });

  it('finds no solution when a cell has no digit left', () => {
    // r1c1 is empty but its row holds 1–8 and its column holds 9.
    const stuck = '.12345678' + '9........' + '.'.repeat(63);
    expect(countSolutions(grid(stuck))).toBe(0);
  });

  it('reports two or more for an empty grid', () => {
    expect(countSolutions(grid('.'.repeat(81)))).toBe(2);
  });
});

describe('solve', () => {
  it('returns the published solution', () => {
    expect(solve(grid(euler01))).toEqual(grid(euler01Solution));
  });

  it('returns nothing for an impossible puzzle', () => {
    const stuck = '.12345678' + '9........' + '.'.repeat(63);
    expect(solve(grid(stuck))).toBeUndefined();
  });
});
