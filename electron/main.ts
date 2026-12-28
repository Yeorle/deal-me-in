import { app, dialog, powerMonitor } from 'electron';
import path from 'node:path';
import { closeDB } from './db';
import { registerHandlers } from './ipc';
import { registerMediaScheme, serveMedia } from './media';
import { phoneRemote } from './phone';
import { openOrRecoverDatabase } from './recovery';
import { chooseLanguage, setTextLanguage, text } from './texts';
import { tournamentManager } from './tournament';
import { applyLanguage, askEditorBeforeQuitting, refusePermissions, showControlPanel } from './windows';

// Development gets its own data folder, so `npm run dev` can never open, migrate
// or overwrite the installed app's database. DEAL_ME_IN_DATA_DIR picks any other
// folder; the smoke test uses it to start from nothing. This must run before
// anything reads userData, including the lock below, which is held per data folder.
if (process.env.DEAL_ME_IN_DATA_DIR) {
    app.setPath('userData', path.resolve(process.env.DEAL_ME_IN_DATA_DIR));
} else if (!app.isPackaged) {
    app.setPath('userData', path.join(app.getPath('appData'), `${app.getName()}-dev`));
}

registerMediaScheme();

// Two copies of the app would each hold their own live tournament and overwrite
// each other's rows, so only the first may start.
const mayStart = app.requestSingleInstanceLock();
if (!mayStart) app.quit();

// On macOS, apps stay open without windows until the user quits.
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', (event) => {
    if (askEditorBeforeQuitting()) event.preventDefault();
});

app.on('will-quit', () => {
    phoneRemote.stop();
    closeDB();
});

app.whenReady()
    .then(async () => {
        // app.quit() above is asynchronous: never touch the database from a second copy.
        if (!mayStart) return;

        // In case the database, with the settings, does not open.
        setTextLanguage(chooseLanguage(undefined, app.getLocale()));
        if (!(await openOrRecoverDatabase())) return app.quit();
        applyLanguage();
        serveMedia();
        registerHandlers();
        refusePermissions();
        showControlPanel();
        // These two not earlier: a window needs the database, and the operator may still be
        // deciding what to do about a damaged one.
        // Someone launched the app again: show them the copy that is already running.
        app.on('second-instance', showControlPanel);
        // macOS: the dock icon was clicked. The projector alone would leave the operator with
        // no way back to the controls.
        app.on('activate', showControlPanel);
        powerMonitor.on('suspend', () => tournamentManager.pauseForSleep());
        tournamentManager.load();
    })
    .catch((e) => {
        // For example a locked database, or one from a newer version. Without this the app
        // would just not appear.
        console.error('Startup failed:', e);
        dialog.showErrorBox(text('startup.failed'), e instanceof Error ? e.message : String(e));
        app.quit();
    });
