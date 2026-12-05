import type { PreviewScript } from '../../platform';

/**
 * Pencils in two notes, then solves the recorder's seeded 4×4 puzzle by key:
 *
 *   2 3 1 4
 *   4 1 3 2
 *   1 2 4 3
 *   3 4 2 1
 *
 * If the generator changes, re-run the puzzle for seed 1 and update the keys.
 */
export const previewScript: PreviewScript = async (driver) => {
  await driver.wait(300);
  const steps: string[] = [
    'Shift+2',
    'Shift+3',
    '2',
    'ArrowRight',
    '3',
    'ArrowRight',
    'ArrowRight',
    '4',
    'ArrowDown',
    '2',
    'ArrowLeft',
    '3',
    'ArrowLeft',
    '1',
    'ArrowLeft',
    '4',
    'ArrowDown',
    '1',
    'ArrowRight',
    '2',
    'ArrowRight',
    '4',
    'ArrowRight',
    '3',
    'ArrowDown',
    '1',
    'ArrowLeft',
    '2',
    'ArrowLeft',
    'ArrowLeft',
    '3',
  ];
  for (const key of steps) {
    await driver.press(key);
    await driver.wait(key.startsWith('Arrow') ? 60 : 130);
  }
  await driver.wait(700);
  await driver.poster();
  await driver.wait(300);
};
