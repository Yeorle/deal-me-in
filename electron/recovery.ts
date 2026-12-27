import { app, dialog } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import Database from 'better-sqlite3';
import { readBackup, shortList } from './backup';
import {
    damageIn,
    findDamage,
    getBackupsDir,
    getDatabasePath,
    initDB,
    openDatabaseFile,
    replaceAllData,
    type DataDumpRows,
} from './db';
import { rescue, type Rescued } from './rescue';
import { formatDate, text, UserError } from './texts';

// What happens at startup when the database is damaged. The pages need a database to run, so
// the questions are dialogs of the system.
//
// The damaged file is always kept as it is. A replacement is made next to it and checked
// first, and only then do they change places: whatever fails before that changes nothing.

// What to tell the operator when their choice has worked.
interface Done {
    message: string;
    detail: string;
}

// Opens the database, and lets the operator choose what to do when it is damaged. Returns false
// when they prefer to quit. Throws for every other problem, as initDB() does.
export async function openOrRecoverDatabase(): Promise<boolean> {
    let damage = findDamage(getDatabasePath());
    if (!damage) {
        try {
            initDB();
            return true;
        } catch (e) {
            damage = damageIn(e);
            if (!damage) throw e;
        }
    }
    for (;;) {
        const choice = await askWhatToDo(damage);
        if (choice === 'quit') return false;
        const done = await tryTo(choice);
        if (!done) continue;
        initDB();
        await dialog.showMessageBox({ type: 'info', ...done });
        return true;
    }
}

async function tryTo(recover: Recover): Promise<Done | null> {
    try {
        return await recover();
    } catch (e) {
        console.error('Recovery failed:', e);
        await dialog.showMessageBox({ type: 'error', message: text('recovery.failed'), detail: errorMessage(e) });
        return null;
    }
}

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

// Returns null when no file was chosen after all.
type Recover = () => Done | null | Promise<Done | null>;
type Choice = Recover | 'quit';

async function askWhatToDo(damage: string): Promise<Choice> {
    const rescued = rescue(getDatabasePath());
    const copies = listCopies();
    // The newest copy can be one of the demo data, from before the first import.
    const best = copies.find((copy) => copy.tournaments > 0) ?? copies[0];

    const choices: [label: string, choice: Choice][] = [];
    if (rescued) choices.push([text('recovery.rescue'), () => goOnWith(rescued)]);
    if (best) choices.push([text('recovery.useCopy', { date: formatDate(best.date) }), () => restore(best.file)]);
    choices.push([text(best ? 'recovery.chooseOther' : 'recovery.choose'), chooseAndRestore]);
    choices.push([text('recovery.startEmpty'), startEmpty]);
    choices.push([text('recovery.quit'), 'quit']);

    const listed = copies
        .slice(0, 5)
        .map((copy) => `• ${text('recovery.copy', { ...copy, date: formatDate(copy.date) })}`);
    const quit = choices.length - 1;
    const { response } = await dialog.showMessageBox({
        type: 'warning',
        message: text('recovery.damaged'),
        detail: [
            text('recovery.explanation'),
            ...(rescued ? [describe(rescued)] : []),
            best ? [text('recovery.copies'), ...listed].join('\n') : text('recovery.noCopies'),
            text('recovery.details', { file: getDatabasePath(), detail: damage }),
        ].join('\n\n'),
        buttons: choices.map(([label]) => label),
        // Closing the question, Escape or Enter must not decide anything.
        cancelId: quit,
        defaultId: quit,
    });
    return choices[response]?.[1] ?? 'quit';
}

function describe({ rows, missing }: Rescued): string {
    const values = { players: rows.players.filter((p) => !p.is_deleted).length, tournaments: rows.tournaments.length };
    return [
        text('recovery.canBeRescued', values),
        ...(missing.length > 0 ? missing.map((line) => `• ${line}`) : [`• ${text('recovery.nothingMissing')}`]),
    ].join('\n');
}

function goOnWith({ rows, missing }: Rescued): Done {
    const kept = replaceDatabase((file) => fill(file, rows));
    return {
        message: text('recovery.rescued'),
        detail: [...missing, text('recovery.kept', { path: kept })].join('\n\n'),
    };
}

const chooseAndRestore: Recover = async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
        defaultPath: fs.existsSync(getBackupsDir()) ? getBackupsDir() : undefined,
        filters: [{ name: text('backup.fileType'), extensions: ['dmibak', 'zip', 'db'] }],
        properties: ['openFile'],
    });
    const [file] = filePaths;
    return canceled || !file ? null : restore(file);
};

// Without the demo data: someone who has lost theirs does not need invented players.
const startEmpty: Recover = () => {
    const kept = replaceDatabase((file) => openDatabaseFile(file, null).close());
    return {
        message: text('recovery.empty'),
        detail: `${text('recovery.importLater')}\n\n${text('recovery.kept', { path: kept })}`,
    };
};

// Takes both a backup and the copy of the database that is made before an update. The photos
// are not in the second, but still in their folder.
function restore(source: string): Done {
    const date = dateOf(source);
    let kept: string;
    let missing: string[] = [];
    if (isDatabase(source)) {
        kept = replaceDatabase((file) => {
            for (const suffix of ['', '-wal']) {
                if (fs.existsSync(source + suffix)) copyFile(source + suffix, file + suffix);
            }
            const damage = findDamage(file);
            if (damage) throw new UserError('recovery.copyDamaged', { detail: damage });
            countInDatabase(file); // throws when it belongs to another program
            openDatabaseFile(file, null).close();
        });
    } else {
        const { rows, writeImages } = readBackup(source);
        kept = replaceDatabase((file) => fill(file, rows));
        missing = writeImages();
    }
    const detail = [text('recovery.kept', { path: kept })];
    if (missing.length > 0) {
        detail.unshift(text('recovery.missingImages', { n: missing.length, files: shortList(missing) }));
    }
    return { message: text('recovery.restored', { date: formatDate(date) }), detail: detail.join('\n\n') };
}

function fill(file: string, rows: DataDumpRows) {
    const db = openDatabaseFile(file, null);
    try {
        replaceAllData(rows, db);
    } finally {
        db.close();
    }
}

// Not fs.copyFile(): this waits until the copy is on the disk.
const copyFile = (from: string, to: string) => fs.writeFileSync(to, fs.readFileSync(from), { flush: true });

// Has `create` make a new database, and puts it in the place of the damaged one. Returns where
// that one is now.
function replaceDatabase(create: (file: string) => void): string {
    const current = getDatabasePath();
    const created = path.join(app.getPath('userData'), 'poker_manager-new.db');
    const removeCreated = () => {
        for (const suffix of ['', '-wal', '-shm']) fs.rmSync(created + suffix, { force: true });
    };
    removeCreated(); // from an attempt that was cut short
    try {
        create(created);
        return swap(current, created);
    } catch (e) {
        try {
            removeCreated();
        } catch {
            // The error matters more than a leftover file.
        }
        throw e;
    }
}

// There is a database in the place of `current` at every moment. Without one, the next start
// would show the demo data as if nothing had ever been there.
function swap(current: string, created: string): string {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const kept = path.join(path.dirname(current), `poker_manager-damaged-${stamp}.db`);
    const moved: string[] = [];
    try {
        copyFile(current, kept);
        // Before the new database comes: SQLite would apply the changes in an old -wal to it.
        for (const suffix of ['-wal', '-shm']) {
            if (!fs.existsSync(current + suffix)) continue;
            fs.renameSync(current + suffix, kept + suffix);
            moved.push(suffix);
        }
        fs.renameSync(created, current); // replaces the damaged one in one step
    } catch (e) {
        try {
            for (const suffix of moved.reverse()) fs.renameSync(kept + suffix, current + suffix);
            fs.rmSync(kept, { force: true });
        } catch (undoError) {
            // The copy stays, with the changes that belong to it.
            console.error('The files of the damaged database could not be moved back:', undoError);
        }
        throw new UserError('recovery.notMoved', { detail: errorMessage(e) }, { cause: e });
    }
    return kept;
}

interface Copy {
    file: string;
    date: Date;
    players: number;
    tournaments: number;
}

// The copies in the backups folder that can be restored and have something in them, newest first.
function listCopies(): Copy[] {
    let names: string[];
    try {
        names = fs.readdirSync(getBackupsDir());
    } catch {
        return []; // there is no such folder before the first copy
    }
    const copies: Copy[] = [];
    for (const name of names) {
        if (!/\.(dmibak|db)$/i.test(name)) continue;
        const file = path.join(getBackupsDir(), name);
        try {
            const count = isDatabase(file) ? countInDatabase(file) : countInBackup(file);
            if (count.players + count.tournaments > 0) copies.push({ file, date: dateOf(file), ...count });
        } catch (e) {
            console.error('This copy cannot be used:', file, e);
        }
    }
    return copies.sort((a, b) => b.date.getTime() - a.date.getTime());
}

function countInBackup(file: string) {
    const { players, tournaments } = readBackup(file).rows;
    return { players: players.filter((p) => !p.is_deleted).length, tournaments: tournaments.length };
}

// Very old databases do not have the column is_deleted.
function countInDatabase(file: string) {
    if (findDamage(file)) throw new Error('damaged');
    const db = new Database(file, { readonly: true });
    try {
        const players = db.prepare<[], { is_deleted?: number }>('SELECT * FROM Players').all();
        return {
            players: players.filter((p) => !p.is_deleted).length,
            tournaments: db.prepare<[], number>('SELECT count(*) FROM Tournaments').pluck().get()!,
        };
    } catch (e) {
        throw new UserError('backup.notABackup', {}, { cause: e });
    } finally {
        db.close();
    }
}

function isDatabase(file: string): boolean {
    const header = Buffer.alloc(15);
    const fd = fs.openSync(file, 'r');
    try {
        fs.readSync(fd, header, 0, header.length, 0);
    } finally {
        fs.closeSync(fd);
    }
    return header.toString('latin1') === 'SQLite format 3';
}

// The app writes the time into the names of its copies. The date of a file can be the day
// someone copied it.
function dateOf(file: string): Date {
    const [, day, h, m, s] = /-(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)-\d{3}Z\.\w+$/.exec(path.basename(file)) ?? [];
    return day ? new Date(`${day}T${h}:${m}:${s}Z`) : fs.statSync(file).mtime;
}
