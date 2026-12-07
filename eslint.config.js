import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx,mjs}'],
    extends: [js.configs.recommended],
    languageOptions: { ecmaVersion: 'latest', globals: globals.browser },
    rules: {
      'no-unused-expressions': 'error',
      'no-unused-vars': ['error', { caughtErrors: 'none', argsIgnorePattern: '^_' }],
      // Storage/network fallbacks intentionally tolerate unavailable browser APIs.
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    files: ['api/**/*.js', 'scripts/**/*.mjs', 'tests/**/*.{js,mjs}', '*.config.js', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
  { files: ['public/sw.js'], languageOptions: { globals: globals.serviceworker } },
  {
    files: ['src/**/*.{js,jsx}'],
    plugins: { react, 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: {
      'react/jsx-uses-vars': 'error',
      // React 18 without React Compiler: validate hook order and effect dependencies.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'react-refresh/only-export-components': ['error', { allowConstantExport: true,
        allowExportNames: ['AppContext', 'useApp', 'CartContext', 'useCart', 'cartItemKey',
          'LanguageContext', 'useLanguage', 'isProductOceaniaExclusive'] }],
    },
  },
]);
