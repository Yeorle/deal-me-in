import { defineConfig } from 'vitest/config';

// Launches the built app, so it is separate from the unit tests: run
// `npx vite build` first. See tests/smoke/app.smoke.ts.
export default defineConfig({
    test: {
        include: ['tests/smoke/**/*.smoke.ts'],
        environment: 'node',
        testTimeout: 90_000,
        hookTimeout: 30_000,
        // One second is the default, and too short for a window to open on a busy Windows machine.
        expect: { poll: { timeout: 10_000 } },
    },
});
