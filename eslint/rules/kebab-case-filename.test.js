import { RuleTester } from 'eslint';
import { describe, it } from 'vitest';
import { kebabCaseFilename } from './kebab-case-filename.js';

RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
});

tester.run('local/kebab-case-filename', kebabCaseFilename, {
  valid: [
    { filename: '/repo/src/store/store-page.tsx', code: '' },
    { filename: '/repo/src/app.test.tsx', code: '' },
    { filename: '/repo/vite.config.ts', code: '' },
    { filename: '/repo/src/games/2048/game-2048.ts', code: '' },
    { filename: 'C:\\repo\\src\\store\\store-page.tsx', code: '' },
  ],
  invalid: [
    {
      filename: '/repo/src/StorePage.tsx',
      code: '',
      errors: [{ messageId: 'notKebab' }],
    },
    {
      filename: '/repo/src/store_page.tsx',
      code: '',
      errors: [{ messageId: 'notKebab' }],
    },
    {
      filename: '/repo/src/storePage.test.tsx',
      code: '',
      errors: [{ messageId: 'notKebab' }],
    },
  ],
});
