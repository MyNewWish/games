import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { gameBoundaries } from './eslint/rules/game-boundaries.js';
import { gameNoDirectAudio } from './eslint/rules/game-no-direct-audio.js';
import { kebabCaseFilename } from './eslint/rules/kebab-case-filename.js';

const local = {
  rules: {
    'game-boundaries': gameBoundaries,
    'game-no-direct-audio': gameNoDirectAudio,
    'kebab-case-filename': kebabCaseFilename,
  },
};

export default defineConfig([
  globalIgnores(['dist', 'coverage']),
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.strictTypeChecked],
    plugins: { local },
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      'local/kebab-case-filename': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ExportDefaultDeclaration',
          message: 'Use named exports only.',
        },
        {
          selector: "ExportSpecifier[exported.name='default']",
          message: 'Use named exports only.',
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [
      reactHooks.configs.flat['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['src/games/**/*.{js,jsx,ts,tsx}'],
    rules: {
      'local/game-boundaries': 'error',
      'local/game-no-direct-audio': 'error',
      'no-restricted-globals': [
        'error',
        ...['localStorage', 'sessionStorage', 'indexedDB'].map((name) => ({
          name,
          message: "Games must use the platform's game storage instead.",
        })),
      ],
      'no-restricted-properties': [
        'error',
        ...['localStorage', 'sessionStorage', 'indexedDB'].flatMap((property) =>
          ['window', 'globalThis', 'self'].map((object) => ({
            object,
            property,
            message: "Games must use the platform's game storage instead.",
          })),
        ),
      ],
    },
  },
  {
    files: ['eslint/**/*.js', 'scripts/**/*.ts', '*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  {
    // Tool configs must default-export.
    files: ['*.config.{js,ts}'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  prettier,
]);
