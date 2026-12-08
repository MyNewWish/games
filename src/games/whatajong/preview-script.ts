import type { PreviewScript } from '../../platform';

/**
 * Plays the seeded Easy deal: two blue dragons start a dragon run, two blue
 * pairs build the combo, then a south wind blows the upper tiles down.
 * Points are where those tiles sit at 640 × 480.
 */
export const previewScript: PreviewScript = async (driver) => {
  const pair = async (
    a: readonly [number, number],
    b: readonly [number, number],
  ) => {
    await driver.tap(...a);
    await driver.wait(260);
    await driver.tap(...b);
    await driver.wait(520);
  };
  await driver.wait(400);
  await pair([0.43, 0.674], [0.557, 0.674]); // blue dragons
  await pair([0.479, 0.358], [0.479, 0.764]); // dot 4s
  await driver.poster();
  await pair([0.521, 0.764], [0.612, 0.853]); // dot 3s
  await pair([0.612, 0.285], [0.557, 0.512]); // south winds
  await driver.wait(700);
};
