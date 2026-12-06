import type { PreviewScript } from '../../platform';

/** Centre of a board cell at the 640×480 recording size (row, column 0–8). */
const cell = (row: number, col: number) =>
  [0.0225 + 0.0678 * (col + 0.5), 0.166 + 0.0905 * (row + 0.5)] as const;

/** Centre of a digit on the 3×3 pad beside the board. */
const pad = (digit: number) =>
  [
    [0.7, 0.797, 0.893][(digit - 1) % 3] ?? 0,
    [0.37, 0.474, 0.578][Math.floor((digit - 1) / 3)] ?? 0,
  ] as const;

const notes = [0.712, 0.781] as const;
const hintButton = [0.94, 0.781] as const;

/**
 * The recording starts from a fresh seeded Easy puzzle (40 empty cells), and
 * nobody solves that in six seconds. So the clip opens with a burst of 36
 * hints that fast-forwards to the last four cells, all in the bottom-right
 * box, then plays them like a person: pencil 5 and 7 into row 8, column 8;
 * tap Hint (it fills row 9, column 7 and explains why); fill the noted
 * cell from the pad and the last two from the keyboard; end on the win panel.
 * The cells and digits are that seeded puzzle's.
 */
export const previewScript: PreviewScript = async (driver) => {
  const tap = async (point: readonly [number, number], ms: number) => {
    await driver.tap(...point);
    await driver.wait(ms);
  };
  const press = async (key: string, ms: number) => {
    await driver.press(key);
    await driver.wait(ms);
  };

  await driver.wait(200);
  for (let step = 0; step < 36; step += 1) await driver.press('h');
  await driver.wait(400);

  // A note: 5 and 7 in row 8, column 8.
  await tap(cell(7, 7), 220);
  await tap(notes, 160);
  await tap(pad(5), 200);
  await tap(pad(7), 220);
  await tap(notes, 160);

  // A hint: fills row 9, column 7 and says why.
  await tap(hintButton, 450);
  await driver.poster();
  await driver.wait(250);

  // The noted cell from the pad, then the last two by keyboard.
  await tap(cell(7, 7), 180);
  await tap(pad(5), 280);
  await press('ArrowUp', 180);
  await press('7', 280);
  await tap(cell(8, 8), 180);
  await press('4', 1100);
};
