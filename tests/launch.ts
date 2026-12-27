import { _electron, type ElectronApplication } from 'playwright-core';
import { createRequire } from 'node:module';
import path from 'node:path';

// Starts and stops the real app, for the smoke test and for the pictures of the screens.

export const root = path.resolve(import.meta.dirname, '..');

// What every start of the app needs on this system.
export function systemArgs(): string[] {
    if (process.platform !== 'linux') return [];
    const args = ['--no-sandbox']; // needs a setuid helper that CI does not have
    if (!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
        args.push('--ozone-platform=headless', '--screen-info={1440x900}'); // or it has one pixel
    }
    return args;
}

// Runs the build in dist-electron/, or the packaged app in SMOKE_APP. `dataDir` keeps it
// away from the data of the installed app. `systemLocale` is what the app takes for the language
// of the system, whatever that of this computer is.
export function launchApp(dataDir: string, appFolder = root, systemLocale = 'en-US'): Promise<ElectronApplication> {
    const isPackaged = !!process.env.SMOKE_APP;
    const args = [...(isPackaged ? [] : [appFolder]), `--lang=${systemLocale}`, ...systemArgs()];
    const env = { ...process.env, DEAL_ME_IN_DATA_DIR: dataDir } as Record<string, string>;
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.LANGUAGE; // counts more than --lang on Linux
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
