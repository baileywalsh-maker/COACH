// Used by the GitHub tests: finds names the code uses that nothing defines (that is how four messages went missing until v247).
import globals from 'globals';
export default [{files: ['**/*.js'], languageOptions: {ecmaVersion: 'latest', sourceType: 'commonjs', globals: {...globals.browser, CS: 'readonly', coachDiag: 'readonly', coachData: 'readonly', ZXing: 'readonly', BarcodeDetector: 'readonly'}},
  rules: {'no-undef': 2, 'no-unreachable': 2, 'no-dupe-keys': 2, 'no-const-assign': 2, 'no-duplicate-case': 2, 'no-self-assign': 2, 'use-isnan': 2}}];
