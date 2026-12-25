module.exports = {
    root: true,
    env: { browser: true, es2020: true },
    extends: [
        'eslint:recommended',
        'plugin:@typescript-eslint/recommended',
        'plugin:react-hooks/recommended',
        'prettier',
    ],
    ignorePatterns: ['dist', 'dist-electron', 'release', '.eslintrc.cjs'],
    parser: '@typescript-eslint/parser',
    plugins: ['react-refresh'],
    rules: {
        'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
    overrides: [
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
                    {
                        patterns: [
                            { group: ['*', '!./*'], message: 'shared/ runs in both processes: no dependencies.' },
                        ],
                    },
                ],
            },
        },
    ],
};
