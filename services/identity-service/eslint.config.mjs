import tseslint from '@typescript-eslint/eslint-plugin';

export default [
  { ignores: ['dist/**', 'coverage/**'] },
  ...tseslint.configs['flat/recommended'],
  { rules: { '@typescript-eslint/no-explicit-any': 'off' } },
];
