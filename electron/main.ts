import { app, BrowserWindow, dialog, ipcMain, Menu, powerMonitor, protocol, net, screen } from 'electron';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import {
    initDB,
    closeDB,
    getPlayers,
    addPlayer,
    saveStructure,
    getStructures,
    updatePlayer,
    deletePlayer,
    getRunningTournamentsWithPlayer,
    getStructure,
    updateStructure,
    deleteStructure,
    getArchivedTournaments,
    deleteTournament,
    getRunningTournaments,
    getSettings,
    setSetting,
    getTournamentResults,
    getPlayerProfile,
} from './db';
import { tournamentManager, MAX_PLAYERS_PER_TABLE } from './tournament';
import type { Player } from '../shared/types';
import { exportAllData, importAllData, MediaExtractionError } from './backup';
import { chooseProjectorDisplay } from './display';
import { MEDIA_FOLDERS, deleteMedia } from './media';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.mjs
// │
process.env.APP_ROOT = path.join(__dirname, '..');

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL'];
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron');
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist');

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST;

// Development gets its own data folder, so `npm run dev` can never open, migrate
// or overwrite the installed app's database. DEAL_ME_IN_DATA_DIR picks any other
// folder; the smoke test uses it to start from nothing. This must run before
// anything reads userData, including the lock below, which is held per data folder.
if (process.env.DEAL_ME_IN_DATA_DIR) {
    app.setPath('userData', path.resolve(process.env.DEAL_ME_IN_DATA_DIR));
} else if (!app.isPackaged) {
    app.setPath('userData', path.join(app.getPath('appData'), `${app.getName()}-dev`));
}

// Two copies of the app would each hold their own live tournament and overwrite
// each other's rows, so only the first may start.
const mayStart = app.requestSingleInstanceLock();
if (!mayStart) app.quit();

let win: BrowserWindow | null;
// Single-instance refs for the secondary windows. Without these, repeated
// clicks stack multiple fullscreen projectors (all receiving every broadcast).
let projectorWin: BrowserWindow | null = null;
let structureEditorWin: BrowserWindow | null = null;
let editorHasUnsavedChanges = false;

// Settings key: id of the display the projector was last shown on.
const PROJECTOR_DISPLAY_KEY = 'projectorDisplayId';

// A custom protocol to serve local files (player photos, projector images) to
// the renderer. Required because in dev the renderer is served over http://, and
// Chromium refuses to load file:// resources from a non-file origin. Must be
// registered before the app `ready` event.
protocol.registerSchemesAsPrivileged([
    { scheme: 'media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

// Copy a user-picked file into a subdirectory of userData with a unique name
// and return the new absolute path (player photos, projector images).
// The source path arrives over IPC (normally from a File the user picked, but
// IPC is untrusted): require a readable regular file within a sane size, so a
// compromised renderer can't turn this copy into a directory copy or persist
// an unbounded file under userData.
const MAX_IMPORT_BYTES = 50 * 1024 * 1024;
function importFileToUserData(sourcePath: string, subdir: string): string {
    let stat: fs.Stats;
    try {
        stat = fs.statSync(sourcePath);
    } catch {
        throw new Error('The selected file could not be read.');
    }
    if (!stat.isFile()) throw new Error('The selected path is not a file.');
    if (stat.size > MAX_IMPORT_BYTES) throw new Error('The selected file is too large.');
    const dir = path.join(app.getPath('userData'), subdir);
    fs.mkdirSync(dir, { recursive: true });
    const ext = path.extname(sourcePath);
    // The random suffix can be shorter than expected (or empty), so loop until
    // the name is genuinely unused rather than overwrite an existing file.
    let newPath: string;
    do {
        const filename = `${Date.now()}-${Math.random().toString(36).substring(7)}${ext}`;
        newPath = path.join(dir, filename);
    } while (fs.existsSync(newPath));
    fs.copyFileSync(sourcePath, newPath);
    return newPath;
}

// The projector background/logo absolute paths referenced by a theme JSON.
function projectorMediaPaths(raw: string | undefined): Set<string> {
    const paths = new Set<string>();
    if (!raw) return paths;
    try {
        const theme = JSON.parse(raw) as { backgroundImage?: unknown; logoPath?: unknown };
        for (const value of [theme.backgroundImage, theme.logoPath]) {
            if (typeof value === 'string' && value) paths.add(value);
        }
    } catch {
        // unparseable theme — nothing to clean
    }
    return paths;
}

// Replacing/clearing a projector image leaves the previous copied file behind
// forever otherwise (importProjectorImage always writes a new unique name).
function cleanupReplacedProjectorMedia(previousTheme: string | undefined, nextTheme: string) {
    const stillUsed = projectorMediaPaths(nextTheme);
    for (const oldPath of projectorMediaPaths(previousTheme)) {
        if (!stillUsed.has(oldPath)) deleteMedia(oldPath);
    }
}

// Renderer hardening: a compromised renderer must not be able to open new
// windows or navigate the app window away from the local bundle.
function hardenWindow(w: BrowserWindow) {
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('will-navigate', (e) => {
        // Reloading the page counts as navigating to the same address.
        if (e.url !== w.webContents.getURL()) e.preventDefault();
    });
    reloadAfterCrash(w);
}

// The tournament lives in this process, so a window whose page crashed only needs
// to load again. Give up if it keeps crashing.
function reloadAfterCrash(w: BrowserWindow) {
    let crashes: number[] = [];
    w.webContents.on('render-process-gone', (_event, details) => {
        if (details.reason === 'clean-exit') return;
        console.error('A window crashed:', details.reason, details.exitCode);
        crashes = [...crashes.filter((time) => Date.now() - time < 60_000), Date.now()];
        if (crashes.length <= 3 && !w.isDestroyed()) w.webContents.reload();
    });
}

function broadcastToAllWindows(channel: string, payload?: unknown) {
    for (const w of BrowserWindow.getAllWindows()) {
        if (!w.isDestroyed()) w.webContents.send(channel, payload);
    }
}

// After a backup import the old renderers stay alive until their reload lands
// (1.5 s, so the success notice is visible). During that window a stray
// Bust/Stop/Finalize click would mutate the freshly imported tournament and
// be persisted by the next broadcast — freeze input until the reload swaps
// in a fresh renderer.
function freezeAndReloadAllWindows() {
    // An open editor shows a structure of the replaced data, and would ask about its
    // unsaved changes instead of reloading.
    if (structureEditorWin && !structureEditorWin.isDestroyed()) structureEditorWin.destroy();
    for (const w of BrowserWindow.getAllWindows()) {
        if (!w.isDestroyed()) w.setEnabled(false);
    }
    setTimeout(() => {
        for (const w of BrowserWindow.getAllWindows()) {
            if (!w.isDestroyed()) {
                w.setEnabled(true);
                w.webContents.reload();
            }
        }
    }, 1500);
}

// Bring the main control window back to the foreground, recreating it if it
// was closed. The macOS `activate` event does this on macOS, but there is no
// equivalent on Windows/Linux — an application menu entry is the only way back
// if the operator closes the control panel while a projector/editor window is
// still open (otherwise the app can't be quit and the clock runs invisibly).
function showControlPanel() {
    if (!win || win.isDestroyed()) {
        createWindow();
        return;
    }
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
}

function installAppMenu() {
    if (process.platform === 'darwin') return; // keep the default macOS menu
    Menu.setApplicationMenu(
        Menu.buildFromTemplate([
            {
                label: 'File',
                submenu: [
                    { label: 'Show Control Panel', accelerator: 'CmdOrCtrl+Shift+M', click: showControlPanel },
                    { type: 'separator' },
                    { role: 'quit' },
                ],
            },
            {
                label: 'Edit',
                submenu: [
                    { role: 'undo' },
                    { role: 'redo' },
                    { type: 'separator' },
                    { role: 'cut' },
                    { role: 'copy' },
                    { role: 'paste' },
                    { role: 'selectAll' },
                ],
            },
            {
                label: 'Window',
                submenu: [{ role: 'togglefullscreen' }, { role: 'minimize' }, { role: 'close' }],
            },
        ]),
    );
}

function createWindow() {
    const created = new BrowserWindow({
        icon: path.join(process.env.VITE_PUBLIC, 'logo.png'),
        webPreferences: {
            preload: path.join(__dirname, 'preload.mjs'),
        },
        autoHideMenuBar: true,
    });
    win = created;
    hardenWindow(created);

    // Track destruction so the macOS `activate` handler knows whether the main
    // control window still exists when a projector/editor window is open.
    created.on('closed', () => {
        if (win === created) win = null;
    });

    if (VITE_DEV_SERVER_URL) {
        created.loadURL(VITE_DEV_SERVER_URL);
    } else {
        created.loadFile(path.join(RENDERER_DIST, 'index.html'));
    }

    // Register the window so it receives `timer-update` / `seat-moves-notification`
    // broadcasts. This must happen for every window we create — including ones
    // re-created via the macOS `activate` event below — or it would render the
    // initial state but never update on subsequent ticks.
    tournamentManager.addWindow(created);
    // The main control window is the one that plays tournament sound cues.
    tournamentManager.setPrimaryWindow(created);
}

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
        win = null;
    }
});

// The editor refuses to close while it has unsaved changes. Quitting would then close
// every other window and leave the clock running with no controls, so stop before that
// and let the editor ask.
app.on('before-quit', (event) => {
    if (!editorHasUnsavedChanges || !structureEditorWin || structureEditorWin.isDestroyed()) return;
    event.preventDefault();
    structureEditorWin.show();
    structureEditorWin.focus();
    structureEditorWin.close();
});

app.on('will-quit', () => {
    // Checkpoint/truncate the WAL file on a clean exit.
    closeDB();
});

// Someone launched the app again: show them the copy that is already running.
app.on('second-instance', () => showControlPanel());

app.on('activate', () => {
    // On macOS re-create the main control window when the dock icon is clicked
    // and it isn't open — even if a projector/editor window is still around,
    // otherwise the operator is stranded with no way back to the controls (the
    // clock would keep running invisibly behind the projector).
    if (!win || win.isDestroyed()) {
        createWindow();
    } else {
        win.focus();
    }
});

app.whenReady()
    .then(() => {
        // app.quit() above is asynchronous: never touch the database from a second copy.
        if (!mayStart) return;

        initDB();

        installAppMenu();

        // Serve local files via `media://local/<encodeURIComponent(absolutePath)>`.
        // Only files inside the app-managed media directories are served — the
        // renderer must not get an arbitrary-file-read primitive.
        // Resolved like the requested file below, or a data folder behind a symlink would
        // be refused.
        const userData = fs.realpathSync(app.getPath('userData'));
        const allowedMediaRoots = MEDIA_FOLDERS.map((folder) => path.join(userData, folder));
        protocol.handle('media', (request) => {
            let filePath: string;
            try {
                // new URL() itself can throw on a malformed request URL, so keep it
                // inside the guard alongside the decode/realpath below.
                const encoded = new URL(request.url).pathname.replace(/^\//, '');
                filePath = path.resolve(decodeURIComponent(encoded));
                // Resolve symlinks before the allow-list check: a symlink under an
                // allowed media dir could otherwise point at any file on disk.
                filePath = fs.realpathSync(filePath);
            } catch {
                // Malformed percent-encoding or a missing file must not throw out of the
                // handler (and a realpath failure means there is nothing to serve).
                return new Response('Forbidden', { status: 403 });
            }
            const permitted = allowedMediaRoots.some((root) => filePath.startsWith(root + path.sep));
            if (!permitted) return new Response('Forbidden', { status: 403 });
            return net.fetch(pathToFileURL(filePath).toString());
        });

        ipcMain.handle('db:get-players', () => {
            return getPlayers();
        });

        ipcMain.handle('db:add-player', (_event, player) => {
            let importedPhotoPath: string | null = null;
            if (player.photoPath) {
                player.photo_path = importFileToUserData(player.photoPath, 'photos');
                importedPhotoPath = player.photo_path;
            }
            try {
                return addPlayer(player);
            } catch (e) {
                // The insert never landed — don't orphan the just-imported file
                // (db:update-player below does the same cleanup).
                deleteMedia(importedPhotoPath);
                throw e;
            }
        });

        ipcMain.handle('db:update-player', (_event, player) => {
            let importedPhotoPath: string | null = null;
            if (player.photoPath) {
                player.photo_path = importFileToUserData(player.photoPath, 'photos');
                importedPhotoPath = player.photo_path;
            }
            let result;
            try {
                result = updatePlayer(player);
            } catch (e) {
                // The write never landed — don't orphan the just-imported file.
                deleteMedia(importedPhotoPath);
                throw e;
            }
            // If the write didn't land (e.g. the player was soft-deleted elsewhere),
            // the just-imported file would otherwise be orphaned.
            if (importedPhotoPath && result.changes === 0) {
                deleteMedia(importedPhotoPath);
                return result;
            }
            // The live tournament holds its own copies of player data; without this
            // the broadcasts would keep re-saving the old name/photo path (a replaced
            // photo file is unlinked by updatePlayer, so the old path now dangles).
            if (result.changes > 0) {
                tournamentManager.updatePlayerInfo(player.id, {
                    name: player.name,
                    nickname: player.nickname ?? null,
                    photo_path: player.photo_path ?? null,
                });
            }
            return result;
        });

        ipcMain.handle('db:delete-player', (_event, id) => {
            const runningTournaments = getRunningTournamentsWithPlayer(id);
            if (runningTournaments.length > 0) return { deleted: false, runningTournaments };
            deletePlayer(id);
            return { deleted: true, runningTournaments };
        });

        // Structure mutations notify every window so open lists refresh without
        // polling (the editor lives in a separate BrowserWindow).
        ipcMain.handle('db:save-structure', (_event, structure) => {
            const result = saveStructure(structure);
            broadcastToAllWindows('structures-updated');
            return result;
        });

        ipcMain.handle('db:get-structures', () => {
            return getStructures();
        });

        ipcMain.handle('db:get-structure', (_event, id) => {
            return getStructure(id);
        });

        ipcMain.handle('db:update-structure', (_event, structure) => {
            const result = updateStructure(structure);
            broadcastToAllWindows('structures-updated');
            return result;
        });

        ipcMain.handle('db:delete-structure', (_event, id) => {
            const result = deleteStructure(id);
            broadcastToAllWindows('structures-updated');
            return result;
        });

        ipcMain.handle('db:get-archived-tournaments', () => {
            return getArchivedTournaments();
        });

        ipcMain.handle('db:delete-tournament', (_event, id) => {
            return deleteTournament(id);
        });

        ipcMain.handle('db:get-settings', () => {
            return getSettings();
        });

        ipcMain.handle('db:set-setting', (_event, { key, value }: { key: string; value: string }) => {
            const previousTheme = key === 'projectorTheme' ? getSettings().projectorTheme : undefined;
            setSetting(key, value);
            // Replacing/clearing a projector image must not orphan the old copied file.
            if (key === 'projectorTheme') cleanupReplacedProjectorMedia(previousTheme, value);
            const updated = getSettings();
            broadcastToAllWindows('settings-update', updated);
            return updated;
        });

        ipcMain.handle('projector:import-image', (_event, { sourcePath }: { sourcePath: string }) => {
            return importFileToUserData(sourcePath, 'projector');
        });

        // Full-data backup export/import (electron/backup.ts). Errors cross IPC as
        // structured { ok, error } values — thrown errors get wrapped/mangled by
        // Electron's IPC serialization.
        ipcMain.handle('data:export', async (event) => {
            const senderWin = BrowserWindow.fromWebContents(event.sender);
            if (!senderWin) return { ok: false, error: 'No window' };
            try {
                const date = new Date().toLocaleDateString('sv-SE'); // local date as yyyy-mm-dd
                const result = await dialog.showSaveDialog(senderWin, {
                    defaultPath: `deal-me-in-backup-${date}.dmibak`,
                    filters: [{ name: 'Deal Me In backup', extensions: ['dmibak'] }],
                });
                if (result.canceled || !result.filePath) return { ok: true, canceled: true };
                // Flush the live tournament (if any) so the archive captures it as of now.
                tournamentManager.persist();
                exportAllData(result.filePath);
                return { ok: true, path: result.filePath };
            } catch (e) {
                return { ok: false, error: e instanceof Error ? e.message : String(e) };
            }
        });

        ipcMain.handle('data:import', async (event) => {
            const senderWin = BrowserWindow.fromWebContents(event.sender);
            if (!senderWin) return { ok: false, error: 'No window' };
            let wasRunning = false;
            try {
                const result = await dialog.showOpenDialog(senderWin, {
                    filters: [{ name: 'Deal Me In backup', extensions: ['dmibak', 'zip'] }],
                    properties: ['openFile'],
                });
                if (result.canceled || result.filePaths.length === 0) return { ok: true, canceled: true };
                wasRunning = !tournamentManager.getState().isPaused;
                // Stop the live tournament's timer first: a tick between the DB swap and
                // the reload would save() stale state on top of the imported rows.
                tournamentManager.pauseTimer();
                const { safetyBackupPath } = importAllData(result.filePaths[0]);
                // Past this point the DB swap has committed. Rehydration is best-effort:
                // with the engine's snapshot validation it should not throw, but if it
                // does we must still reload the windows (not resume the stale singleton)
                // rather than falling into the pre-commit recovery below.
                try {
                    tournamentManager.reloadFromDb();
                } catch (e) {
                    console.error('Failed to rehydrate the imported tournament state', e);
                }
                freezeAndReloadAllWindows();
                return { ok: true, backupPath: safetyBackupPath };
            } catch (e) {
                if (e instanceof MediaExtractionError) {
                    // The DB swap committed but some media files could not be extracted.
                    // The in-memory singleton is stale now: resuming it would let the next
                    // tick's save() overwrite the freshly imported rows. Rehydrate from the
                    // imported DB instead, keep the clock paused, and reload the windows.
                    try {
                        tournamentManager.reloadFromDb();
                    } catch (reloadError) {
                        console.error('Failed to rehydrate after a media-extraction error', reloadError);
                    }
                    freezeAndReloadAllWindows();
                    return { ok: false, error: e.message };
                }
                // Everything thrown before this point (validation, safety-backup write,
                // or the replaceAllData transaction rolling back) left the DB untouched,
                // so restoring the clock we paused for the attempt is safe.
                if (wasRunning) tournamentManager.startTimer();
                return { ok: false, error: e instanceof Error ? e.message : String(e) };
            }
        });

        ipcMain.handle('tournament:bust-player', (_event, playerId) => {
            tournamentManager.bustPlayer(playerId);
        });

        ipcMain.handle('tournament:unbust-player', (_event, playerId) => {
            tournamentManager.unbustPlayer(playerId);
        });

        ipcMain.handle('tournament:seat-player', (_event, { playerId, tableNumber, seatNumber }) => {
            tournamentManager.seatPlayer(playerId, tableNumber, seatNumber);
        });

        ipcMain.handle('window:open-projector', () => {
            // Reuse an existing projector rather than stacking fullscreen windows that
            // all receive every broadcast.
            if (projectorWin && !projectorWin.isDestroyed()) {
                if (projectorWin.isMinimized()) projectorWin.restore();
                projectorWin.focus();
                return;
            }
            const settings = getSettings();
            const controlPanelDisplay =
                win && !win.isDestroyed() ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay();
            const display =
                chooseProjectorDisplay(
                    screen.getAllDisplays(),
                    controlPanelDisplay.id,
                    settings[PROJECTOR_DISPLAY_KEY] ? Number(settings[PROJECTOR_DISPLAY_KEY]) : null,
                ) ?? controlPanelDisplay;
            const width = Math.min(1280, display.workArea.width);
            const height = Math.min(720, display.workArea.height);
            const created = new BrowserWindow({
                // The size it has outside full screen, so it can be dragged to another display.
                width,
                height,
                x: display.workArea.x + Math.round((display.workArea.width - width) / 2),
                y: display.workArea.y + Math.round((display.workArea.height - height) / 2),
                icon: path.join(process.env.VITE_PUBLIC, 'logo.png'),
                webPreferences: {
                    preload: path.join(__dirname, 'preload.mjs'),
                },
                fullscreen: true,
                autoHideMenuBar: true,
            });
            projectorWin = created;
            broadcastToAllWindows('projector-open', true);
            // Open on the same display next time. With a single display there was no choice,
            // and remembering it would hide the control panel once a projector is connected.
            created.on('enter-full-screen', () => {
                if (screen.getAllDisplays().length < 2) return;
                try {
                    setSetting(PROJECTOR_DISPLAY_KEY, String(screen.getDisplayMatching(created.getBounds()).id));
                } catch (e) {
                    console.error('Failed to remember the projector display', e);
                }
            });
            created.webContents.on('before-input-event', (_event, input) => {
                if (input.type === 'keyDown' && input.key === 'Escape' && created.isFullScreen())
                    created.setFullScreen(false);
            });
            created.on('closed', () => {
                if (projectorWin === created) projectorWin = null;
                broadcastToAllWindows('projector-open', false);
            });
            hardenWindow(created);

            if (VITE_DEV_SERVER_URL) {
                created.loadURL(`${VITE_DEV_SERVER_URL}#/projector`);
            } else {
                // loadFile handles path→URL conversion (Windows backslashes, drive
                // letters, special characters); hand-built file:// strings do not.
                created.loadFile(path.join(RENDERER_DIST, 'index.html'), { hash: '/projector' });
            }

            tournamentManager.addWindow(created);
        });

        ipcMain.handle('window:close-projector', () => {
            if (projectorWin && !projectorWin.isDestroyed()) projectorWin.close();
        });

        ipcMain.handle('window:is-projector-open', () => !!projectorWin && !projectorWin.isDestroyed());

        ipcMain.on('start-timer', () => {
            tournamentManager.startTimer();
        });

        ipcMain.on('pause-timer', () => {
            tournamentManager.pauseTimer();
        });

        ipcMain.on('tournament:set-time-left', (_e, seconds: number) => tournamentManager.setTimeLeftInLevel(seconds));
        ipcMain.on('tournament:next-level', () => tournamentManager.goToNextLevel());
        ipcMain.on('tournament:previous-level', () => tournamentManager.goToPreviousLevel());

        ipcMain.handle(
            'tournament:create',
            (
                _event,
                {
                    structureId,
                    playerIds,
                    tableCount,
                    maxPlayersPerTable,
                    name,
                    autoBalance,
                    autoMerge,
                    shuffleFinalTable,
                    prizes,
                    entryFee,
                },
            ) => {
                // IPC input is not trusted: a non-positive table size makes the seating
                // math degenerate (Math.ceil(n/0) = Infinity loops forever in doSeatPlayers),
                // and an absurdly large one would allocate that many Seat objects.
                if (
                    !Number.isInteger(maxPlayersPerTable) ||
                    maxPlayersPerTable < 1 ||
                    maxPlayersPerTable > MAX_PLAYERS_PER_TABLE
                ) {
                    throw new Error('Invalid table size');
                }
                if (!Number.isInteger(tableCount) || tableCount < 1) throw new Error('Invalid number of tables');
                if (!Array.isArray(playerIds)) throw new Error('Invalid player list');
                // Money must never go negative — a negative entry fee or prize would
                // corrupt every recorded result (earnings are derived as prize - entry_fee).
                const safeEntryFee = Number.isFinite(entryFee) && entryFee >= 0 ? entryFee : 0;
                const safePrizes = Array.isArray(prizes)
                    ? prizes
                          .filter((p): p is { place: unknown; amount: unknown } => !!p && typeof p === 'object')
                          .map((p) => ({ place: Math.trunc(Number(p.place)), amount: Number(p.amount) }))
                          .filter(
                              (p) =>
                                  Number.isInteger(p.place) &&
                                  p.place > 0 &&
                                  Number.isFinite(p.amount) &&
                                  p.amount >= 0,
                          )
                    : [];
                const structure = getStructure(structureId) as
                    { name: string; data: string; starting_chips: number } | undefined;
                if (!structure) throw new Error('Structure not found');

                // Parse levels from structure data
                let rawLevels: { smallBlind: number; bigBlind: number; ante?: number; duration: number }[];
                try {
                    rawLevels = JSON.parse(structure.data);
                } catch {
                    throw new Error(
                        'The selected structure\u2019s level data is corrupt — re-save the structure and try again',
                    );
                }
                if (!Array.isArray(rawLevels) || rawLevels.length === 0) {
                    throw new Error('The selected structure has no levels');
                }
                const parsedData = rawLevels.map((level) => ({
                    ...level,
                    duration: level.duration * 60,
                }));

                // Get all players and filter
                const allPlayers = getPlayers() as Player[];
                const selectedPlayers = allPlayers.filter((p) => p.id != null && playerIds.includes(p.id));

                const senderWin = BrowserWindow.fromWebContents(_event.sender);
                // Throw rather than silently return undefined — the renderer must not
                // believe the create succeeded.
                if (!senderWin) throw new Error('Could not resolve the window that requested the tournament');

                // Snapshot the entry fee and the currency in effect now, plus the structure
                // name (so history survives structure rename/deletion).
                const settings = getSettings();
                const meta = {
                    entryFee: safeEntryFee,
                    currency: settings.currency || 'EUR',
                    structureId,
                    structureName: structure.name,
                };

                // Initialize tournament (players start as unassigned)
                tournamentManager.initialize(
                    senderWin,
                    parsedData,
                    selectedPlayers,
                    maxPlayersPerTable,
                    name,
                    autoBalance,
                    autoMerge,
                    !!shuffleFinalTable,
                    structure.starting_chips ?? 0,
                    safePrizes,
                    meta,
                    tableCount,
                );

                return { success: true };
            },
        );

        ipcMain.handle('tournament:randomize-seating', (_event, playersPerTable) => {
            tournamentManager.randomizeSeating(playersPerTable);
        });

        ipcMain.handle('tournament:get-state', () => {
            return tournamentManager.getState();
        });

        ipcMain.handle('tournament:get-running-tournaments', () => {
            return getRunningTournaments();
        });

        ipcMain.handle('tournament:switch', (_event, id: number) => {
            tournamentManager.switchTournament(id);
        });

        // invoke (not send) so the renderer can await the archive before re-querying
        // the running-tournament list.
        ipcMain.handle('tournament:stop', () => {
            tournamentManager.reset();
        });

        ipcMain.handle('tournament:get-standings', () => {
            return tournamentManager.getStandings();
        });

        ipcMain.handle('tournament:finalize', (_event, survivorIds: number[], eliminatedIds: number[]) => {
            return tournamentManager.finalize(survivorIds, eliminatedIds);
        });

        ipcMain.handle('db:get-tournament-results', (_event, id: number) => {
            return getTournamentResults(id);
        });

        ipcMain.handle('db:get-player-profile', (_event, id: number) => {
            return getPlayerProfile(id);
        });

        ipcMain.handle('window:open-structure-editor', (_event, id?) => {
            // `window=1` tells the renderer this route lives in its own BrowserWindow, so
            // its close buttons may call window.close() (vs navigate back when the same
            // route is rendered inside the main window).
            const hash = id ? `/structure-editor?id=${id}&window=1` : '/structure-editor?window=1';

            // Reuse the existing editor instead of opening duplicates. It decides itself what
            // to do with unsaved changes before showing the requested (or a new) structure.
            if (structureEditorWin && !structureEditorWin.isDestroyed()) {
                structureEditorWin.webContents.send('open-structure', id ?? null);
                if (structureEditorWin.isMinimized()) structureEditorWin.restore();
                structureEditorWin.focus();
                return;
            }

            const created = new BrowserWindow({
                width: 900,
                height: 700,
                title: 'Structure Editor',
                icon: path.join(process.env.VITE_PUBLIC, 'logo.png'),
                webPreferences: {
                    preload: path.join(__dirname, 'preload.mjs'),
                },
                autoHideMenuBar: true,
            });
            structureEditorWin = created;
            created.on('closed', () => {
                if (structureEditorWin === created) structureEditorWin = null;
                editorHasUnsavedChanges = false;
            });
            hardenWindow(created);

            if (VITE_DEV_SERVER_URL) {
                created.loadURL(`${VITE_DEV_SERVER_URL}#${hash}`);
            } else {
                created.loadFile(path.join(RENDERER_DIST, 'index.html'), { hash });
            }
        });

        ipcMain.on('editor:unsaved-changes', (_event, hasChanges: boolean) => {
            editorHasUnsavedChanges = hasChanges;
        });

        createWindow();

        powerMonitor.on('suspend', () => tournamentManager.pauseForSleep());

        // Try to restore active tournament
        tournamentManager.load();
    })
    .catch((e) => {
        // A failure before ready (corrupt/locked DB, protocol registration, …)
        // would otherwise be a silent unhandled rejection with no usable window.
        console.error('Startup failed:', e);
        dialog.showErrorBox('Deal Me In failed to start', e instanceof Error ? e.message : String(e));
        app.quit();
    });
