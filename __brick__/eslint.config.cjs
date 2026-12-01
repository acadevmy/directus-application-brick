// @ts-check
const tseslint = require('typescript-eslint');
const devmy = require('@devmy/eslint-plugin');

module.exports = tseslint.config(
  { ignores: ['extensions/*/dist/**', 'database/**', 'uploads/**', 'migrations/**'] },
  {
    files: ['**/*.ts'],
    plugins: { devmy },
    extends: [devmy.configs['recommended']],
  },
);
