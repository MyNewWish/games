import type { PreviewScript } from '../../platform';

/**
 * Opens the first puzzle (a smile) and solves it by keyboard, eyes first,
 * then the mouth, until the picture appears.
 */
export const previewScript: PreviewScript = async (driver) => {
  await driver.wait(300);
  await driver.press('Tab');
  await driver.press('Tab');
  await driver.press('Enter');
  await driver.wait(400);
  const steps: string[] = [
    'ArrowRight',
    ' ',
    'ArrowDown',
    ' ',
    'ArrowRight',
    'ArrowRight',
    ' ',
    'ArrowUp',
    ' ',
    'ArrowRight',
    'ArrowDown',
    'ArrowDown',
    'ArrowDown',
    ' ',
    'ArrowDown',
    ' ',
    'ArrowLeft',
    ' ',
    'ArrowLeft',
    ' ',
    'ArrowLeft',
    ' ',
    'ArrowLeft',
    ' ',
    'ArrowUp',
    ' ',
  ];
  for (const key of steps) {
    await driver.press(key);
    await driver.wait(key === ' ' ? 140 : 70);
  }
  await driver.wait(900);
  await driver.poster();
  await driver.wait(400);
};
