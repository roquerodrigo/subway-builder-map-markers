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
  ],
});
