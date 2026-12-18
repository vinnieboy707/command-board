// Strictest lint target for the `final` branch (draft for Chenzo to edit). No plugins and no imports, so it runs
// with a bare ESLint: `npx -y eslint@10.1.0 --max-warnings 0 .`. Undefined names are left to the type check
// (jsconfig.json). The inline scripts inside the HTML pages are not linted by ESLint without a plugin; check.js
// compiles them and html-validate checks the markup.
export default [
  { ignores: ['node_modules/**', '.agents/**', 'handoff/**'] },
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'commonjs' },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: false }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-fallthrough': 'error',
      'no-unreachable': 'error',
      'no-constant-condition': 'error',
      'no-dupe-keys': 'error',
      'no-duplicate-case': 'error',
      'no-self-compare': 'error',
      'no-unsafe-finally': 'error',
      'no-async-promise-executor': 'error',
      'no-promise-executor-return': 'error',
      'no-shadow-restricted-names': 'error',
      'no-throw-literal': 'error',
      'consistent-return': 'error',
    },
  },
];
