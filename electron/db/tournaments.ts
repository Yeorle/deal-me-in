import { getDB } from './connection';
import { setSetting } from './settings';
import type {
    ArchivedTournament,
    RunningTournament,
    TournamentResultRow,
    TournamentResultsData,
} from '../../shared/types';

export interface TournamentMeta {
    entryFee: number;
    currency: string;
    structureId: number | null;
    structureName: string | null;
}

export function createTournament(name: string, state: object, meta: TournamentMeta): number {
    const { lastInsertRowid } = getDB()
        .prepare(
            `INSERT INTO Tournaments (name, start_date, status, state, entry_fee, currency, structure_id, structure_name)
             VALUES (@name, datetime('now', 'localtime'), 'running', @state, @entry_fee, @currency, @structure_id, @structure_name)`,
        )
        .run({
            name,
            state: JSON.stringify(state),
            entry_fee: meta.entryFee,
            currency: meta.currency,
            structure_id: meta.structureId,
            structure_name: meta.structureName,
        });
    return Number(lastInsertRowid);
}

export interface TournamentRow {
    id: number;
    name: string;
    status: string;
    state: string | null;
    entry_fee: number;
    currency: string;
    structure_id: number | null;
    structure_name: string | null;
}

const ROW_COLUMNS = 'id, name, status, state, entry_fee, currency, structure_id, structure_name';

const ACTIVE_TOURNAMENT_KEY = 'activeTournamentId';

export function setActiveTournament(id: number) {
    setSetting(ACTIVE_TOURNAMENT_KEY, String(id));
}

// The running tournament to open at startup: the one last in use, or else the
// newest one.
export function getRunningTournament(): TournamentRow | undefined {
    return getDB()
        .prepare<[string], TournamentRow>(
            `SELECT ${ROW_COLUMNS} FROM Tournaments
             WHERE status = 'running'
             ORDER BY CAST(id AS TEXT) = (SELECT value FROM Settings WHERE key = ?) DESC, id DESC
             LIMIT 1`,
        )
        .get(ACTIVE_TOURNAMENT_KEY);
}

export function getRunningTournaments(): RunningTournament[] {
    return getDB()
        .prepare<[], RunningTournament>(
            "SELECT id, name, start_date FROM Tournaments WHERE status = 'running' ORDER BY id DESC",
        )
        .all();
}

export function getTournamentById(id: number): TournamentRow | undefined {
    return getDB().prepare<[number], TournamentRow>(`SELECT ${ROW_COLUMNS} FROM Tournaments WHERE id = ?`).get(id);
}

export function archiveTournament(id: number) {
    getDB()
        .prepare("UPDATE Tournaments SET status = 'archived', end_date = datetime('now', 'localtime') WHERE id = ?")
        .run(id);
}

export function updateTournamentState(id: number, state: object) {
    getDB().prepare('UPDATE Tournaments SET state = ? WHERE id = ?').run(JSON.stringify(state), id);
}

export function getArchivedTournaments(): ArchivedTournament[] {
    return getDB()
        .prepare<[], ArchivedTournament>(
            `
        SELECT
          t.id, t.name, t.start_date, t.end_date, t.structure_name, t.entry_fee, t.currency,
          (SELECT COUNT(*) FROM TournamentResults r WHERE r.tournament_id = t.id) AS player_count,
          (SELECT COALESCE(SUM(r.prize), 0) FROM TournamentResults r WHERE r.tournament_id = t.id) AS prize_pool,
          (SELECT p.name FROM TournamentResults r
             JOIN Players p ON p.id = r.player_id
             WHERE r.tournament_id = t.id AND r.place = 1 LIMIT 1) AS winner_name
        FROM Tournaments t
        WHERE t.status = 'archived'
        ORDER BY t.end_date DESC
    `,
        )
        .all();
}

// Returns false for a running tournament: it must be ended first. Deleting its row would
// leave the engine saving into nothing.
export function deleteTournament(id: number): boolean {
    return getDB().prepare("DELETE FROM Tournaments WHERE id = ? AND status = 'archived'").run(id).changes > 0;
}

export interface TournamentResultInput {
    player_id: number;
    place: number;
    playtime_sec: number;
    prize: number;
    entry_fee: number;
    rebuys: number;
    add_ons: number;
    extra_paid: number;
}

// Atomically write final results AND archive the tournament. Doing these as
// two separate writes would leave a 'running' row with result rows behind if
// the process crashed in between — the app would resume a finished tournament
// on the next launch. Replaces any pre-existing results (idempotent re-finalize).
export function finalizeTournament(tournamentId: number, results: TournamentResultInput[]) {
    const db = getDB();
    const insert = db.prepare(
        `INSERT INTO TournamentResults (tournament_id, player_id, place, playtime_sec, prize, entry_fee, rebuys, add_ons, extra_paid)
         VALUES (@tournament_id, @player_id, @place, @playtime_sec, @prize, @entry_fee, @rebuys, @add_ons, @extra_paid)`,
    );
    db.transaction(() => {
        db.prepare('DELETE FROM TournamentResults WHERE tournament_id = ?').run(tournamentId);
        for (const result of results) insert.run({ tournament_id: tournamentId, ...result });
        archiveTournament(tournamentId);
    })();
}

export function getTournamentResults(id: number): TournamentResultsData | null {
    const db = getDB();
    const tournament = db
        .prepare<[number], TournamentResultsData['tournament']>(
            `SELECT id, name, start_date, end_date, entry_fee, currency, structure_name
             FROM Tournaments WHERE id = ?`,
        )
        .get(id);
    if (!tournament) return null;

    // Deleted players stay in the results, so do not filter on is_deleted.
    const results = db
        .prepare<[number], TournamentResultRow>(
            `SELECT r.place, r.player_id, r.playtime_sec, r.prize, r.entry_fee,
                    r.rebuys, r.add_ons, r.extra_paid,
                    p.name, p.nickname, p.photo_path, p.is_deleted
             FROM TournamentResults r
             JOIN Players p ON p.id = r.player_id
             WHERE r.tournament_id = ?
             ORDER BY r.place ASC`,
        )
        .all(id);

    return { tournament, results };
}
