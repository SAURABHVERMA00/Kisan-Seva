import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  // Files ESLint should never look at.
  { ignores: ['dist', 'node_modules', 'src/generated'] },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    rules: {
      // A leading underscore marks a variable or parameter as intentionally unused.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },

  // Must stay last: turns off ESLint rules that would fight with Prettier.
  prettier,
);
