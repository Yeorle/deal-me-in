import type { Database } from 'better-sqlite3';

// The parts of a saved tournament state (the `state` JSON column) that the database
// layer looks into. The tournament engine owns the format; rows can come from any
// earlier version, so everything is optional.
type SavedPlayer = Record<string, unknown>;

export interface SavedState {
    tables?: { seats?: { player: SavedPlayer | null }[] }[];
    unassignedPlayers?: SavedPlayer[];
    bustedPlayers?: SavedPlayer[];
    enteredAt?: Record<string, number>;
    bustElapsed?: Record<string, number>;
    bustNumber?: Record<string, number>;
    purchases?: { playerId?: unknown }[];
    playersRemaining?: number;
}

const list = <T>(value: T[] | undefined): T[] => (Array.isArray(value) ? value : []);
const seatsOf = (state: SavedState) =>
    list(state.tables)
        .flatMap((t) => list(t?.seats))
        .filter((s) => !!s);

// Every player object in the state. They may be edited in place. A damaged state must not
// stop the app from opening, so parts of the wrong shape count as empty.
export function statePlayers(state: SavedState): SavedPlayer[] {
    return [
        ...seatsOf(state).map((s) => s.player),
        ...list(state.unassignedPlayers),
        ...list(state.bustedPlayers),
    ].filter((p): p is SavedPlayer => !!p && typeof p === 'object' && !Array.isArray(p));
}

// Early versions stored email addresses in the state, from where they would get into every
// backup.
export function removeEmails(db: Database) {
    editStates(db, 'all', (state) => {
        for (const player of statePlayers(state)) delete player.email;
    });
}

export function parseState(json: string | null): SavedState | null {
    try {
        const state: unknown = JSON.parse(json ?? 'null');
        return state && typeof state === 'object' && !Array.isArray(state) ? state : null;
    } catch {
        return null;
    }
}

// Takes a player out of the state, as if they had never entered.
export function removePlayer(state: SavedState, id: number) {
    const others = (players: SavedPlayer[]) => players.filter((p) => p?.id !== id);
    let wasPlaying = false;
    for (const seat of seatsOf(state)) {
        if (seat.player?.id !== id) continue;
        seat.player = null;
        wasPlaying = true;
    }
    if (Array.isArray(state.unassignedPlayers)) {
        const waiting = others(state.unassignedPlayers);
        wasPlaying ||= waiting.length < state.unassignedPlayers.length;
        state.unassignedPlayers = waiting;
    }
    if (Array.isArray(state.bustedPlayers)) state.bustedPlayers = others(state.bustedPlayers);
    if (Array.isArray(state.purchases)) state.purchases = state.purchases.filter((p) => p?.playerId !== id);
    delete state.enteredAt?.[id];
    delete state.bustElapsed?.[id];
    delete state.bustNumber?.[id];
    // Eliminated players are not counted as remaining.
    if (wasPlaying && typeof state.playersRemaining === 'number') {
        state.playersRemaining = Math.max(0, state.playersRemaining - 1);
    }
}

// Runs `edit` on the state of every tournament (or only the running ones) and stores
// those it changed. Unreadable states are left alone: they cannot be opened anyway.
export function editStates(db: Database, which: 'all' | 'running', edit: (state: SavedState) => void) {
    const rows = db
        .prepare<[], { id: number; state: string | null }>(
            `SELECT id, state FROM Tournaments ${which === 'running' ? "WHERE status = 'running'" : ''}`,
        )
        .all();
    const update = db.prepare('UPDATE Tournaments SET state = ? WHERE id = ?');
    for (const { id, state: before } of rows) {
        const state = parseState(before);
        if (!state) continue;
        edit(state);
        const after = JSON.stringify(state);
        if (after !== before) update.run(after, id);
    }
}
