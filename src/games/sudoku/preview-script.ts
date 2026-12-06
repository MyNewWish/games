import type { PreviewScript } from '../../platform';

/**
 * Fills the top row of the seeded Easy puzzle by keyboard, then a cell by
 * tapping it and the pad. The digits are that puzzle's answers.
 */
export const previewScript: PreviewScript = async (driver) => {
  const keys = async (...sequence: string[]) => {
    for (const key of sequence) {
      await driver.press(key);
      await driver.wait(240);
    }
  };
  await driver.wait(500);
  await keys('5', 'ArrowRight', 'ArrowRight', '7', 'ArrowRight', '6');
  await driver.poster();
  await keys('ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', '9');
  // Row 2, column 1, then 9 on the pad beside the board.
  await driver.tap(0.052, 0.241);
  await driver.wait(350);
  await driver.tap(0.94, 0.597);
  await driver.wait(500);
};
