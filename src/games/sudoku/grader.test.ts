import { describe, expect, it } from 'vitest';
import { grade } from './grader.ts';
import { parseGrid } from './solver.ts';

function grid(text: string) {
  const parsed = parseGrid(text);
  if (!parsed) throw new Error('invalid test grid');
  return parsed;
}

describe('grade', () => {
  it('grades a singles-only puzzle Easy', () => {
    // Project Euler 96, grid 01: solved with naked and hidden singles alone.
    expect(
      grade(
        grid(
          '003020600900305001001806400008102900700000008006708200002609500800203009005010300',
        ),
      ),
    ).toBe('easy');
  });

  it('grades a puzzle that needs pairs Medium', () => {
    // SudokuWiki's "Naked Pairs" example: singles stall, pairs unlock it.
    expect(
      grade(
        grid(
          '400000938032094100095300240370609004529001673604703090957008300003900400240030709',
        ),
      ),
    ).toBe('medium');
  });

  it('grades a puzzle that needs an X-Wing Hard', () => {
    // SudokuWiki's "X-Wing" example 1: stuck after pairs and pointing until
    // an X-Wing clears it.
    expect(
      grade(
        grid(
          '100000569492056108056109240009640801064010000218035604040500016905061402621000005',
        ),
      ),
    ).toBe('hard');
  });

  it('reports a puzzle beyond its techniques as ungradable', () => {
    // Arto Inkala's 2012 "world's hardest sudoku": unique, but it needs
    // chains or guessing.
    expect(
      grade(
        grid(
          '800000000003600000070090000050007000000045700000100030001000068008500010090000400',
        ),
      ),
    ).toBe('ungradable');
  });

  it('reports a grid with many solutions as ungradable', () => {
    expect(grade(grid('.'.repeat(81)))).toBe('ungradable');
  });
});
