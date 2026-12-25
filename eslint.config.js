import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import { reactRefresh } from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const unsafeRulesOff = Object.fromEntries(
    ['argument', 'assignment', 'call', 'member-access', 'return'].map((what) => [
        `@typescript-eslint/no-unsafe-${what}`,
        'off',
    ]),
);

export default defineConfig(
    globalIgnores(['dist', 'dist-electron', 'release']),
    { linterOptions: { reportUnusedDisableDirectives: 'error' } },
    js.configs.recommended,

    // Rules that use the types find mistakes the others cannot see, such as a promise
    // nobody waits for.
    {
        files: ['**/*.ts', '**/*.tsx'],
        extends: [tseslint.configs.recommendedTypeChecked],
        languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    },
    {
        files: ['**/*.ts', '**/*.tsx'],
        rules: {
            // `onClick={async () => ...}` is fine: such handlers deal with their own errors.
            '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
        },
    },
    {
        // IPC arguments and the saved tournament state are still untyped. Turn these on
        // once they are.
        files: ['electron/main.ts', 'electron/tournament.ts'],
        rules: unsafeRulesOff,
    },
    {
        // Mocks and hand-damaged data are untyped on purpose.
        files: ['tests/**'],
        rules: { ...unsafeRulesOff, '@typescript-eslint/unbound-method': 'off' },
    },
    { files: ['*.js'], languageOptions: { globals: globals.node } },
    {
        files: ['src/**'],
        extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite()],
        languageOptions: { globals: globals.browser },
        // Pages load their data in an effect when they appear, which this rule rejects.
        rules: { 'react-hooks/set-state-in-effect': 'off' },
    },

    // The two processes only talk through the preload bridge, and share code only
    // through shared/.
    {
        files: ['src/**'],
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    paths: ['electron', 'better-sqlite3', 'adm-zip'],
                    patterns: [
                        { group: ['node:*'], message: 'The renderer has no Node access.' },
                        { group: ['**/electron/**'], message: 'Use window.api, or move the code to shared/.' },
                    ],
                },
            ],
        },
    },
    {
        files: ['electron/**'],
        rules: {
            'no-restricted-imports': [
                'error',
                { patterns: [{ group: ['**/src/**', 'react*'], message: 'Move the code to shared/.' }] },
            ],
        },
    },
    {
        files: ['shared/**'],
        rules: {
            'no-restricted-imports': [
                'error',
                { patterns: [{ group: ['*', '!./*'], message: 'shared/ runs in both processes: no dependencies.' }] },
            ],
        },
    },

    prettier,
);
