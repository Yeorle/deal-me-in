import type { Api } from '../shared/ipc';

declare global {
    // package.json version, injected by Vite's `define` (see vite.config.ts).
    const __APP_VERSION__: string;

    interface Window {
        // Built in electron/preload.ts from the contract in shared/ipc.ts.
        api: Api & { getPathForFile: (file: File) => string };
    }
}
