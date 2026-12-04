import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, it } from 'vitest';
import { gameBoundaries } from './game-boundaries.js';

RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({
  languageOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    parser: tseslint.parser,
  },
});

const game = '/repo/src/games/sit-cat/game.ts';
const nested = '/repo/src/games/sit-cat/render/draw.ts';
const windowsGame = 'C:\\repo\\src\\games\\sit-cat\\game.ts';

tester.run('local/game-boundaries', gameBoundaries, {
  valid: [
    { filename: game, code: "import { x } from './rules';" },
    { filename: nested, code: "import { x } from '../rules';" },
    { filename: game, code: "import { x } from '../../platform';" },
    { filename: game, code: "import { x } from '../../platform/';" },
    { filename: game, code: "import { x } from '../../platform/index';" },
    { filename: nested, code: "import { x } from '../../../platform';" },
    { filename: game, code: "import { useState } from 'react';" },
    { filename: game, code: "import { x } from '@scope/package';" },
    { filename: game, code: "const m = import('./lazy');" },
    { filename: game, code: "export { x } from './rules';" },
    { filename: game, code: "type M = typeof import('./rules');" },
    { filename: windowsGame, code: "import { x } from './rules';" },
    { filename: windowsGame, code: "import { x } from '../../platform';" },
    // Files outside games are not restricted.
    {
      filename: '/repo/src/store/store-page.tsx',
      code: "import { x } from '../games/sit-cat/game';",
    },
  ],
  invalid: [
    "import { StorePage } from '../../store/store-page';",
    "import { x } from '../other-game/rules';",
    "import { x } from '../../platform/storage';",
    "export * from '../../strings';",
    "const m = import('../other-game/game');",
    "import { x } from '/src/store/store-page';",
    "import { x } from '@/store/store-page';",
    "import { x } from '~/store/store-page';",
    "import { x } from 'src/store/store-page';",
    "import x = require('../../store/store-page');",
    "type S = typeof import('../../store/store-page');",
  ]
    .map((code) => ({
      filename: game,
      code,
      errors: [{ messageId: 'outsideGame' }],
    }))
    .concat({
      filename: windowsGame,
      code: "import { x } from '../../store/store-page';",
      errors: [{ messageId: 'outsideGame' }],
    }),
});
