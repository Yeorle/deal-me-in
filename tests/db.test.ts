import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Runs the real database layer against real SQLite in a temporary folder. Only
// Electron is replaced: db.ts and backup.ts use it to find userData.
const env = vi.hoisted(() => ({ userData: '' }));
vi.mock('electron', () => ({
    app: {
        getPath: () => env.userData,
        getVersion: () => '1.0.0',
        isPackaged: true, // turns off SQL statement logging
    },
}));

import * as db from '../electron/db';
import { migrate } from '../electron/db/migrations';
import type { SavedState } from '../electron/db/saved-state';
import { exportAllData, importAllData } from '../electron/backup';
import { playerHandlers } from '../electron/ipc/players';

const META = { entryFee: 20, currency: 'EUR', structureId: 1, structureName: 'Standard Turbo' };
const tempDirs: string[] = [];

function makeTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dmi-db-'));
    tempDirs.push(dir);
    return dir;
}

function openFreshDatabase() {
    db.closeDB();
    env.userData = makeTempDir();
    db.initDB();
}

const players = () => db.getPlayers();
const tournament = (id: number) => db.getTournamentById(id)!;

const savedState = (id: number) => JSON.parse(tournament(id).state!) as SavedState;

function createTournament(state: object = {}, meta = META): number {
    return db.createTournament('Friday Night', state, meta);
}

// Makes the open database look as an earlier version of the app left it, and closes it.
function goBackToVersion(version: 0 | 1) {
    for (const column of ['rebuys', 'add_ons', 'extra_paid']) {
        db.getDB().exec(`ALTER TABLE TournamentResults DROP COLUMN ${column}`);
    }
    db.getDB().pragma(`user_version = ${version}`);
    db.closeDB();
}

function photoPath(name: string) {
    fs.mkdirSync(path.join(env.userData, 'photos'), { recursive: true });
    return path.join(env.userData, 'photos', name);
}

function result(playerId: number, place: number, prize = 0, entryFee = 20) {
    return {
        player_id: playerId,
        place,
        playtime_sec: 600,
        prize,
        entry_fee: entryFee,
        rebuys: 0,
        add_ons: 0,
        extra_paid: 0,
    };
}

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    openFreshDatabase();
});

afterEach(() => {
    db.closeDB();
    vi.restoreAllMocks();
    for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

// Before soft delete and the entry-fee/currency/structure snapshots existed.
function writeOldDatabase() {
    db.closeDB();
    env.userData = makeTempDir();
    const old = new Database(path.join(env.userData, 'poker_manager.db'));
    old.exec(`
        CREATE TABLE Players (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, nickname TEXT, email TEXT, photo_path TEXT);
        CREATE TABLE Structures (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, starting_chips INTEGER DEFAULT 0, data JSON);
        CREATE TABLE Tournaments (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, start_date TEXT, end_date TEXT, status TEXT DEFAULT 'running', state JSON);
    `);
    old.prepare('INSERT INTO Players (name, email) VALUES (?, ?)').run('Alice', 'alice@example.com');
    old.prepare('INSERT INTO Tournaments (name, state) VALUES (?, ?)').run(
        'Old Night',
        JSON.stringify({
            tables: [{ seats: [{ player: { id: 1, name: 'Alice', email: 'alice@example.com' } }] }],
            unassignedPlayers: [],
            bustedPlayers: [],
        }),
    );
    old.close();
}

describe('first run', () => {
    it('seeds demo players and structures only when the database file is new', () => {
        expect(players()).toHaveLength(10);
        expect(db.getStructures()).toHaveLength(2);

        db.replaceAllData({ players: [], structures: [], tournaments: [], tournamentResults: [], settings: [] });
        db.closeDB();
        db.initDB();
        expect(players()).toHaveLength(0);
        expect(db.getStructures()).toHaveLength(0);
    });
});

describe('migration from the first schema', () => {
    it('keeps existing rows, adds the new columns and allows finalizing', () => {
        writeOldDatabase();
        db.initDB();

        expect(players()).toMatchObject([{ name: 'Alice', email: 'alice@example.com' }]);
        db.finalizeTournament(1, [result(1, 1, 50, 0)]);
        expect(db.getArchivedTournaments()).toMatchObject([
            { name: 'Old Night', entry_fee: 0, currency: 'EUR', winner_name: 'Alice', prize_pool: 50 },
        ]);
    });

    it('removes emails embedded in old tournament snapshots', () => {
        writeOldDatabase();
        db.initDB();
        expect(tournament(1).state).toContain('Alice');
        expect(tournament(1).state).not.toContain('alice@example.com');
    });

    it('can run on every startup', () => {
        writeOldDatabase();
        db.initDB();
        db.closeDB();
        expect(() => db.initDB()).not.toThrow();
        expect(players()).toHaveLength(1);
    });
});

describe('schema versions', () => {
    const version = (file = path.join(env.userData, 'poker_manager.db')) => {
        const other = new Database(file, { readonly: true });
        const v = other.pragma('user_version', { simple: true });
        other.close();
        return v;
    };
    const backups = () => {
        const dir = path.join(env.userData, 'backups');
        return fs.existsSync(dir) ? fs.readdirSync(dir).map((name) => path.join(dir, name)) : [];
    };

    it('marks a new database as up to date, without a backup', () => {
        expect(version()).toBe(2);
        expect(backups()).toEqual([]);
    });

    it('copies an older database before changing it, once', () => {
        writeOldDatabase();
        db.initDB();
        db.closeDB();
        db.initDB();
        expect(version()).toBe(2);
        const [copy, ...more] = backups();
        expect(more).toEqual([]);
        expect(version(copy)).toBe(0);
        const old = new Database(copy, { readonly: true });
        expect(old.prepare('SELECT name, email FROM Players').all()).toEqual([
            { name: 'Alice', email: 'alice@example.com' },
        ]);
        old.close();
    });

    it('adds the rebuys to the results of version 1.2', () => {
        const [alice] = players();
        const id = createTournament();
        db.finalizeTournament(id, [result(alice.id, 1, 50)]);
        goBackToVersion(1);
        db.initDB();
        expect(version()).toBe(2);
        expect(db.getTournamentResults(id)!.results).toMatchObject([
            { place: 1, prize: 50, entry_fee: 20, rebuys: 0, add_ons: 0, extra_paid: 0 },
        ]);
        expect(db.getPlayerProfile(alice.id)!.earnings_by_currency).toEqual([{ currency: 'EUR', total: 30 }]);
        expect(backups()).toHaveLength(1);
    });

    it('opens a database with damaged tournament states', () => {
        const states = [
            '{"tables":{}}',
            '{"tables":[null]}',
            '{"tables":[{"seats":[null]}]}',
            '{"unassignedPlayers":{}}',
            '[]',
            'x',
        ];
        for (const state of states) {
            db.getDB()
                .prepare("INSERT INTO Tournaments (name, status, state) VALUES ('Damaged', 'running', ?)")
                .run(state);
        }
        goBackToVersion(0);
        db.initDB();
        const [alice] = players();
        expect(db.updatePlayer(alice.id, { name: 'Alicia' })).toBe(true);
        expect(db.getRunningTournamentsWithPlayer(alice.id)).toEqual([]);
        expect(() => db.deletePlayer(alice.id)).not.toThrow();
    });

    it('explains when the copy cannot be made, and leaves the database alone', () => {
        writeOldDatabase();
        fs.writeFileSync(path.join(env.userData, 'backups'), 'a file where the folder should be');
        expect(() => db.initDB()).toThrow(/free disk space/);
        expect(version()).toBe(0);
        fs.rmSync(path.join(env.userData, 'backups'));
        db.initDB();
        expect(version()).toBe(2);
    });

    it('refuses a database from a newer version of the app instead of damaging it', () => {
        db.getDB().pragma('user_version = 99');
        db.closeDB();
        expect(() => db.initDB()).toThrow(/newer version[^]*poker_manager\.db/);
        expect(version()).toBe(99);
    });

    it('runs only the missing migrations, in order, and all of them or none', () => {
        const raw = new Database(':memory:');
        const ran: string[] = [];
        const step = (name: string) => (d: Database.Database) => {
            ran.push(name);
            d.exec(`CREATE TABLE ${name} (x)`);
        };
        const tables = () => raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").pluck().all();

        migrate(raw, null, [step('a')]);
        migrate(raw, null, [step('a'), step('b'), step('c')]);
        expect(ran).toEqual(['a', 'b', 'c']);

        const fail = () => {
            throw new Error('broken');
        };
        expect(() => migrate(raw, null, [step('a'), step('b'), step('c'), step('d'), fail])).toThrow('broken');
        expect(tables()).toEqual(['a', 'b', 'c']);
        expect(raw.pragma('user_version', { simple: true })).toBe(3);
        raw.close();
    });
});

describe('deletePlayer', () => {
    it('hides the player, erases their details and keeps their results', () => {
        const [alice, bob] = players();
        const id = createTournament();
        db.finalizeTournament(id, [result(alice.id, 1, 100), result(bob.id, 2)]);

        db.deletePlayer(alice.id);

        expect(players().map((p) => p.id)).not.toContain(alice.id);
        expect(db.getPlayerProfile(alice.id)).toBeNull();
        const stored = db.getAllRowsForExport().players.find((p) => p.id === alice.id);
        expect(stored).toMatchObject({ is_deleted: 1, name: '', nickname: null, email: null, photo_path: null });
        expect(db.getTournamentResults(id)?.results).toMatchObject([
            { player_id: alice.id, place: 1, prize: 100, is_deleted: 1 },
            { player_id: bob.id, place: 2 },
        ]);
    });

    it('removes the player from saved tournament states and corrects the count', () => {
        const [seated, waiting, busted, other] = players();
        const id = createTournament({
            tables: [
                {
                    seats: [
                        { player: { id: seated.id, name: seated.name } },
                        { player: { id: other.id, name: other.name } },
                    ],
                },
            ],
            unassignedPlayers: [{ id: waiting.id, name: waiting.name }],
            bustedPlayers: [{ id: busted.id, name: busted.name }],
            enteredAt: { [busted.id]: 30 },
            purchases: [{ playerId: busted.id }, { playerId: 999 }],
            bustElapsed: { [busted.id]: 60 },
            playersRemaining: 3,
        });

        db.deletePlayer(seated.id);
        expect(savedState(id).playersRemaining).toBe(2);
        db.deletePlayer(waiting.id);
        expect(savedState(id).playersRemaining).toBe(1);
        db.deletePlayer(busted.id); // was not counted as remaining
        const state = savedState(id);
        expect(state.playersRemaining).toBe(1);
        expect(state.enteredAt).toEqual({});
        expect(state.purchases).toEqual([{ playerId: 999 }]);
        expect(state.bustElapsed).toEqual({});
        for (const p of [seated, waiting, busted]) expect(tournament(id).state).not.toContain(p.name);
        expect(tournament(id).state).toContain(other.name);
    });

    it('knows which running tournaments a player is in', () => {
        const [seated, waiting, busted, other] = players().map((p) => ({ id: p.id, name: p.name }));
        const id = createTournament({
            tables: [{ seats: [{ player: seated }, { player: null }] }],
            unassignedPlayers: [waiting],
            bustedPlayers: [busted],
        });
        for (const p of [seated, waiting, busted])
            expect(db.getRunningTournamentsWithPlayer(p.id)).toEqual(['Friday Night']);
        expect(db.getRunningTournamentsWithPlayer(other.id)).toEqual([]);
        db.archiveTournament(id);
        expect(db.getRunningTournamentsWithPlayer(seated.id)).toEqual([]);
    });

    it('deletes the photo file, and a deleted player cannot be edited back', () => {
        const photo = photoPath('alice.jpg');
        fs.writeFileSync(photo, 'x');
        const id = db.addPlayer({ name: 'Alice', photo_path: photo });

        db.deletePlayer(id);
        expect(fs.existsSync(photo)).toBe(false);
        expect(db.updatePlayer(id, { name: 'Alice again' })).toBe(false);
    });
});

describe('rebuys and add-ons', () => {
    it('are part of the results and the earnings, and of a backup', () => {
        const [alice] = players();
        const id = createTournament();
        db.finalizeTournament(id, [{ ...result(alice.id, 1, 100), rebuys: 2, add_ons: 1, extra_paid: 45.5 }]);
        const check = () => {
            expect(db.getTournamentResults(id)!.results).toMatchObject([{ rebuys: 2, add_ons: 1, extra_paid: 45.5 }]);
            const { history, earnings_by_currency } = db.getPlayerProfile(alice.id)!;
            expect(history).toMatchObject([{ prize: 100, entry_fee: 20, extra_paid: 45.5 }]);
            expect(earnings_by_currency).toEqual([{ currency: 'EUR', total: 34.5 }]);
        };
        check();

        const archive = path.join(env.userData, 'night.dmibak');
        exportAllData(archive);
        db.finalizeTournament(id, []);
        importAllData(archive);
        check();
    });
});

describe('updatePlayer', () => {
    it('also updates the copies in running tournaments, but not in past ones', () => {
        const [alice, bob] = players();
        const state = {
            tables: [
                {
                    seats: [
                        { player: { id: alice.id, name: alice.name, photo_path: '/old.jpg' } },
                        { player: { id: bob.id, name: bob.name } },
                    ],
                },
            ],
            unassignedPlayers: [],
            bustedPlayers: [],
        };
        const [running, past] = [createTournament(state), createTournament(state)];
        db.archiveTournament(past);

        db.updatePlayer(alice.id, { name: 'Alicia', nickname: 'Al' });
        const seats = (id: number) => savedState(id).tables![0].seats!.map((seat) => seat.player!);
        expect(seats(running)).toEqual([
            { id: alice.id, name: 'Alicia', nickname: 'Al' },
            { id: bob.id, name: bob.name },
        ]);
        expect(seats(past)[0].name).toBe(alice.name);
    });

    it('deletes the old photo only when it was replaced', () => {
        const oldPhoto = photoPath('old.jpg');
        const newPhoto = photoPath('new.jpg');
        fs.writeFileSync(oldPhoto, 'x');
        fs.writeFileSync(newPhoto, 'x');
        const id = db.addPlayer({ name: 'Alice', photo_path: oldPhoto });

        db.updatePlayer(id, { name: 'Alicia', photo_path: oldPhoto });
        expect(fs.existsSync(oldPhoto)).toBe(true);
        db.updatePlayer(id, { name: 'Alicia', photo_path: newPhoto });
        expect(fs.existsSync(oldPhoto)).toBe(false);
        expect(fs.existsSync(newPhoto)).toBe(true);
    });
});

describe('photo files', () => {
    it('are the only files ever deleted, whatever path the database holds', () => {
        const refused = vi.spyOn(console, 'error').mockImplementation(() => {});
        const precious = path.join(makeTempDir(), 'thesis.docx');
        fs.writeFileSync(precious, 'x');
        const sneaky = path.join(env.userData, 'photos', '..', 'poker_manager.db');
        for (const target of [precious, sneaky]) {
            const id = db.addPlayer({ name: 'Mallory', photo_path: target });
            db.updatePlayer(id, { name: 'Mallory', photo_path: null });
            const other = db.addPlayer({ name: 'Mallory', photo_path: target });
            db.deletePlayer(other);
            expect(fs.existsSync(target)).toBe(true);
        }
        expect(refused).toHaveBeenCalledTimes(4);
    });
});

describe('a photo from the player form', () => {
    const webp = (size = 100) => {
        const bytes = new Uint8Array(size);
        bytes.set(new TextEncoder().encode('RIFF....WEBP'));
        return bytes;
    };
    const form = (photo?: Uint8Array | null) => ({ name: 'Alice', nickname: '', email: '', photo });
    const photos = () => {
        const dir = path.join(env.userData, 'photos');
        return fs.existsSync(dir) ? fs.readdirSync(dir).map((name) => path.join(dir, name)) : [];
    };
    const added = () => players().at(-1)!;

    it('is stored, kept, replaced and removed', () => {
        playerHandlers.addPlayer(form(webp(100)));
        const { id, photo_path } = added();
        expect(photos()).toEqual([photo_path]);
        expect(photo_path).toMatch(/\.webp$/);
        expect(new Uint8Array(fs.readFileSync(photo_path!))).toEqual(webp(100));

        playerHandlers.updatePlayer(id, form());
        expect(added().photo_path).toBe(photo_path);
        playerHandlers.updatePlayer(id, form(webp(200)));
        expect(photos()).toEqual([added().photo_path]);
        expect(photos()).not.toEqual([photo_path]);
        playerHandlers.updatePlayer(id, form(null));
        expect(added().photo_path).toBeNull();
        expect(photos()).toEqual([]);
    });

    it('leaves no file behind when saving fails', () => {
        expect(() => playerHandlers.updatePlayer(999, form(webp()))).toThrow('no longer exists');
        expect(() => playerHandlers.addPlayer({ ...form(webp()), name: null as unknown as string })).toThrow();
        expect(photos()).toEqual([]);
    });

    it.each<[string, unknown]>([
        ['a path', '/etc/passwd'],
        ['a list of numbers', [...webp()]],
        ['another kind of file', new TextEncoder().encode('<svg onload="alert(1)"/>')],
        ['no bytes', new Uint8Array()],
        ['an empty text', ''],
        ['a huge image', webp(1024 * 1024 + 1)],
    ])('is refused when it is %s', (_what, photo) => {
        const before = players();
        expect(() => playerHandlers.addPlayer(form(photo as Uint8Array))).toThrow(/photo/);
        expect(players()).toEqual(before);
        expect(photos()).toEqual([]);
    });
});

describe('finalizeTournament', () => {
    it('stores the results and archives the tournament', () => {
        const [a, b] = players();
        const id = createTournament();
        db.finalizeTournament(id, [result(b.id, 2), result(a.id, 1, 40)]);

        expect(tournament(id)).toMatchObject({ status: 'archived' });
        expect(db.getRunningTournaments()).toHaveLength(0);
        expect(db.getTournamentResults(id)?.results.map((r) => r.place)).toEqual([1, 2]);
        expect(db.getArchivedTournaments()).toMatchObject([
            { id, player_count: 2, prize_pool: 40, winner_name: a.name, end_date: expect.any(String) },
        ]);
    });

    it('changes nothing when one result cannot be stored', () => {
        const id = createTournament();
        expect(() => db.finalizeTournament(id, [result(players()[0].id, 1), result(9999, 2)])).toThrow(/FOREIGN KEY/);
        expect(tournament(id).status).toBe('running');
        expect(db.getTournamentResults(id)?.results).toEqual([]);
    });
});

describe('running tournaments and structures', () => {
    it('only deletes archived tournaments, together with their results', () => {
        const id = createTournament();
        expect(db.deleteTournament(id)).toBe(false);
        db.finalizeTournament(id, [result(players()[0].id, 1)]);
        expect(db.deleteTournament(id)).toBe(true);
        expect(db.getAllRowsForExport().tournamentResults).toHaveLength(0);
    });

    it('reopens the tournament last in use, not the newest', () => {
        const [first, second, third] = [createTournament(), createTournament(), createTournament()];
        const opened = () => db.getRunningTournament()!.id;
        expect(opened()).toBe(third);
        db.setActiveTournament(second);
        expect(opened()).toBe(second);
        db.archiveTournament(second);
        expect(opened()).toBe(third);
        db.archiveTournament(third);
        expect(opened()).toBe(first);
    });

    it('unlinks a deleted structure but keeps its name on past tournaments', () => {
        const id = createTournament();
        db.deleteStructure(1);
        expect(tournament(id)).toMatchObject({ structure_id: null, structure_name: 'Standard Turbo' });
    });
});

describe('getPlayerProfile', () => {
    it('adds up results and never mixes currencies', () => {
        const [a, b] = players();
        const eur1 = createTournament();
        const eur2 = createTournament();
        const chf = createTournament({}, { ...META, currency: 'CHF' });
        db.finalizeTournament(eur1, [result(a.id, 1, 100), result(b.id, 2)]);
        db.finalizeTournament(eur2, [result(b.id, 1, 60), result(a.id, 3)]);
        db.finalizeTournament(chf, [result(b.id, 1), result(a.id, 2, 50, 7.5)]);

        const profile = db.getPlayerProfile(a.id)!;
        expect(profile.stats).toMatchObject({
            tournaments: 3,
            total_playtime: 1800,
            best_place: 1,
            wins: 1,
            cashes: 2,
        });
        expect(profile.earnings_by_currency).toEqual([
            { currency: 'EUR', total: 60 },
            { currency: 'CHF', total: 42.5 },
        ]);
        expect(profile.history).toHaveLength(3);
    });
});

describe('backup against a real database', () => {
    function fillDatabase() {
        const photoDir = path.join(env.userData, 'photos');
        fs.mkdirSync(photoDir, { recursive: true });
        fs.writeFileSync(path.join(photoDir, 'zoe.jpg'), 'zoe-photo');
        const zoe = db.addPlayer({ name: 'Zoé', email: 'zoe@example.com', photo_path: path.join(photoDir, 'zoe.jpg') });
        const [a, b] = players();
        const done = createTournament();
        db.finalizeTournament(done, [result(zoe, 1, 100.5), result(a.id, 2), result(b.id, 3)]);
        db.deletePlayer(b.id);
        createTournament({ tables: [], unassignedPlayers: [{ id: zoe, name: 'Zoé' }], bustedPlayers: [] });
        db.setSetting('language', 'fr');
        return zoe;
    }

    it('restores every row and photo on another machine', () => {
        const zoe = fillDatabase();
        const before = db.getAllRowsForExport();
        const archive = path.join(makeTempDir(), 'all.dmibak');
        exportAllData(archive);

        openFreshDatabase();
        importAllData(archive);

        const after = db.getAllRowsForExport();
        const photo = after.players.find((p) => p.id === zoe)!.photo_path!;
        expect(path.dirname(photo)).toBe(path.join(env.userData, 'photos'));
        expect(fs.readFileSync(photo, 'utf-8')).toBe('zoe-photo');
        const withoutPhotoPaths = (dump: typeof before) => ({
            ...dump,
            players: dump.players.map((p) => ({ ...p, photo_path: null })),
        });
        expect(withoutPhotoPaths(after)).toEqual(withoutPhotoPaths(before));
    });

    it('does not bring back email addresses that an old backup has in its states', () => {
        const dump = db.getAllRowsForExport();
        createTournament({ bustedPlayers: [{ id: 1, name: 'Daniel', email: 'secret@example.com' }] });
        const withEmail = db.getAllRowsForExport();
        db.replaceAllData({ ...dump, tournaments: withEmail.tournaments });
        const [restored] = db.getAllRowsForExport().tournaments;
        expect(restored.state).toContain('Daniel');
        expect(restored.state).not.toContain('secret@example.com');
    });

    it('restores data in which an old version left a reference to a deleted structure', () => {
        const id = createTournament();
        db.getDB().prepare('DELETE FROM Structures WHERE id = 1').run(); // what v1.0.0 did
        const archive = path.join(makeTempDir(), 'old.dmibak');
        exportAllData(archive);
        openFreshDatabase();
        importAllData(archive);
        expect(tournament(id)).toMatchObject({ structure_id: null, structure_name: 'Standard Turbo' });
    });

    it('repairs such a reference when an old database is opened', () => {
        const id = createTournament();
        db.getDB().prepare('DELETE FROM Structures WHERE id = 1').run();
        goBackToVersion(0);
        db.initDB();
        expect(tournament(id).structure_id).toBeNull();
    });

    it('fails instead of reporting success when the file was cut short', () => {
        fillDatabase();
        const archive = path.join(makeTempDir(), 'full-disk.dmibak');
        fs.writeFileSync(archive, 'the previous backup');
        const write = fs.writeFileSync;
        vi.spyOn(fs, 'writeFileSync').mockImplementationOnce((file, data, options) =>
            write(file, (data as Buffer).subarray(0, 500), options),
        );
        expect(() => exportAllData(archive)).toThrow(/could not be saved/);
        expect(fs.readFileSync(archive, 'utf-8')).toBe('the previous backup');
        expect(fs.readdirSync(path.dirname(archive))).toEqual(['full-disk.dmibak']);
    });

    it('leaves the current data alone when the import fails part-way', () => {
        fillDatabase();
        const before = db.getAllRowsForExport();
        const broken = structuredClone(before);
        broken.tournamentResults[0].player_id = 9999;
        expect(() => db.replaceAllData(broken)).toThrow(/FOREIGN KEY/);
        expect(db.getAllRowsForExport()).toEqual(before);
    });

    // A new column or table must also be added to getAllRowsForExport(),
    // replaceAllData() and validateDump(). Forgetting it loses that data in every
    // backup without any error, so compare the export with the real schema.
    it('exports every table and column in the schema', () => {
        fillDatabase();
        const dump = db.getAllRowsForExport();
        const exported: Record<string, object> = {
            Players: dump.players[0],
            Structures: dump.structures[0],
            Tournaments: dump.tournaments[0],
            TournamentResults: dump.tournamentResults[0],
            Settings: dump.settings[0],
        };
        const tables = db
            .getDB()
            .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
            .all() as { name: string }[];
        expect(tables.map((t) => t.name).sort()).toEqual(Object.keys(exported).sort());
        for (const { name } of tables) {
            const columns = db.getDB().prepare(`PRAGMA table_info(${name})`).all() as { name: string }[];
            expect(Object.keys(exported[name]).sort(), name).toEqual(columns.map((c) => c.name).sort());
        }
    });
});
