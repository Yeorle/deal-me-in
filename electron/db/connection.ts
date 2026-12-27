import Database from 'better-sqlite3';
import { app } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { migrate } from './migrations';
import { seedDemoData } from './seed';

let db: Database.Database | undefined;

export const getDatabasePath = () => path.join(app.getPath('userData'), 'poker_manager.db');
export const getBackupsDir = () => path.join(app.getPath('userData'), 'backups');

// Opens a database file, or creates it, and brings it up to date. Before that, an existing one
// is copied to `backupDir`; pass null when it needs no copy.
export function openDatabaseFile(file: string, backupDir: string | null): Database.Database {
    // Statement logging is dev-only: in production the ~1/sec state save would
    // log a multi-KB UPDATE line forever.
    const opened = new Database(file, { verbose: app.isPackaged ? undefined : console.log });
    try {
        opened.pragma('journal_mode = WAL');
        opened.pragma('foreign_keys = ON');
        // Wait for the disk on every commit. The WAL default can lose the last ones in a
        // power cut, such as results that were just confirmed. At one write per second this
        // costs nothing noticeable.
        opened.pragma('synchronous = FULL');
        migrate(opened, backupDir);
        return opened;
    } catch (e) {
        opened.close();
        throw e;
    }
}

export function initDB() {
    const dbPath = getDatabasePath();
    console.log('Initializing database at:', dbPath);
    // An EXISTING but empty database is the result of importing an empty backup and
    // must not be filled with demo rows on the next launch.
    const isNewDatabase = !fs.existsSync(dbPath);
    try {
        db = openDatabaseFile(dbPath, isNewDatabase ? null : getBackupsDir());
    } catch (e) {
        throw new Error(`${e instanceof Error ? e.message : String(e)}\n\nDatabase: ${dbPath}`, { cause: e });
    }
    if (isNewDatabase) seedDemoData(db);
    console.log('Database initialized.');
}

export function getDB() {
    if (!db) {
        throw new Error('Database not initialized!');
    }
    return db;
}

// Close the connection on quit so WAL is checkpointed/truncated instead of
// growing across force-kills. Safe to call more than once.
export function closeDB() {
    if (db) {
        db.close();
        db = undefined;
    }
}
