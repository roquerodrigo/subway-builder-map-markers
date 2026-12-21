import { base, react, vitest } from '@roquerodrigo/lint-config/oxlint';
import { defineConfig } from 'oxlint';

export default defineConfig({
  extends: [base, react, vitest],
  ignorePatterns: ['dist/**'],
  overrides: [
    {
      // Plain JavaScript outside the TypeScript project: parsed JSON, parameters and Node globals are all `any`.
      files: ['scripts/**/*.mjs'],
      rules: {
        'typescript/no-unsafe-argument': 'off',
        'typescript/no-unsafe-assignment': 'off',
        'typescript/no-unsafe-call': 'off',
        'typescript/no-unsafe-member-access': 'off',
        'typescript/no-unsafe-return': 'off',
        'typescript/prefer-nullish-coalescing': 'off',
        'typescript/restrict-template-expressions': 'off',
        'typescript/strict-boolean-expressions': 'off',
      },
    },
  ],
});
