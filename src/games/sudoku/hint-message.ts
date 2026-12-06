import { colOf, rowOf } from './grid.ts';
import type { Hint } from './rules.ts';

/** A hint as a short sentence for the player. */
export function hintMessage(hint: Hint): string {
  const digit = String(hint.digit);
  if (hint.kind === 'mistake') {
    const where = `row ${String(rowOf(hint.index) + 1)}, column ${String(colOf(hint.index) + 1)}`;
    return `The ${digit} in ${where} is wrong.`;
  }
  if (!hint.technique) return `This cell is ${digit}.`;
  const single = hint.unit
    ? `Only place for ${digit} in this ${hint.unit}`
    : `Only ${digit} fits in this cell`;
  if (hint.uses.length === 0) return `${single}.`;
  const first = hint.uses[0] ?? '';
  const article = first.startsWith('X') ? 'an' : 'a';
  return `${single} (after ${article} ${hint.uses.join(', then ')}).`;
}
