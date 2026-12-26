import { defineConfig } from 'vitest/config';

// Takes pictures of the built app. Not a test: Vitest only runs it. See
// tests/screens/app.screens.ts.
export default defineConfig({
    test: {
        include: ['tests/screens/**/*.screens.ts'],
        environment: 'node',
        testTimeout: 180_000,
    },
});
