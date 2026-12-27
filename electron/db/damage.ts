import Database from 'better-sqlite3';
import fs from 'node:fs';

export interface Damage {
    detail: string; // from SQLite, for whoever looks into it
    canBeOpened: boolean; // the app can start with it, but not everything in it can be trusted
}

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

// Looks for damage without changing anything. That is why the file is opened for reading only:
// closing an ordinary connection moves the -wal file into the database and deletes it, and the
// last minutes in it may be all that is left. A hundred megabytes take less than 0.1 s.
//
// Returns null when there is no database, or when it cannot be checked: then opening it fails
// too, and says why.
export function findDamage(file: string): Damage | null {
    let db: Database.Database | undefined;
    try {
        const stat = fs.statSync(file);
        if (!stat.isFile()) return null;
        // For SQLite this is a new database, and it deletes the -wal file next to it.
        if (stat.size === 0) return { detail: 'the file is empty', canBeOpened: false };
        db = new Database(file, { readonly: true, timeout: 1000 });
        const detail = checkStructure(db);
        return detail ? { detail, canBeOpened: canStartWith(db) } : null;
    } catch (e) {
        const detail = damageIn(e);
        return detail ? { detail, canBeOpened: false } : null;
    } finally {
        db?.close();
    }
}

// Broken rules of a column, not of the file. The app can work with that data.
const HARMLESS = /^(NULL|NUMERIC|TEXT) value in |^CHECK constraint failed in /;

function checkStructure(db: Database.Database): string | null {
    try {
        const messages = db.prepare<[], string>('PRAGMA quick_check').pluck().all();
        // Problems of the file come as many lines in one message, after a heading.
        const problems = messages.map((message) =>
            message.replace(/^\*\*\* in database main \*\*\*\n/, '').replace(/\n[^]*/, ''),
        );
        return problems.find((problem) => problem !== 'ok' && !HARMLESS.test(problem)) ?? null;
    } catch (e) {
        const detail = damageIn(e); // the check itself gives up at some kinds of damage
        if (!detail) throw e;
        return detail;
    }
}

// Whether what the app reads at startup is intact. Damage is often in the results or the state
// of an old tournament, and then tonight's can go on.
function canStartWith(db: Database.Database): boolean {
    try {
        db.prepare('SELECT * FROM Players').all();
        db.prepare('SELECT * FROM Settings').all();
        db.prepare("SELECT * FROM Tournaments WHERE status = 'running'").all();
        return true;
    } catch {
        return false;
    }
}
