import type { PreviewScript } from '../../platform';

/** Opens the middle of a fresh Intermediate board, then walks the cursor and flags a cell. */
export const previewScript: PreviewScript = async (driver) => {
  await driver.wait(300);
  await driver.press('2');
  await driver.wait(400);
  await driver.tap(0.5, 0.55);
  await driver.wait(900);
  await driver.poster();
  for (const key of ['ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowLeft']) {
    await driver.press(key);
    await driver.wait(220);
  }
  await driver.press('f');
  await driver.wait(500);
  await driver.press('f');
  await driver.wait(500);
  await driver.press('1');
  await driver.wait(400);
};
