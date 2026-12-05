const GAMES_SEGMENT = '/src/games/';

/** Browser audio APIs a game might reach for instead of `ctx.sound`. */
const AUDIO_GLOBALS = new Set([
  'Audio',
  'AudioContext',
  'webkitAudioContext',
  'OfflineAudioContext',
  'HTMLAudioElement',
]);

/** Objects that browser globals hang off (`window.AudioContext`). */
const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);

/** An `<audio` tag in HTML written as a string. */
const AUDIO_TAG = /<audio[\s/>]/i;

/**
 * Games play sound only through the platform's `ctx.sound`, so the site-wide
 * mute, hidden-tab handling and clean-up on unmount work in every game. This
 * flags browser audio APIs (`new Audio()`, `AudioContext`, …), creating
 * `<audio>` elements, and `<audio>` tags in HTML strings, inside
 * `src/games/<id>/`. Local names that shadow a global (`const Audio = …`) and
 * TypeScript type positions are fine.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const gameNoDirectAudio = {
  meta: {
    type: 'problem',
    docs: {
      description:
        "Games play sound only through the platform's ctx.sound, never browser audio APIs.",
    },
    messages: {
      directAudio:
        "Games play sound only through the platform's ctx.sound, not '{{name}}'.",
      audioElement:
        "Games play sound only through the platform's ctx.sound, not <audio> elements.",
    },
    schema: [],
  },
  create(context) {
    const filename = context.filename.replaceAll('\\', '/');
    const at = filename.indexOf(GAMES_SEGMENT);
    if (at === -1) return {};
    const parts = filename.slice(at + GAMES_SEGMENT.length).split('/');
    // A file directly in src/games/ (not inside a game folder) is not a game file.
    if (parts.length < 2) return {};

    /** @param {import('estree').Node} node */
    const reportElement = (node) => {
      context.report({ node, messageId: 'audioElement' });
    };

    /** @param {unknown} value @param {import('estree').Node} node */
    const checkHtml = (value, node) => {
      if (typeof value === 'string' && AUDIO_TAG.test(value)) {
        reportElement(node);
      }
    };

    return {
      'Program:exit'(program) {
        const scope = context.sourceCode.getScope(program);
        // Globals show up two ways: references nothing resolves (`through`),
        // and, with typescript-eslint's DOM lib, implicit global variables
        // that have no declaration in the code.
        const references = [
          ...scope.through,
          ...scope.variables
            .filter((variable) => variable.defs.length === 0)
            .flatMap((variable) => variable.references),
        ];
        for (const reference of references) {
          const { identifier } = reference;
          if (!AUDIO_GLOBALS.has(identifier.name)) continue;
          // typescript-eslint marks type-only references (`let c: AudioContext`).
          if (
            /** @type {{ isValueReference?: boolean }} */ (reference)
              .isValueReference === false
          ) {
            continue;
          }
          context.report({
            node: identifier,
            messageId: 'directAudio',
            data: { name: identifier.name },
          });
        }
      },
      MemberExpression(node) {
        if (
          node.object.type === 'Identifier' &&
          GLOBAL_OBJECTS.has(node.object.name) &&
          !node.computed &&
          node.property.type === 'Identifier' &&
          AUDIO_GLOBALS.has(node.property.name)
        ) {
          context.report({
            node,
            messageId: 'directAudio',
            data: { name: `${node.object.name}.${node.property.name}` },
          });
        }
      },
      CallExpression(node) {
        const { callee } = node;
        if (
          callee.type === 'MemberExpression' &&
          !callee.computed &&
          callee.property.type === 'Identifier' &&
          (callee.property.name === 'createElement' ||
            callee.property.name === 'createElementNS') &&
          node.arguments.some(
            (arg) =>
              arg.type === 'Literal' &&
              typeof arg.value === 'string' &&
              arg.value.toLowerCase() === 'audio',
          )
        ) {
          reportElement(node);
        }
      },
      Literal(node) {
        checkHtml(node.value, node);
      },
      TemplateElement(node) {
        checkHtml(node.value.cooked ?? node.value.raw, node);
      },
      /** @param {import('eslint').Rule.Node} node */
      JSXOpeningElement(node) {
        // JSX nodes aren't part of the ESTree types.
        const { name } =
          /** @type {{ name?: { type: string, name?: string } }} */ (
            /** @type {unknown} */ (node)
          );
        if (name?.type === 'JSXIdentifier' && name.name === 'audio') {
          reportElement(node);
        }
      },
    };
  },
};
