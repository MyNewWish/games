import path from 'node:path';

const GAMES_SEGMENT = '/src/games/';
/**
 * The parts of an ESTree / TSESTree node this rule reads. Typed structurally
 * because TS-only nodes (TSESTree) aren't part of the ESTree types.
 * @typedef {{ type: string, value?: unknown, loc?: import('estree').SourceLocation | null | undefined }} LiteralLike
 */

const NPM_PACKAGE = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*(\/.*)?$/i;

/**
 * Keeps each game self-contained: a file inside `src/games/<id>/` may import
 * only files in its own game folder, the platform's public entry point
 * (`src/platform` or `src/platform/index`), or npm packages.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const gameBoundaries = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Games may import only their own files, the platform public API, or packages.',
    },
    messages: {
      outsideGame:
        "Games may import only their own files or the platform public API ('src/platform'). '{{source}}' reaches outside.",
    },
    schema: [],
  },
  create(context) {
    const filename = context.filename.replaceAll('\\', '/');
    const at = filename.indexOf(GAMES_SEGMENT);
    if (at === -1) return {};

    const srcDir = filename.slice(0, at + '/src'.length);
    const pathInGames = filename.slice(at + GAMES_SEGMENT.length);
    const gameId = pathInGames.split('/')[0];
    // A file directly in src/games/ (not inside a game folder) is not a game file.
    if (!gameId || pathInGames === gameId) return {};

    const gameDir = `${srcDir}/games/${gameId}`;
    const platformEntries = new Set([
      `${srcDir}/platform`,
      `${srcDir}/platform/index`,
    ]);

    /** @param {string} source */
    const isAllowed = (source) => {
      if (source.startsWith('/')) return false;
      if (!source.startsWith('.')) {
        // Only real npm package names; path aliases (`@/…`, `~/…`, `src/…`) are rejected.
        return NPM_PACKAGE.test(source) && !source.startsWith('src/');
      }
      // `join` (not `resolve`) so drive-letter paths like `C:/…` are not treated as relative.
      const resolved = path.posix
        .join(path.posix.dirname(filename), source)
        .replace(/\/$/, '')
        .replace(/\.(ts|tsx|js|jsx)$/, '');
      return (
        resolved === gameDir ||
        resolved.startsWith(`${gameDir}/`) ||
        platformEntries.has(resolved)
      );
    };

    /** @param {LiteralLike | null | undefined} node */
    const check = (node) => {
      if (
        node?.type !== 'Literal' ||
        typeof node.value !== 'string' ||
        !node.loc
      )
        return;
      if (!isAllowed(node.value)) {
        context.report({
          loc: node.loc,
          messageId: 'outsideGame',
          data: { source: node.value },
        });
      }
    };

    return {
      // TypeScript: `import x = require('…')`
      /** @param {{ moduleReference?: { type: string, expression?: LiteralLike } }} node */
      TSImportEqualsDeclaration(node) {
        if (node.moduleReference?.type === 'TSExternalModuleReference') {
          check(node.moduleReference.expression);
        }
      },
      // TypeScript: `typeof import('…')`
      /** @param {{ argument?: LiteralLike & { literal?: LiteralLike } }} node */
      TSImportType(node) {
        check(
          node.argument?.type === 'TSLiteralType'
            ? node.argument.literal
            : node.argument,
        );
      },
      ImportDeclaration(node) {
        check(node.source);
      },
      ExportNamedDeclaration(node) {
        check(node.source);
      },
      ExportAllDeclaration(node) {
        check(node.source);
      },
      ImportExpression(node) {
        check(node.source);
      },
    };
  },
};
