/**
 * A 9×9 grid as 81 digits in reading order (row by row), 0 for an empty cell.
 */
export type Grid = readonly number[];

/** Bit `d` (1–9) set means digit `d` is still possible. */
export const allDigits = 0b11_1111_1110;

/** The 27 units: 9 rows, 9 columns, 9 boxes, each as 9 cell indexes. */
export const rows: readonly (readonly number[])[] = range(9).map((r) =>
  range(9).map((c) => r * 9 + c),
);
export const cols: readonly (readonly number[])[] = range(9).map((c) =>
  range(9).map((r) => r * 9 + c),
);
export const boxes: readonly (readonly number[])[] = range(9).map((b) =>
  range(9).map(
    (i) =>
      (Math.floor(b / 3) * 3 + Math.floor(i / 3)) * 9 + (b % 3) * 3 + (i % 3),
  ),
);
export const units = [...rows, ...cols, ...boxes];

export const rowOf = (index: number) => Math.floor(index / 9);
export const colOf = (index: number) => index % 9;
export const boxOf = (index: number) =>
  Math.floor(rowOf(index) / 3) * 3 + Math.floor(colOf(index) / 3);

/** The 20 other cells sharing a row, column or box with each cell. */
export const peers: readonly (readonly number[])[] = range(81).map((index) => {
  const all = new Set([
    ...(rows[rowOf(index)] ?? []),
    ...(cols[colOf(index)] ?? []),
    ...(boxes[boxOf(index)] ?? []),
  ]);
  all.delete(index);
  return [...all];
});

/**
 * Reads a grid from 81 characters: digits 1–9 for clues, `0` or `.` for empty
 * cells. Whitespace is ignored. Returns `undefined` for anything else.
 */
export function parseGrid(text: string): Grid | undefined {
  const chars = text.replace(/\s/g, '');
  if (!/^[0-9.]{81}$/.test(chars)) return undefined;
  return Array.from({ length: 81 }, (_, i) =>
    chars[i] === '.' ? 0 : Number(chars[i]),
  );
}

/** Digits not yet used by any peer of the cell, as a bitmask. */
export function candidatesAt(cells: Grid, index: number): number {
  let used = 0;
  for (const peer of peers[index] ?? []) used |= 1 << (cells[peer] ?? 0);
  return allDigits & ~used;
}

/** True if no digit appears twice in any row, column or box. */
export function isConsistent(cells: Grid): boolean {
  return cells.every(
    (digit, index) =>
      digit === 0 || (candidatesAt(cells, index) & (1 << digit)) !== 0,
  );
}

export function bitCount(mask: number): number {
  let count = 0;
  for (let rest = mask; rest !== 0; rest &= rest - 1) count++;
  return count;
}

/** The highest digit in a mask (the only one, for a single-bit mask). */
export function digitOf(mask: number): number {
  return 31 - Math.clz32(mask);
}

function range(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i);
}
