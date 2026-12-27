import { defineConfig, Plugin } from 'vite';
import path from 'node:path';
import electron from 'vite-plugin-electron/simple';
import react from '@vitejs/plugin-react';
import pkg from './package.json' with { type: 'json' };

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
    // Not used at all. The last two are not covered by default-src.
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
].join('; ');

const LICENSES = { fileName: 'licenses.md' };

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

export default defineConfig({
    define: {
        __APP_VERSION__: JSON.stringify(pkg.version),
    },
    // The licenses of the libraries that end up in the app.
    build: {
        license: LICENSES,
        // The app's own pages, and the one it serves to phones.
        rolldownOptions: { input: ['index.html', 'phone.html'] },
    },
    plugins: [
        react(),
        injectCsp(),
        electron({
            main: {
                entry: 'electron/main.ts',
                vite: {
                    build: {
                        license: LICENSES,
                        // Native module: it must stay in node_modules. If this is ignored, the
                        // build succeeds but the app does not start.
                        rolldownOptions: {
                            external: ['better-sqlite3'],
                        },
                    },
                },
            },
            preload: {
                input: path.join(import.meta.dirname, 'electron/preload.ts'),
            },
        }),
    ],
});
