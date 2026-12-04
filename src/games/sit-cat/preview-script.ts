import type { PreviewScript } from '../../platform';

/** Films the cat through a few reactions; it ends sitting, as it started. */
export const previewScript: PreviewScript = async (driver) => {
  await driver.wait(300);
  await driver.poster();
  await driver.press(' ');
  await driver.wait(1300);
  await driver.tap(0.5, 0.5);
  await driver.wait(1300);
  await driver.press('Enter');
  await driver.wait(2100);
};
