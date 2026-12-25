import { defineConfig, Plugin } from 'vite';
import path from 'node:path';
import electron from 'vite-plugin-electron/simple';
import react from '@vitejs/plugin-react';
import pkg from './package.json';

// Injected into the packaged index.html only — Vite's dev server needs inline
// scripts (react-refresh preamble) and websockets for HMR, which a strict CSP
// would block. `media:` is the app's own protocol for player photos and
// projector images.
const CSP = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' media: data: blob:",
    "media-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
].join('; ');

function injectCsp(): Plugin {
    return {
        name: 'inject-csp',
        apply: 'build',
        transformIndexHtml() {
            return [
                {
                    tag: 'meta',
                    attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
                    injectTo: 'head-prepend' as const,
                },
            ];
        },
    };
}

// https://vitejs.dev/config/
export default defineConfig({
    define: {
        __APP_VERSION__: JSON.stringify(pkg.version),
    },
    plugins: [
        react(),
        injectCsp(),
        electron({
            main: {
                // Shortcut of `build.lib.entry`.
                entry: 'electron/main.ts',
                vite: {
                    build: {
                        rollupOptions: {
                            external: ['better-sqlite3'],
                        },
                    },
                },
            },
            preload: {
                // Shortcut of `build.rollupOptions.input`.
                // Preload scripts may contain Web assets, so use the `build.rollupOptions.input` instead `build.lib.entry`.
                input: path.join(__dirname, 'electron/preload.ts'),
            },
        }),
    ],
});
