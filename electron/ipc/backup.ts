import { dialog, type BrowserWindow } from 'electron';
import type { Handlers } from '.';
import { exportAllData, importAllData, MediaExtractionError } from '../backup';
import { phoneRemote } from '../phone';
import { text } from '../texts';
import { tournamentManager } from '../tournament';
import { applyLanguage, getControlPanel, reloadAllWindowsSoon } from '../windows';

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

// The data in memory is outdated once an import has replaced the database.
async function showImportedData(parent: BrowserWindow, warning?: string) {
    try {
        tournamentManager.reloadFromDb();
    } catch (e) {
        // Reload the windows anyway: going on with the old tournament would overwrite
        // imported rows.
        console.error('Failed to load the imported tournament', e);
    }
    // Like the windows below. A tap that is still on its way was meant for the old tournament, and
    // the ids can be the same.
    phoneRemote.restartConnections();
    applyLanguage();
    // Not on the page, which is about to be reloaded.
    if (warning) {
        await dialog.showMessageBox(parent, { type: 'warning', message: text('backup.imported'), detail: warning });
    }
    reloadAllWindowsSoon();
}

// Failures are returned, not thrown, so the page can show the exact message.
export const backupHandlers = {
    async exportData() {
        const parent = getControlPanel();
        if (!parent) return { ok: false, error: 'No window' };
        try {
            const date = new Date().toLocaleDateString('sv-SE'); // local date as yyyy-mm-dd
            const { canceled, filePath } = await dialog.showSaveDialog(parent, {
                defaultPath: `deal-me-in-backup-${date}.dmibak`,
                filters: [{ name: text('backup.fileType'), extensions: ['dmibak'] }],
            });
            if (canceled || !filePath) return { ok: true, canceled: true };
            tournamentManager.persist(); // include the current tournament as of now
            exportAllData(filePath);
            return { ok: true, path: filePath };
        } catch (e) {
            return { ok: false, error: errorMessage(e) };
        }
    },

    async importData() {
        const parent = getControlPanel();
        if (!parent) return { ok: false, error: 'No window' };
        let wasRunning = false;
        try {
            const { canceled, filePaths } = await dialog.showOpenDialog(parent, {
                filters: [{ name: text('backup.fileType'), extensions: ['dmibak', 'zip'] }],
                properties: ['openFile'],
            });
            const [source] = filePaths;
            if (canceled || !source) return { ok: true, canceled: true };
            // Stop the clock first: a tick after the import would save the old tournament
            // over imported rows.
            wasRunning = !tournamentManager.getState().isPaused;
            tournamentManager.pauseTimer();
            const { safetyBackupPath } = importAllData(source);
            await showImportedData(parent);
            return { ok: true, backupPath: safetyBackupPath };
        } catch (e) {
            if (e instanceof MediaExtractionError) {
                await showImportedData(parent, e.message);
                return { ok: true, backupPath: e.safetyBackupPath };
            }
            // Anything else left the database as it was, so the evening can go on.
            if (wasRunning) tournamentManager.startTimer();
            return { ok: false, error: errorMessage(e) };
        }
    },
} satisfies Partial<Handlers>;
