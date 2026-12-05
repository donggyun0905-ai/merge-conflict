import js from '@eslint/js'
import prettier from 'eslint-config-prettier'
import vue from 'eslint-plugin-vue'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...vue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
  },
  {
    languageOptions: { globals: globals.browser },
    rules: {
      // Window, Wiki, Portal … are fine as component names here.
      'vue/multi-word-component-names': 'off',
    },
  },
  // The service worker is plain JavaScript run as a worker, not part of the app bundle.
  {
    files: ['public/sw.js'],
    languageOptions: { globals: globals.serviceworker },
  },
  // Formatting is Prettier's job.
  prettier,
)
