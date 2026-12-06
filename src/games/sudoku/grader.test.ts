import { describe, expect, it } from 'vitest';
import { grade, nextStep } from './grader.ts';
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

describe('nextStep', () => {
  it('finds the only place for a digit in a box', () => {
    // 7s in row 2, row 3 and column 1 leave r1c2 as the top-left box's only
    // place for 7 (r1c3 holds a 3).
    expect(
      nextStep(
        grid(
          '003000000000007000000000070000000000700000000000000000000000000000000000000000000',
        ),
      ),
    ).toEqual({
      index: 1,
      digit: 7,
      technique: 'hidden single',
      unit: 'box',
      uses: [],
    });
  });

  it('finds a cell where only one digit fits', () => {
    // r5c5 sees 1–4 in its row and 5, 6, 8, 9 in its column: only 7 fits,
    // and no digit is down to one place in any row, column or box.
    expect(
      nextStep(
        grid(
          '000050000000060000000080000000000000123400000000000000000000000000000000000090000',
        ),
      ),
    ).toEqual({ index: 40, digit: 7, technique: 'naked single', uses: [] });
  });

  it('names the techniques needed before a single appears', () => {
    // SudokuWiki's "X-Wing" example 1: singles and pairs stall until an
    // X-Wing clears the way, so following the steps meets one.
    let cells = grid(
      '100000569492056108056109240009640801064010000218035604040500016905061402621000005',
    );
    const used = new Set<string>();
    for (let step = nextStep(cells); step; step = nextStep(cells)) {
      step.uses.forEach((name) => used.add(name));
      const next = [...cells];
      next[step.index] = step.digit;
      cells = next;
    }
    expect(cells).not.toContain(0);
    expect(used).toContain('X-Wing');
  });

  it('returns nothing for a full grid', () => {
    expect(
      nextStep(
        grid(
          '483921657967345821251876493548132976729564138136798245372689514814253769695417382',
        ),
      ),
    ).toBeUndefined();
  });
});
