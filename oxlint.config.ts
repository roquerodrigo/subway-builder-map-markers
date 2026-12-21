import { base, react, vitest } from '@roquerodrigo/lint-config/oxlint';
import { defineConfig } from 'oxlint';

export default defineConfig({
  extends: [base, react, vitest],
  ignorePatterns: ['dist/**'],
  overrides: [
    {
      // The host may supply no React, and throwing here would break the mod before main.tsx can stop it.
      files: ['src/infrastructure/ui/react.ts'],
      rules: {
        'typescript/no-unsafe-type-assertion': 'off',
        'typescript/non-nullable-type-assertion-style': 'off',
      },
    },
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
