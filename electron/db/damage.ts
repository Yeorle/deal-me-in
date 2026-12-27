import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

// A short read means that the file ends too early.
const DAMAGE = /^SQLITE_(CORRUPT|NOTADB|IOERR_SHORT_READ)/;

// What SQLite said when it found that the file is damaged. Null for anything else: a locked
// file, missing rights or a full disk say nothing about the data.
export function damageIn(e: unknown): string | null {
    for (; e instanceof Error; e = e.cause) {
        if (e instanceof Database.SqliteError && DAMAGE.test(e.code)) return e.message;
    }
    return null;
}

const sizeOf = (file: string) => fs.statSync(file, { throwIfNoEntry: false })?.size ?? 0;

// Whether there is no database yet. The very first start can be cut short and leave an empty
// file. Where someone has used the app before, an empty file is damage instead.
export function isNewDatabase(file: string): boolean {
    if (!fs.existsSync(file)) return true;
    const traces = ['backups', 'photos', 'projector'].map((name) => path.join(path.dirname(file), name));
    return sizeOf(file) === 0 && sizeOf(`${file}-wal`) === 0 && !traces.some((folder) => fs.existsSync(folder));
}

// Looks for damage without changing anything, and returns what is wrong, for whoever looks into
// it. The file is opened for reading only: closing an ordinary connection moves the -wal file
// into the database and deletes it, and the last minutes in it may be all that is left. A
// hundred megabytes take less than 0.1 s.
//
// Returns null when there is no database, or when it cannot be checked: then opening it fails
// too, and says why.
export function findDamage(file: string): string | null {
    let db: Database.Database | undefined;
    try {
        if (isNewDatabase(file)) return null;
        const stat = fs.statSync(file);
        if (!stat.isFile()) return null;
        // For SQLite this is a new database, and it deletes the -wal file next to it.
        if (stat.size === 0) return 'the file is empty';
        db = new Database(file, { readonly: true, timeout: 1000 });
        const messages = db.prepare<[], string>('PRAGMA quick_check').pluck().all();
        // Problems of the file come as many lines in one message, after a heading.
        const problems = messages.map((message) =>
            message.replace(/^\*\*\* in database main \*\*\*\n/, '').replace(/\n[^]*/, ''),
        );
        return problems.find((problem) => problem !== 'ok' && !HARMLESS.test(problem)) ?? null;
    } catch (e) {
        return damageIn(e); // the check itself gives up at some kinds of damage
    } finally {
        db?.close();
    }
}

// Broken rules of a column, not of the file. The app can work with that data.
const HARMLESS = /^(NULL|NUMERIC|TEXT) value in |^CHECK constraint failed in /;
