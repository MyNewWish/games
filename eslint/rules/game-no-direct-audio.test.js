import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, it } from 'vitest';
import { gameNoDirectAudio } from './game-no-direct-audio.js';

RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({
  languageOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    parser: tseslint.parser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

const game = '/repo/src/games/sit-cat/game.ts';
const windowsGame = 'C:\\repo\\src\\games\\2048\\game.ts';

tester.run('local/game-no-direct-audio', gameNoDirectAudio, {
  valid: [
    {
      filename: game,
      code: 'ctx.sound.play([{ frequency: 440, duration: 0.1 }]);',
    },
    // Local names that shadow the globals are not browser audio.
    { filename: game, code: 'const Audio = () => 1; Audio();' },
    {
      filename: game,
      code: 'function f(AudioContext) { return new AudioContext(); }',
    },
    // Type positions don't play anything.
    { filename: game, code: 'let c: AudioContext | undefined;' },
    { filename: game, code: "document.createElement('div');" },
    { filename: game, code: "const label = 'audio settings';" },
    { filename: game, code: 'const html = `<p>audio</p>`;' },
    { filename: game, code: 'thing.AudioContext;' },
    // Code outside game folders (the platform) may use audio APIs.
    {
      filename: '/repo/src/platform/sound-engine.ts',
      code: 'new AudioContext(); new Audio(); window.AudioContext;',
    },
    { filename: '/repo/src/games/index.ts', code: 'new Audio();' },
  ],
  invalid: [
    .../** @type {[string, string][]} */ ([
      ["new Audio('meow.mp3');", 'directAudio'],
      ['new AudioContext();', 'directAudio'],
      ['new webkitAudioContext();', 'directAudio'],
      ['new OfflineAudioContext(1, 100, 8000);', 'directAudio'],
      ['const ok = el instanceof HTMLAudioElement;', 'directAudio'],
      ['const C = AudioContext;', 'directAudio'],
      ["document.createElement('audio');", 'audioElement'],
      ["document.createElement('AUDIO');", 'audioElement'],
      [
        "document.createElementNS('http://www.w3.org/1999/xhtml', 'audio');",
        'audioElement',
      ],
      ['root.innerHTML = \'<audio src="a.mp3"></audio>\';', 'audioElement'],
      ['root.innerHTML = `<div><audio autoplay></div>`;', 'audioElement'],
    ]).map(([code, messageId]) => ({
      filename: game,
      code,
      errors: [{ messageId }],
    })),
    {
      filename: game,
      code: 'new window.AudioContext();',
      errors: [
        { messageId: 'directAudio', data: { name: 'window.AudioContext' } },
      ],
    },
    {
      filename: game,
      code: 'const C = globalThis.webkitAudioContext;',
      errors: [{ messageId: 'directAudio' }],
    },
    {
      filename: '/repo/src/games/sit-cat/view.tsx',
      code: 'const x = <audio src="a.mp3" />;',
      errors: [{ messageId: 'audioElement' }],
    },
    {
      filename: windowsGame,
      code: 'new Audio();',
      errors: [{ messageId: 'directAudio', data: { name: 'Audio' } }],
    },
  ],
});

// With the DOM lib (as in the real config), browser globals are implicit
// global variables rather than unresolved references.
const domTester = new RuleTester({
  languageOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    parser: tseslint.parser,
    parserOptions: { lib: ['esnext', 'dom'] },
  },
});

domTester.run('local/game-no-direct-audio (DOM lib)', gameNoDirectAudio, {
  valid: [
    { filename: game, code: 'let c: AudioContext | undefined;' },
    { filename: game, code: 'const Audio = () => 1; Audio();' },
  ],
  invalid: [
    {
      filename: game,
      code: 'export const c = new AudioContext();',
      errors: [{ messageId: 'directAudio', data: { name: 'AudioContext' } }],
    },
    {
      filename: game,
      code: "new Audio('a.mp3');",
      errors: [{ messageId: 'directAudio', data: { name: 'Audio' } }],
    },
  ],
});
