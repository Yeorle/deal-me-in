import Database from 'better-sqlite3';
import fs from 'node:fs';
import { shortList, validateDump, validateReferentialIntegrity } from './backup';
import { damageIn, SCHEMA_VERSION, type DataDumpRows } from './db';
import { parseState, statePlayers } from './db/saved-state';
import { text, type TextKey } from './texts';

export interface Rescued {
    rows: DataDumpRows;
    missing: string[]; // in words, for the operator
}

type Row = Record<string, unknown>;

interface Table {
    rows: Row[];
    lost: number;
}

// Reads what can still be read of a damaged database, without changing it. Going on with the
// damaged file itself would not work: one unreadable page makes every export, import, update
// and deletion that comes across it fail.
//
// Most of a database is the states of old tournaments, which only matter while a tournament
// runs. So damage often costs nothing that anyone would miss.
//
// Returns null when too little is left, or when it does not fit together.
export function rescue(file: string): Rescued | null {
    let db: Database.Database | undefined;
    try {
        // SQLite would delete the -wal file next to it.
        if (fs.statSync(file).size === 0) return null;
        db = new Database(file, { readonly: true, timeout: 1000 });
        // From a newer version, with things this one does not know and would drop.
        if ((db.pragma('user_version', { simple: true }) as number) > SCHEMA_VERSION) return null;
        const rescued = readEverything(db);
        validateReferentialIntegrity(rescued.rows);
        return rescued.rows.players.length + rescued.rows.tournaments.length > 0 ? rescued : null;
    } catch (e) {
        console.error('Nothing can be rescued:', e);
        return null;
    } finally {
        db?.close();
    }
}

function readEverything(db: Database.Database): Rescued {
    const settings = readSettings(db);
    const players = readTable(db, 'Players');
    const structures = readTable(db, 'Structures');
    const results = readTable(db, 'TournamentResults');
    const tournaments = readTable(db, 'Tournaments', (id) => readTournament(db, id));

    const tournamentIds = new Set(tournaments.rows.map((t) => t.id));
    const complete = results.rows.length;
    results.rows = results.rows.filter((r) => tournamentIds.has(r.tournament_id));
    results.lost += complete - results.rows.length;
    players.lost -= addLostPlayers(players.rows, tournaments.rows, results.rows);

    // The columns after a long state are on its last page. Damage before that makes them
    // unreadable, and damage there turns them into something else, without an error.
    const setting = settings.rows.find((s) => s.key === 'currency')?.value;
    const currency = typeof setting === 'string' ? setting : 'EUR';
    const guessed = tournaments.rows.filter((t) => 'currency' in t && !/^[A-Z]{3}$/.test(String(t.currency)));
    for (const tournament of guessed) {
        tournament.currency = currency;
        tournament.entry_fee = results.rows.find((r) => r.tournament_id === tournament.id)?.entry_fee;
        tournament.structure_id = null;
        tournament.structure_name = null;
    }

    const rows = validateDump({
        players: players.rows,
        structures: structures.rows,
        tournaments: tournaments.rows,
        tournamentResults: results.rows,
        settings: settings.rows,
    });

    const lost = (
        [
            ['recovery.lostPlayers', players],
            ['recovery.lostTournaments', tournaments],
            ['recovery.lostResults', results],
            ['recovery.lostStructures', structures],
        ] satisfies [TextKey, Table][]
    )
        .filter(([, table]) => table.lost > 0)
        .map(([key, table]) => text(key, { n: table.lost }));
    if (settings.lost) lost.push(text('recovery.lostSettings'));
    const names = (list: Row[]) => shortList(list.map((t) => String(t.name)));
    // validateDump() archives a running tournament that cannot be read.
    const stopped = tournaments.rows.filter(
        (t, i) => t.status === 'running' && rows.tournaments[i]?.status !== 'running',
    );

    const missing: string[] = [];
    if (lost.length > 0) missing.push(text('recovery.lost', { list: lost.join(', ') }));
    if (stopped.length > 0) missing.push(text('recovery.stopped', { names: names(stopped) }));
    if (guessed.length > 0) missing.push(text('recovery.guessed', { currency, names: names(guessed) }));
    return { rows, missing };
}

const hasTable = (db: Database.Database, table: string) =>
    db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table) !== undefined;

// Runs `read`, or returns undefined when it comes across damage.
function attempt<T>(read: () => T): { value: T } | undefined {
    try {
        return { value: read() };
    } catch (e) {
        if (!damageIn(e)) throw e;
        return undefined;
    }
}

const readRow = (db: Database.Database, table: string, id: number, columns = '*') =>
    db.prepare<[number], Row>(`SELECT ${columns} FROM ${table} WHERE id = ?`).get(id);

// All rows, or if that is not possible, each one that can be read. `readDamaged` can save a part
// of a row, and throws when it cannot. `lost` can be too high: an id in a damaged page may have
// been deleted before.
function readTable(db: Database.Database, table: string, readDamaged?: (id: number) => Row | undefined): Table {
    if (!hasTable(db, table)) return { rows: [], lost: 0 }; // a very old database
    const all = attempt(() => db.prepare<[], Row>(`SELECT * FROM ${table}`).all());
    if (all) return { rows: all.value, lost: 0 };

    const lastId = db.prepare<[string], number>('SELECT seq FROM sqlite_sequence WHERE name = ?').pluck().get(table);
    if (!lastId || lastId > 1_000_000) throw new Error(`The number of rows in ${table} is damaged`);
    const rows: Row[] = [];
    let lost = 0;
    for (let id = 1; id <= lastId; id++) {
        const read = attempt(() => readRow(db, table, id)) ?? (readDamaged && attempt(() => readDamaged(id)));
        if (!read) lost++;
        else if (read.value) rows.push(read.value);
    }
    return { rows, lost };
}

// A tournament of which only some columns can be read. The others are null.
function readTournament(db: Database.Database, id: number): Row | undefined {
    const row = readRow(db, 'Tournaments', id, 'id, name, status');
    if (!row) return undefined;
    const columns = db.prepare<[], string>("SELECT name FROM pragma_table_info('Tournaments')").pluck().all();
    for (const column of columns) {
        Object.assign(row, attempt(() => readRow(db, 'Tournaments', id, column))?.value ?? { [column]: null });
    }
    return row;
}

// These have no numbers to look them up by, and are few.
function readSettings(db: Database.Database): Table {
    if (!hasTable(db, 'Settings')) return { rows: [], lost: 0 };
    const all = attempt(() => db.prepare<[], Row>('SELECT * FROM Settings').all());
    return all ? { rows: all.value, lost: 0 } : { rows: [], lost: 1 };
}

// Results and tournaments refer to their players, so nobody in them may be missing. The states
// have copies of most, without the email address; the others become deleted players, whose
// places stay. Returns how many it found in the states.
function addLostPlayers(players: Row[], tournaments: Row[], results: Row[]): number {
    const known = new Set(players.map((p) => p.id));
    let found = 0;
    const add = (player: Row) => {
        if (typeof player.id !== 'number' || known.has(player.id)) return false;
        known.add(player.id);
        players.push(player);
        return true;
    };
    for (const { state } of tournaments.toReversed()) {
        for (const player of statePlayers(parseState(typeof state === 'string' ? state : null) ?? {})) {
            if (add(player)) found++;
        }
    }
    for (const { player_id } of results) add({ id: player_id, is_deleted: 1 });
    return found;
}
