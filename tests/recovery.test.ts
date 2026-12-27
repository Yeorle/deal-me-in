import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Damages real databases in a temporary folder and gets back to work. Only Electron is replaced:
// `answers` are what the operator chooses in its dialogs, one after the other.
const env = vi.hoisted(() => ({
    userData: '',
    answers: [] as (string | RegExp)[],
    chosenFile: undefined as string | undefined,
    shown: [] as { message: string; detail: string; buttons?: string[]; cancelId?: number; defaultId?: number }[],
}));
vi.mock('electron', () => ({
    app: { getPath: () => env.userData, getVersion: () => '1.0.0', isPackaged: true },
    dialog: {
        showMessageBox: (options: (typeof env.shown)[number]) => {
            env.shown.push(options);
            if (!options.buttons) return Promise.resolve({ response: 0 });
            const answer = env.answers.shift()!;
            const response = options.buttons.findIndex((label) => label.match(answer));
            if (response < 0) throw new Error(`No button ${answer} in ${options.buttons.join(' | ')}`);
            return Promise.resolve({ response });
        },
        showOpenDialog: () =>
            Promise.resolve({ canceled: !env.chosenFile, filePaths: env.chosenFile ? [env.chosenFile] : [] }),
    },
}));

import * as db from '../electron/db';
import { findDamage } from '../electron/db';
import { exportAllData, importAllData } from '../electron/backup';
import { openOrRecoverDatabase } from '../electron/recovery';

const PAGE = 4096;
const dbPath = () => path.join(env.userData, 'poker_manager.db');
const inBackups = (name: string) => path.join(env.userData, 'backups', name);
const names = () => db.getPlayers().map((p) => p.name);
const files = (folder = env.userData) => fs.readdirSync(folder).sort();
const kept = () => files().filter((name) => name.includes('-damaged-'));

function overwrite(file: string, offset: number, data: Buffer) {
    const fd = fs.openSync(file, 'r+');
    fs.writeSync(fd, data, 0, data.length, offset);
    fs.closeSync(fd);
}

// A database with players, results and a large tournament state, as after some nights.
function fillDatabase() {
    db.initDB();
    const zoe = db.addPlayer({ name: 'Zoé' });
    const state = { filler: 'x'.repeat(300_000), tables: [], unassignedPlayers: [], bustedPlayers: [] };
    const meta = { entryFee: 20, currency: 'EUR', structureId: 1, structureName: 'Standard Turbo' };
    const id = db.createTournament('Friday Night', state, meta);
    const paid = { entry_fee: 20, rebuys: 0, add_ons: 0, extra_paid: 0 };
    db.finalizeTournament(id, [{ player_id: zoe, place: 1, playtime_sec: 600, prize: 50, ...paid }]);
    db.getDB().exec('VACUUM'); // no free pages, where damage would not matter
}

// As after a crash: the latest change is only in the -wal file.
function leaveChangeInWal() {
    db.getDB().pragma('wal_checkpoint(TRUNCATE)');
    db.addPlayer({ name: 'Last Minute' });
    const copies = ['', '-wal'].map((suffix) => [suffix, fs.readFileSync(dbPath() + suffix)] as const);
    db.closeDB();
    for (const [suffix, data] of copies) fs.writeFileSync(dbPath() + suffix, data);
}

const makeRandom = () => fs.writeFileSync(dbPath(), crypto.randomBytes(50_000));
// In the middle of the tournament's state, where nothing notices it when the app starts.
const damagePageInTheMiddle = () =>
    overwrite(dbPath(), Math.floor(fs.statSync(dbPath()).size / PAGE / 2) * PAGE, Buffer.alloc(PAGE, 0xff));

function copyOfDatabase(name = 'before-update-from-v0-2026-05-01T18-30-00-000Z.db') {
    fs.mkdirSync(path.dirname(inBackups(name)), { recursive: true });
    db.getDB().prepare('VACUUM INTO ?').run(inBackups(name));
    return inBackups(name);
}

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    env.userData = fs.mkdtempSync(path.join(os.tmpdir(), 'dmi-recovery-'));
    env.answers = [];
    env.shown = [];
    env.chosenFile = undefined;
    fillDatabase();
});

afterEach(() => {
    db.closeDB();
    vi.restoreAllMocks();
    fs.rmSync(env.userData, { recursive: true, force: true });
});

describe('findDamage', () => {
    it.each<[string, () => void]>([
        ['random bytes', makeRandom],
        ['only zeros, as after a power cut', () => fs.writeFileSync(dbPath(), Buffer.alloc(50_000))],
        [
            'an empty file where there was data',
            () => (fs.mkdirSync(path.join(env.userData, 'photos')), fs.truncateSync(dbPath(), 0)),
        ],
        ['a file that was cut short', () => fs.truncateSync(dbPath(), 20 * PAGE)],
        ['less than one page', () => fs.truncateSync(dbPath(), 50)],
        ['damaged tables', () => overwrite(dbPath(), 200, crypto.randomBytes(PAGE - 200))],
        ['a damaged page in the middle', damagePageInTheMiddle],
    ])('finds %s', (_name, damage) => {
        db.closeDB();
        damage();
        expect(findDamage(dbPath())).toMatch(/./);
    });

    it('leaves the files as they are, also the changes that are not in the database yet', () => {
        leaveChangeInWal();
        for (const damage of [() => {}, damagePageInTheMiddle, () => fs.truncateSync(dbPath(), 0)]) {
            damage();
            const before = ['', '-wal'].map((suffix) => fs.readFileSync(dbPath() + suffix));
            findDamage(dbPath());
            expect(['', '-wal'].map((suffix) => fs.readFileSync(dbPath() + suffix).equals(before.shift()!))).toEqual([
                true,
                true,
            ]);
        }
    });

    it('accepts everything the app can work with', () => {
        expect(findDamage(dbPath())).toBeNull(); // in use
        leaveChangeInWal();
        expect(findDamage(dbPath())).toBeNull(); // after a crash
        // The end of the -wal file is often torn after a power cut. SQLite ignores that part.
        overwrite(`${dbPath()}-wal`, fs.statSync(`${dbPath()}-wal`).size - 100, crypto.randomBytes(100));
        expect(findDamage(dbPath())).toBeNull();
        overwrite(`${dbPath()}-wal`, 0, crypto.randomBytes(200));
        expect(findDamage(dbPath())).toBeNull();

        // A missing value where there must be one is no damage to the file.
        const odd = new Database(dbPath());
        odd.unsafeMode();
        odd.pragma('writable_schema = ON');
        odd.exec("UPDATE sqlite_master SET sql = replace(sql, 'nickname TEXT', 'nickname TEXT NOT NULL')");
        odd.close();
        const check = new Database(dbPath(), { readonly: true });
        expect(JSON.stringify(check.pragma('quick_check'))).toContain('NULL value in Players.nickname');
        check.close();
        expect(findDamage(dbPath())).toBeNull();
    });

    it('does not call it damage when there is no database or it cannot be read', () => {
        expect(findDamage(path.join(env.userData, 'missing.db'))).toBeNull();
        expect(findDamage(env.userData)).toBeNull();
        db.closeDB();
        const other = new Database(dbPath());
        other.pragma('locking_mode = EXCLUSIVE');
        other.exec("UPDATE Players SET nickname = 'x'");
        expect(findDamage(dbPath())).toBeNull();
        other.close();
    });
});

describe('starting the app', () => {
    const start = (...answers: (string | RegExp)[]) => {
        db.closeDB();
        env.answers = answers;
        return openOrRecoverDatabase();
    };

    it('asks nothing when the database is fine or new', async () => {
        expect(await start()).toBe(true);
        expect(names()).toContain('Zoé');
        db.closeDB();
        fs.rmSync(dbPath());
        expect(await start()).toBe(true);
        expect(names()).toHaveLength(10); // the demo players
        expect(env.shown).toEqual([]);
    });

    it('takes the empty file of a first start that was cut short for a new database', async () => {
        db.closeDB();
        fs.writeFileSync(dbPath(), '');
        expect(await start()).toBe(true);
        expect(names()).toHaveLength(10);
        // Unless anything shows that there was data.
        for (const trace of ['photos', 'backups', 'poker_manager.db-wal']) {
            db.closeDB();
            fs.writeFileSync(dbPath(), '');
            if (trace.endsWith('-wal')) fs.writeFileSync(path.join(env.userData, trace), 'changes');
            else fs.mkdirSync(path.join(env.userData, trace));
            expect(await start('Quit'), trace).toBe(false);
            fs.rmSync(path.join(env.userData, trace), { recursive: true });
        }
    });

    it('fails as before when the database is not damaged', async () => {
        db.getDB().pragma('user_version = 99');
        await expect(start()).rejects.toThrow(/newer version/);
        fs.rmSync(dbPath());
        fs.mkdirSync(dbPath());
        await expect(start()).rejects.toThrow(/unable to open/);
        expect(env.shown).toEqual([]);
    });

    it('changes nothing when the operator quits, which Escape and Enter do', async () => {
        db.closeDB();
        makeRandom();
        const before = fs.readFileSync(dbPath());
        expect(await start('Quit')).toBe(false);
        expect(files()).toEqual(['poker_manager.db']);
        expect(fs.readFileSync(dbPath()).equals(before)).toBe(true);
        const [{ buttons, cancelId, defaultId, detail }] = env.shown;
        expect(buttons).toEqual(['Choose a backup…', 'Start without data', 'Quit']);
        expect([cancelId, defaultId]).toEqual([2, 2]);
        expect(detail).toContain('file is not a database');
        expect(detail).toContain(dbPath());
    });

    it('goes back to the newest copy that has tournaments, and keeps the damaged files', async () => {
        copyOfDatabase();
        copyOfDatabase('before-update-from-v0-2026-04-01T18-30-00-000Z.db');
        const demo = new Database(copyOfDatabase('before-update-from-v0-2026-06-01T18-30-00-000Z.db'));
        demo.exec('DELETE FROM TournamentResults; DELETE FROM Tournaments');
        demo.close();
        fs.writeFileSync(inBackups('before-update-from-v0-2026-07-01T18-30-00-000Z.db'), 'half a copy');
        fs.writeFileSync(inBackups('notes.txt'), 'hello');
        leaveChangeInWal();
        overwrite(dbPath(), 0, crypto.randomBytes(PAGE));
        const damaged = ['', '-wal'].map((suffix) => fs.readFileSync(dbPath() + suffix));

        expect(await start(/^Go back to 1 May 2026/)).toBe(true);
        expect(names()).toContain('Zoé');
        expect(names()).not.toContain('Last Minute');
        expect(db.getArchivedTournaments()).toMatchObject([{ name: 'Friday Night', prize_pool: 50 }]);

        const [question, done] = env.shown;
        const listed = question.detail.split('\n').filter((line) => line.startsWith('•'));
        expect(listed.map((line) => line.replace(/ at \d\d:\d\d/, ''))).toEqual([
            '• 1 June 2026 (players: 11, tournaments: 0)',
            '• 1 May 2026 (players: 11, tournaments: 1)',
            '• 1 April 2026 (players: 11, tournaments: 1)',
        ]);
        expect(done.message).toMatch(/^Your data is back, as it was on 1 May 2026/);
        const [file] = kept();
        expect(done.detail).toContain(path.join(env.userData, file));
        expect(fs.readFileSync(path.join(env.userData, file)).equals(damaged[0])).toBe(true);
        expect(fs.readFileSync(path.join(env.userData, `${file}-wal`)).equals(damaged[1])).toBe(true);
        expect(files(path.join(env.userData, 'backups'))).toHaveLength(5); // still all there

        // The next start asks nothing.
        env.shown = [];
        expect(await start()).toBe(true);
        expect(env.shown).toEqual([]);
    });

    it('restores a backup with its photos, also after files that cannot be used', async () => {
        const photo = path.join(env.userData, 'photos', 'zoe.jpg');
        fs.mkdirSync(path.dirname(photo));
        fs.writeFileSync(photo, 'zoe-photo');
        db.addPlayer({ name: 'With Photo', photo_path: photo });
        const backup = path.join(env.userData, 'mine.dmibak');
        exportAllData(backup);
        const cutShort = path.join(env.userData, 'cut.db');
        fs.copyFileSync(copyOfDatabase(), cutShort);
        fs.truncateSync(cutShort, 20 * PAGE);
        const foreign = path.join(env.userData, 'foreign.db');
        new Database(foreign).exec('CREATE TABLE Recipes (x)').close();
        const newer = path.join(env.userData, 'newer.db');
        const future = new Database(newer);
        future.exec('CREATE TABLE Players (x); CREATE TABLE Tournaments (x); PRAGMA user_version = 99');
        future.close();
        fs.rmSync(path.dirname(photo), { recursive: true });
        db.closeDB();
        makeRandom();
        const before = fs.readFileSync(dbPath());

        const tried = [cutShort, foreign, newer, dbPath(), undefined, backup];
        env.answers = tried.map(() => 'Another backup…');
        const showMessageBox = env.shown;
        // Each question takes the next file.
        env.chosenFile = tried[0];
        vi.spyOn(showMessageBox, 'push').mockImplementation(function (this: typeof env.shown, options) {
            if (options.buttons) {
                env.chosenFile = tried.shift();
                expect(fs.readFileSync(dbPath()).equals(before)).toBe(true);
                expect(files().filter((name) => name.startsWith('poker_manager'))).toEqual(['poker_manager.db']);
            }
            return Array.prototype.push.call(this, options);
        });
        expect(await openOrRecoverDatabase()).toBe(true);

        const errors = env.shown.filter((box) => box.message.startsWith('That did not work'));
        expect(errors.map((box) => box.detail)).toEqual([
            expect.stringMatching(/^This backup is damaged too/),
            expect.stringMatching(/not a Deal me in backup/),
            expect.stringMatching(/newer version/),
            expect.stringMatching(/not a Deal me in backup/),
        ]);
        expect(names()).toContain('With Photo');
        expect(fs.readFileSync(photo, 'utf-8')).toBe('zoe-photo');
        expect(kept()).toHaveLength(1);
    });

    it('says which photos of a backup are missing', async () => {
        const photo = path.join(env.userData, 'photos', 'zoe.jpg');
        fs.mkdirSync(path.dirname(photo));
        fs.writeFileSync(photo, 'zoe-photo');
        db.addPlayer({ name: 'With Photo', photo_path: photo });
        env.chosenFile = path.join(env.userData, 'mine.dmibak');
        exportAllData(env.chosenFile);
        fs.rmSync(path.dirname(photo), { recursive: true });
        fs.writeFileSync(path.dirname(photo), 'a file where the folder should be');
        db.closeDB();
        makeRandom();
        expect(await start('Choose a backup…')).toBe(true);
        expect(env.shown.at(-1)!.detail).toMatch(/^1 image\(s\) could not be restored: photos\/zoe\.jpg\./);
        expect(names()).toContain('With Photo');
    });

    it('starts without data, not with invented players', async () => {
        db.closeDB();
        makeRandom();
        expect(await start('Start without data')).toBe(true);
        expect(names()).toEqual([]);
        expect(kept()).toHaveLength(1);
        db.closeDB();
        db.initDB();
        expect(names()).toEqual([]);
    });

    it('keeps what can be read, also of a database from before an update', async () => {
        db.setSetting('currency', 'CHF');
        db.closeDB();
        const old = new Database(dbPath());
        for (const column of ['rebuys', 'add_ons', 'extra_paid']) {
            old.exec(`ALTER TABLE TournamentResults DROP COLUMN ${column}`);
        }
        old.pragma('user_version = 1');
        old.close();
        damagePageInTheMiddle();
        const damaged = fs.readFileSync(dbPath());

        expect(await start('Keep what can be read')).toBe(true);
        const [question, done] = env.shown;
        expect(question.detail).toContain('players: 11, tournaments: 1');
        expect(names()).toContain('Zoé');
        expect(db.getArchivedTournaments()).toMatchObject([
            { name: 'Friday Night', prize_pool: 50, winner_name: 'Zoé', entry_fee: 20, currency: 'CHF' },
        ]);
        // The currency came after the damage, so it is a guess, and the operator knows.
        for (const { detail } of [question, done]) expect(detail).toMatch(/cannot be read: Friday Night\. .*CHF/);
        expect(fs.readFileSync(path.join(env.userData, kept()[0])).equals(damaged)).toBe(true);

        env.shown = [];
        expect(await start()).toBe(true);
        expect(env.shown).toEqual([]);
    });

    it('keeps the places of players whose page is damaged, and their names where it has a copy', async () => {
        const playing = db.addPlayer({ name: 'Still Playing', email: 'on-this-page@example.com' });
        const gone = db.addPlayer({ name: 'Only in Results' });
        for (let i = 0; i < 200; i++) db.addPlayer({ name: `Player ${i}`, email: `player${i}@example.com` });
        const meta = { entryFee: 20, currency: 'EUR', structureId: 1, structureName: 'Standard Turbo' };
        const paid = { playtime_sec: 600, entry_fee: 20, rebuys: 0, add_ons: 0, extra_paid: 0 };
        const past = db.createTournament('Past', {}, meta);
        db.finalizeTournament(past, [
            { player_id: gone, place: 1, prize: 40, ...paid },
            { player_id: playing, place: 2, prize: 0, ...paid },
        ]);
        db.createTournament('Tonight', { unassignedPlayers: [{ id: playing, name: 'Still Playing' }] }, meta);
        db.getDB().exec('VACUUM'); // so the last place in the file is the one in use
        db.closeDB();
        const page = Math.floor(fs.readFileSync(dbPath()).lastIndexOf('on-this-page@example.com') / PAGE);
        overwrite(dbPath(), page * PAGE, Buffer.alloc(PAGE, 0xff));

        expect(await start('Keep what can be read')).toBe(true);
        expect(env.shown[1].detail).toMatch(/Cannot be read, at most: players: \d+\./);
        expect(names()).toContain('Still Playing');
        expect(names()).toContain('Player 199');
        expect(names()).not.toContain('Only in Results');
        expect(db.getTournamentResults(past)!.results).toMatchObject([
            { player_id: gone, place: 1, prize: 40, is_deleted: 1 },
            { player_id: playing, place: 2, name: 'Still Playing', is_deleted: 0 },
        ]);
        expect(db.getRunningTournaments()).toMatchObject([{ name: 'Tonight' }]);
    });

    it('does not offer that when nothing is left, or for data of a newer version', async () => {
        db.closeDB();
        damagePageInTheMiddle();
        const newer = new Database(dbPath());
        newer.pragma('user_version = 99');
        newer.close();
        await start('Quit');
        makeRandom();
        await start('Quit');
        for (const { buttons } of env.shown) expect(buttons).not.toContain('Keep what can be read');
    });

    // Every page of a small database, so also its players, results, settings and indexes.
    it('works with whatever it saves, and says what is missing', async () => {
        const [a, b, c] = db.getPlayers();
        const meta = { entryFee: 20, currency: 'EUR', structureId: 1, structureName: 'Standard Turbo' };
        const paid = { playtime_sec: 600, entry_fee: 20, rebuys: 0, add_ons: 0, extra_paid: 0 };
        const stateOf = (filler: number) => ({
            filler: 'x'.repeat(filler),
            tables: [{ seats: [{ player: a }, { player: b }] }],
            unassignedPlayers: [c],
            bustedPlayers: [],
        });
        for (let i = 0; i < 5; i++) {
            const id = db.createTournament(`Night ${i}`, stateOf(9000), meta);
            db.finalizeTournament(id, [
                { player_id: a.id, place: 1, prize: 40, ...paid },
                { player_id: b.id, place: 2, prize: 0, ...paid },
            ]);
        }
        const running = db.createTournament('Tonight', stateOf(9000), meta);
        for (let i = 0; i < 100; i++) db.addPlayer({ name: `Player ${i}`, email: `player${i}@example.com` });
        db.getDB().exec("DELETE FROM Tournaments WHERE name = 'Friday Night'; VACUUM");
        db.closeDB();
        const intact = fs.readFileSync(dbPath());
        const read = () => ({
            players: names(),
            history: db.getArchivedTournaments().map((t) => ({ ...t })),
            running: db.getRunningTournaments().map((t) => t.name),
            structures: db.getStructures().map((s) => s.data),
        });
        db.initDB();
        const before = read();
        db.closeDB();
        const backup = path.join(env.userData, 'backup.dmibak');

        let rescued = 0;
        let found = 0;
        for (let page = 0; page < intact.length / PAGE; page++) {
            const noise = crypto.createHash('shake256', { outputLength: PAGE }).update(`page ${page}`).digest();
            for (const junk of [Buffer.alloc(PAGE, 0xff), Buffer.alloc(PAGE), noise]) {
                for (const suffix of ['', '-wal', '-shm']) fs.rmSync(dbPath() + suffix, { force: true });
                fs.writeFileSync(dbPath(), intact);
                overwrite(dbPath(), page * PAGE, junk);
                if (!findDamage(dbPath())) continue;
                found++;
                env.shown = [];
                env.answers = [/^(Keep|Quit)/];
                if (!(await openOrRecoverDatabase())) continue;
                rescued++;
                const where = `page ${page} with ${junk[0]}`;
                const after = read();
                const [question, done] = env.shown;
                const says = /cannot be/i.test(done.detail);
                if (JSON.stringify(after) !== JSON.stringify(before)) expect(says, where).toBe(true);
                if (!says) expect(question.detail, where).toContain('nothing you need is missing');
                // Everything that fails in a damaged database works in this one.
                db.updatePlayer(c.id, { name: 'Renamed' });
                db.deletePlayer(a.id);
                if (after.running.length > 0)
                    db.finalizeTournament(running, [{ player_id: b.id, place: 1, prize: 1, ...paid }]);
                exportAllData(backup);
                importAllData(backup);
                db.closeDB();
                expect(findDamage(dbPath()), where).toBeNull();
            }
        }
        expect(found).toBeGreaterThan(50);
        expect(rescued / found).toBeGreaterThan(0.8);
    }, 60_000);

    it('explains what to do when the damage only turns up while the app runs', () => {
        db.closeDB();
        damagePageInTheMiddle();
        db.initDB();
        const file = path.join(env.userData, 'backup.dmibak');
        expect(() => exportAllData(file)).toThrow(/is damaged\. Close the app and start it again/);
        expect(fs.existsSync(file)).toBe(false);
    });

    it('asks as well when the damage only shows while the database is opened', async () => {
        const check = vi.spyOn(Database.prototype, 'pragma').mockImplementationOnce(() => {
            throw new Database.SqliteError('database disk image is malformed', 'SQLITE_CORRUPT');
        });
        expect(await start('Start without data')).toBe(true);
        expect(check).toHaveBeenCalled();
        expect(env.shown[0].detail).toContain('database disk image is malformed');
    });

    it('changes nothing when the damaged database cannot be moved', async () => {
        copyOfDatabase();
        leaveChangeInWal();
        fs.truncateSync(dbPath(), 20 * PAGE);
        const rename = fs.renameSync;
        for (const refused of ['-wal', '-shm', '-new.db']) {
            const before = files().filter((name) => !name.endsWith('-shm'));
            let refusals = 1;
            const spy = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
                if (String(from).endsWith(refused) && refusals-- > 0) throw new Error('EBUSY: resource busy');
                rename(from, to);
            });
            expect(await start(/^Go back/, 'Quit'), refused).toBe(false);
            spy.mockRestore();
            expect(env.shown.at(-2)!.detail).toMatch(/Another program may be using it[^]*EBUSY/);
            expect(files().filter((name) => !name.endsWith('-shm'))).toEqual(before);
        }
        expect(await start(/^Go back/)).toBe(true);
        expect(names()).toContain('Zoé');
    });

    it('never leaves the app without a database, wherever the computer stops', async () => {
        copyOfDatabase();
        leaveChangeInWal();
        overwrite(dbPath(), 0, crypto.randomBytes(PAGE));
        db.closeDB();
        const original = fs.mkdtempSync(path.join(os.tmpdir(), 'dmi-original-'));
        fs.cpSync(env.userData, original, { recursive: true });
        const damaged = ['', '-wal'].map((suffix) => fs.readFileSync(dbPath() + suffix));
        const rename = fs.renameSync;
        // Every change of a name but the first `steps` fails, also those that would undo them.
        for (let steps = 0; steps < 4; steps++) {
            fs.rmSync(env.userData, { recursive: true });
            fs.cpSync(original, env.userData, { recursive: true });
            let left = steps;
            const spy = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
                if (left-- <= 0) throw new Error('EPERM: operation not permitted');
                rename(from, to);
            });
            const isDone = await start(/^Go back/, 'Quit');
            spy.mockRestore();
            expect(isDone, `${steps}`).toBe(steps === 3);
            if (isDone) expect(fs.existsSync(`${dbPath()}-wal`) && fs.statSync(`${dbPath()}-wal`).size > 0).toBe(false);
            else expect(fs.readFileSync(dbPath()).equals(damaged[0])).toBe(true);
            const contents = files()
                .filter((name) => /\.db(-wal)?$/.test(name))
                .map((name) => fs.readFileSync(path.join(env.userData, name)));
            for (const data of damaged)
                expect(
                    contents.some((content) => content.equals(data)),
                    `${steps}`,
                ).toBe(true);
            // The next start asks again, or has the data. It never shows the demo players alone.
            expect(await start(...(isDone ? [] : [/^Go back/]))).toBe(true);
            expect(names()).toContain('Zoé');
        }
        fs.rmSync(original, { recursive: true, force: true });
    });
});
