const KEBAB_SEGMENT = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Requires kebab-case file names. Every dot-separated part of the name must be
 * kebab-case, so `store-page.test.tsx` and `vite.config.ts` pass while
 * `StorePage.tsx` and `store_page.ts` fail.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const kebabCaseFilename = {
  meta: {
    type: 'suggestion',
    docs: { description: 'File names must be kebab-case.' },
    messages: { notKebab: "File name '{{name}}' must be kebab-case." },
    schema: [],
  },
  create(context) {
    const name = context.filename.replaceAll('\\', '/').split('/').pop() ?? '';
    // Leading-dot files (e.g. `.prettierrc`) and virtual inputs are skipped.
    if (name === '' || name.startsWith('.') || name.startsWith('<')) return {};

    const valid = name.split('.').every((part) => KEBAB_SEGMENT.test(part));
    if (valid) return {};

    return {
      Program(node) {
        context.report({ node, messageId: 'notKebab', data: { name } });
      },
    };
  },
};
