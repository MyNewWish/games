import { describe, expect, it } from 'vitest';
import { hintMessage } from './hint-message.ts';

/** Cell index from 1-based row and column. */
const at = (row: number, col: number) => (row - 1) * 9 + (col - 1);

describe('hintMessage', () => {
  it('names the wrong digit and where it is', () => {
    expect(hintMessage({ kind: 'mistake', index: at(1, 2), digit: 5 })).toBe(
      'The 5 in row 1, column 2 is wrong.',
    );
  });

  it('names the unit of a hidden single', () => {
    expect(
      hintMessage({
        kind: 'fill',
        index: at(2, 2),
        digit: 6,
        technique: 'hidden single',
        unit: 'box',
        uses: [],
      }),
    ).toBe('Only place for 6 in this box.');
  });

  it('says a naked single is the only digit that fits', () => {
    expect(
      hintMessage({
        kind: 'fill',
        index: 0,
        digit: 4,
        technique: 'naked single',
        uses: [],
      }),
    ).toBe('Only 4 fits in this cell.');
  });

  it('lists the techniques needed first, with the right article', () => {
    expect(
      hintMessage({
        kind: 'fill',
        index: 0,
        digit: 3,
        technique: 'hidden single',
        unit: 'row',
        uses: ['naked pair', 'X-Wing'],
      }),
    ).toBe('Only place for 3 in this row (after a naked pair, then X-Wing).');
    expect(
      hintMessage({
        kind: 'fill',
        index: 0,
        digit: 3,
        technique: 'naked single',
        uses: ['X-Wing'],
      }),
    ).toBe('Only 3 fits in this cell (after an X-Wing).');
  });

  it('just gives the digit when no technique placed it', () => {
    expect(hintMessage({ kind: 'fill', index: 0, digit: 7, uses: [] })).toBe(
      'This cell is 7.',
    );
  });
});
