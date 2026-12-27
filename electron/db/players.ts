import { getDB } from './connection';
import { deleteMedia } from '../media';
import type { PlayerHistoryRow, PlayerProfileData, PlayerRecord } from '../../shared/types';
import { editStates, parseState, removePlayer, statePlayers } from './saved-state';

export interface PlayerInput {
    name: string;
    nickname?: string;
    email?: string;
    // Undefined keeps the current photo, null removes it.
    photo_path?: string | null;
}

const toRow = (player: PlayerInput, currentPhoto: string | null) => ({
    name: player.name,
    nickname: player.nickname || null,
    email: player.email || null,
    photo_path: player.photo_path === undefined ? currentPhoto : player.photo_path,
});

export function getPlayers(): PlayerRecord[] {
    return getDB()
        .prepare<[], PlayerRecord>(
            'SELECT id, name, nickname, email, photo_path FROM Players WHERE is_deleted = 0 ORDER BY id',
        )
        .all();
}

export function addPlayer(player: PlayerInput): number {
    const { lastInsertRowid } = getDB()
        .prepare(
            'INSERT INTO Players (name, nickname, email, photo_path) VALUES (@name, @nickname, @email, @photo_path)',
        )
        .run(toRow(player, null));
    return Number(lastInsertRowid);
}

function getPhotoPath(id: number): string | null {
    return (
        getDB().prepare<[number], { photo_path: string | null }>('SELECT photo_path FROM Players WHERE id = ?').get(id)
            ?.photo_path ?? null
    );
}

// Returns false when the player does not exist or was deleted: writing to a deleted row
// would bring personal data back on a player that no list shows.
export function updatePlayer(id: number, player: PlayerInput): boolean {
    const db = getDB();
    const previousPhoto = getPhotoPath(id);
    const row = toRow(player, previousPhoto);
    const updated = db.transaction(() => {
        const { changes } = db
            .prepare(
                `UPDATE Players
                 SET name = @name, nickname = @nickname, email = @email, photo_path = @photo_path
                 WHERE id = @id AND is_deleted = 0`,
            )
            .run({ id, ...row });
        if (changes === 0) return false;
        // Running tournaments that are not loaded keep their own copy of each player, and
        // would come back with the old name and a photo that no longer exists. (The loaded
        // one is updated in memory, see TournamentManager.updatePlayerInfo.)
        editStates(db, 'running', (state) => {
            for (const copy of statePlayers(state)) {
                if (copy.id !== id) continue;
                copy.name = row.name;
                copy.nickname = row.nickname ?? undefined;
                copy.photo_path = row.photo_path ?? undefined;
            }
        });
        return true;
    })();
    if (updated && previousPhoto !== row.photo_path) deleteMedia(previousPhoto);
    return updated;
}

// Names of the running tournaments a player takes part in, still playing or
// eliminated. Deleting them would remove their place and move everyone below up,
// prizes included.
export function getRunningTournamentsWithPlayer(playerId: number): string[] {
    return getDB()
        .prepare<[], { name: string; state: string | null }>(
            "SELECT name, state FROM Tournaments WHERE status = 'running' ORDER BY id",
        )
        .all()
        .filter((row) => {
            const state = parseState(row.state);
            return !!state && statePlayers(state).some((p) => p.id === playerId);
        })
        .map((row) => row.name);
}

// Soft delete: the row stays, so that past results remain linked to it, but all personal
// information goes, including the copies inside saved tournament states and the photo.
// `name` is blanked because the column is NOT NULL; `is_deleted` is what counts, and
// history shows "???".
export function deletePlayer(id: number) {
    const db = getDB();
    const photo = getPhotoPath(id);
    // In one transaction: a crash in between would hide the player with no way to finish
    // erasing them.
    db.transaction(() => {
        db.prepare(
            `UPDATE Players
             SET is_deleted = 1, name = '', nickname = NULL, email = NULL, photo_path = NULL
             WHERE id = ?`,
        ).run(id);
        editStates(db, 'all', (state) => removePlayer(state, id));
    })();
    deleteMedia(photo);
}

export function getPlayerProfile(id: number): PlayerProfileData | null {
    const db = getDB();
    // A deleted player has no profile: editing it would bring personal data back.
    const player = db
        .prepare<[number], PlayerRecord>(
            'SELECT id, name, nickname, email, photo_path FROM Players WHERE id = ? AND is_deleted = 0',
        )
        .get(id);
    if (!player) return null;

    const stats = db
        .prepare<[number], PlayerProfileData['stats']>(
            `SELECT
                 COUNT(*) AS tournaments,
                 COALESCE(SUM(playtime_sec), 0) AS total_playtime,
                 MIN(place) AS best_place,
                 COALESCE(SUM(place = 1), 0) AS wins,
                 COALESCE(SUM(prize > 0), 0) AS cashes
             FROM TournamentResults WHERE player_id = ?`,
        )
        .get(id)!; // an aggregate without GROUP BY always returns a row

    const history = db
        .prepare<[number], PlayerHistoryRow>(
            `SELECT r.tournament_id, t.name, t.start_date, r.place, r.playtime_sec, r.prize, r.entry_fee, r.extra_paid, t.currency
             FROM TournamentResults r
             JOIN Tournaments t ON t.id = r.tournament_id
             WHERE r.player_id = ?
             ORDER BY t.start_date DESC`,
        )
        .all(id);

    // Every tournament keeps the currency it was played in, so amounts can only be added
    // up per currency.
    const earnings_by_currency = db
        .prepare<[number], { currency: string; total: number }>(
            `SELECT t.currency, COALESCE(SUM(r.prize - r.entry_fee - r.extra_paid), 0) AS total
             FROM TournamentResults r
             JOIN Tournaments t ON t.id = r.tournament_id
             WHERE r.player_id = ?
             GROUP BY t.currency
             ORDER BY COUNT(*) DESC, t.currency ASC`,
        )
        .all(id);

    return { player, stats, history, earnings_by_currency };
}
