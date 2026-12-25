import { defineConfig, globalIgnores } from 'eslint/config';
import next from '@next/eslint-plugin-next';
import hooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';
import globals from 'globals';
export default defineConfig([
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts']),
  { files: ['**/*.{js,mjs,cjs,jsx,ts,tsx}'], languageOptions: { globals: {...globals.browser, ...globals.node}, parserOptions: {ecmaFeatures:{jsx:true}} } },
  next.configs.recommended, next.configs['core-web-vitals'], hooks.configs.flat.recommended,
  ...tseslint.configs.recommended,
  { files: ["**/*.cjs"], rules: { "@typescript-eslint/no-require-imports": "off" } },
  { files: ["**/*.{ts,tsx}"], rules: { "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }] } },
]);
