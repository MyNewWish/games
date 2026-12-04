import type { PreviewScript } from '../../platform';

/** Slides and merges tiles with keys and drags, starting from a fresh board. */
export const previewScript: PreviewScript = async (driver) => {
  await driver.wait(400);
  await driver.press('ArrowLeft');
  await driver.wait(450);
  await driver.press('ArrowDown');
  await driver.wait(450);
  await driver.drag([0.7, 0.5], [0.3, 0.5]);
  await driver.wait(450);
  await driver.press('ArrowUp');
  await driver.wait(450);
  await driver.press('ArrowRight');
  await driver.wait(450);
  await driver.drag([0.5, 0.3], [0.5, 0.7]);
  await driver.wait(450);
  await driver.poster();
  await driver.press('ArrowLeft');
  await driver.wait(700);
};
