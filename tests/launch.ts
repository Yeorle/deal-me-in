import { _electron, type ElectronApplication } from 'playwright-core';
import { createRequire } from 'node:module';
import path from 'node:path';

// Starts and stops the real app, for the smoke test and for the pictures of the screens.

export const root = path.resolve(import.meta.dirname, '..');

// Runs the build in dist-electron/, or the packaged app in SMOKE_APP. `dataDir` keeps it
// away from the data of the installed app.
export function launchApp(dataDir: string, appFolder = root): Promise<ElectronApplication> {
    const isPackaged = !!process.env.SMOKE_APP;
    const args = isPackaged ? [] : [appFolder];
    if (process.platform === 'linux') {
        args.push('--no-sandbox'); // needs a setuid helper that CI does not have
        if (!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) args.push('--ozone-platform=headless');
    }
    const env = { ...process.env, DEAL_ME_IN_DATA_DIR: dataDir } as Record<string, string>;
    delete env.ELECTRON_RUN_AS_NODE;
    return _electron.launch({
        executablePath: process.env.SMOKE_APP ?? (createRequire(import.meta.url)('electron') as string),
        args,
        env,
    });
}

// Not app.close(): a window with unsaved changes would stay open and ask.
export async function quitApp(app: ElectronApplication) {
    if (app.process().exitCode !== null) return;
    const exited = new Promise((resolve) => app.process().once('exit', resolve));
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    await exited;
}
