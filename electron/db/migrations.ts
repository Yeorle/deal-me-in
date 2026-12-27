import type { Database } from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';
import { UserError } from '../texts';
import { removeEmails } from './saved-state';

// Each entry takes the database from one version to the next; the version is the number
// of migrations that have run (SQLite's `user_version`). To change the schema, add a
// function at the end. Never edit or reorder the ones that have been released.
//
// See the change-db-schema skill for everything else a new column or table needs.
const MIGRATIONS: ((db: Database) => void)[] = [baseline, rebuys];
export const SCHEMA_VERSION = MIGRATIONS.length;

// Brings the database up to date in one transaction: it either succeeds completely or
// changes nothing. An existing database is copied to `backupDir` first; pass null for
// a new one.
export function migrate(db: Database, backupDir: string | null, migrations = MIGRATIONS) {
    const version = db.pragma('user_version', { simple: true }) as number;
    if (version > migrations.length) {
        throw new UserError('startup.newerData');
    }
    if (version === migrations.length) return;

    if (backupDir) copyDatabase(db, backupDir, version);
    db.transaction(() => {
        for (const run of migrations.slice(version)) run(db);
        db.pragma(`user_version = ${migrations.length}`);
    })();
}

function copyDatabase(db: Database, backupDir: string, version: number) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(backupDir, `before-update-from-v${version}-${stamp}.db`);
    try {
        fs.mkdirSync(backupDir, { recursive: true });
        db.prepare('VACUUM INTO ?').run(file);
    } catch (e) {
        try {
            fs.rmSync(file, { force: true }); // half a copy is of no use
        } catch {
            // The message below matters more than a leftover file.
        }
        throw new UserError('startup.noCopy', { folder: backupDir }, { cause: e });
    }
}

// Version 1. Databases from before versions were counted can be in any earlier shape,
// so every step here checks what is already there.
function baseline(db: Database) {
    db.exec(`
        CREATE TABLE IF NOT EXISTS Players (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            nickname TEXT,
            email TEXT,
            photo_path TEXT,
            is_deleted INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS Structures (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            starting_chips INTEGER DEFAULT 0,
            data JSON
        );
        CREATE TABLE IF NOT EXISTS Tournaments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            start_date TEXT,
            end_date TEXT,
            status TEXT DEFAULT 'running',
            state JSON,
            entry_fee REAL NOT NULL DEFAULT 0,
            currency TEXT NOT NULL DEFAULT 'EUR',
            structure_id INTEGER,
            structure_name TEXT
        );
        CREATE TABLE IF NOT EXISTS TournamentResults (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            tournament_id INTEGER NOT NULL,
            player_id     INTEGER NOT NULL,
            place         INTEGER NOT NULL,
            playtime_sec  INTEGER NOT NULL DEFAULT 0,
            prize         REAL NOT NULL DEFAULT 0,
            entry_fee     REAL NOT NULL DEFAULT 0,
            FOREIGN KEY (tournament_id) REFERENCES Tournaments(id) ON DELETE CASCADE,
            FOREIGN KEY (player_id)     REFERENCES Players(id),
            UNIQUE (tournament_id, player_id)
        );
        CREATE TABLE IF NOT EXISTS Settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_results_tournament ON TournamentResults(tournament_id);
        CREATE INDEX IF NOT EXISTS idx_results_player ON TournamentResults(player_id);
    `);

    const addColumn = (table: string, column: string, definition: string) => {
        const columns = db.prepare<[], { name: string }>(`PRAGMA table_info(${table})`).all();
        if (!columns.some((c) => c.name === column)) {
            db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
        }
    };
    addColumn('Players', 'is_deleted', 'INTEGER NOT NULL DEFAULT 0');
    addColumn('Tournaments', 'entry_fee', 'REAL NOT NULL DEFAULT 0');
    addColumn('Tournaments', 'currency', "TEXT NOT NULL DEFAULT 'EUR'");
    addColumn('Tournaments', 'structure_id', 'INTEGER');
    addColumn('Tournaments', 'structure_name', 'TEXT');

    removeEmails(db);

    // Deleting a structure used to leave references to it behind.
    db.exec('UPDATE Tournaments SET structure_id = NULL WHERE structure_id NOT IN (SELECT id FROM Structures)');
}

// Version 2. What a player bought besides the entry. Nobody could before.
function rebuys(db: Database) {
    db.exec(`
        ALTER TABLE TournamentResults ADD COLUMN rebuys INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE TournamentResults ADD COLUMN add_ons INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE TournamentResults ADD COLUMN extra_paid REAL NOT NULL DEFAULT 0;
    `);
}
