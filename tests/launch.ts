import { _electron, type ElectronApplication } from 'playwright-core';
import { createRequire } from 'node:module';
import net from 'node:net';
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

interface LaunchOptions {
    appFolder?: string;
    // What the app takes for the language of the system, whatever that of this computer is.
    systemLocale?: string;
    // Code to run in the main process before the app starts, where `electron` is a variable:
    // afterwards it is too late to answer a dialog that comes before the first window.
    prepare?: string;
}

// Runs the build in dist-electron/, or the packaged app in SMOKE_APP. `dataDir` keeps it
// away from the data of the installed app.
export async function launchApp(
    dataDir: string,
    { appFolder = root, systemLocale = 'en-US', prepare }: LaunchOptions = {},
): Promise<ElectronApplication> {
    const isPackaged = !!process.env.SMOKE_APP;
    const args = [...(isPackaged ? [] : [appFolder]), `--lang=${systemLocale}`, ...systemArgs()];
    const env = { ...process.env, DEAL_ME_IN_DATA_DIR: dataDir } as Record<string, string>;
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.LANGUAGE; // counts more than --lang on Linux
    const debugPort = prepare ? await findFreePort() : 0;
    if (prepare) args.unshift(`--inspect-brk=${debugPort}`);
    const [app] = await Promise.all([
        _electron.launch({
            executablePath: process.env.SMOKE_APP ?? (createRequire(import.meta.url)('electron') as string),
            args,
            env,
        }),
        prepare && runBeforeStart(debugPort, prepare),
    ]);
    return app;
}

const findFreePort = () =>
    new Promise<number>((resolve, reject) => {
        const server = net.createServer().on('error', reject);
        server.listen(0, '127.0.0.1', () => {
            const { port } = server.address() as net.AddressInfo;
            server.close(() => resolve(port));
        });
    });

// The app waits at its first line for a debugger. Be that debugger, run the code and let it go on.
async function runBeforeStart(port: number, code: string) {
    let address: string | undefined;
    for (let tries = 0; !address; tries++) {
        try {
            const targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as {
                webSocketDebuggerUrl: string;
            }[];
            address = targets[0].webSocketDebuggerUrl;
        } catch (e) {
            if (tries === 200) throw e;
            await new Promise((resolve) => setTimeout(resolve, 100)); // it has not started yet
        }
    }
    const socket = new WebSocket(address);
    await new Promise((resolve, reject) => {
        socket.onopen = resolve;
        socket.onerror = () => reject(new Error('The app does not accept a debugger'));
    });
    let lastId = 0;
    const messages = new EventTarget();
    socket.onmessage = ({ data }) => {
        const message = JSON.parse(String(data)) as { id?: number; method?: string; result?: unknown };
        messages.dispatchEvent(new CustomEvent(String(message.id ?? message.method), { detail: message.result }));
    };
    const next = (name: string) =>
        new Promise<unknown>((resolve) =>
            messages.addEventListener(name, (e) => resolve((e as CustomEvent).detail), { once: true }),
        );
    const send = (method: string, params = {}) => {
        const answer = next(String(++lastId));
        socket.send(JSON.stringify({ id: lastId, method, params }));
        return answer;
    };
    const paused = next('Debugger.paused');
    await send('Debugger.enable');
    await send('Runtime.runIfWaitingForDebugger');
    await paused;
    const getElectron = "process.getBuiltinModule('module').createRequire(process.execPath)('electron')";
    const { exceptionDetails } = (await send('Runtime.evaluate', {
        expression: `{ const electron = ${getElectron}; ${code} }`,
    })) as { exceptionDetails?: unknown };
    if (exceptionDetails) throw new Error(`Could not prepare the app: ${JSON.stringify(exceptionDetails)}`);
    await send('Debugger.disable'); // which also lets it go on
    socket.close();
}

// Not app.close(): a window with unsaved changes would stay open and ask.
export async function quitApp(app: ElectronApplication) {
    if (app.process().exitCode !== null) return;
    const exited = new Promise((resolve) => app.process().once('exit', resolve));
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    await exited;
}
