import type { Database } from 'better-sqlite3';

// The parts of a saved tournament state (the `state` JSON column) that the database
// layer looks into. The tournament engine owns the format; rows can come from any
// earlier version, so everything is optional.
type SavedPlayer = Record<string, unknown>;

export interface SavedState {
    tables?: { seats?: { player: SavedPlayer | null }[] }[];
    unassignedPlayers?: SavedPlayer[];
    bustedPlayers?: SavedPlayer[];
    bustElapsed?: Record<string, number>;
    bustNumber?: Record<string, number>;
    playersRemaining?: number;
}

// Every player object in the state. They may be edited in place.
export function statePlayers(state: SavedState): SavedPlayer[] {
    return [
        ...(state.tables ?? []).flatMap((t) => (t.seats ?? []).map((s) => s.player)),
        ...(state.unassignedPlayers ?? []),
        ...(state.bustedPlayers ?? []),
    ].filter((p): p is SavedPlayer => !!p && typeof p === 'object' && !Array.isArray(p));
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
    const others = (players: SavedPlayer[] = []) => players.filter((p) => p?.id !== id);
    let wasPlaying = false;
    for (const seat of (state.tables ?? []).flatMap((t) => t.seats ?? [])) {
        if (seat.player?.id !== id) continue;
        seat.player = null;
        wasPlaying = true;
    }
    if (state.unassignedPlayers) {
        const waiting = others(state.unassignedPlayers);
        wasPlaying ||= waiting.length < state.unassignedPlayers.length;
        state.unassignedPlayers = waiting;
    }
    if (state.bustedPlayers) state.bustedPlayers = others(state.bustedPlayers);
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
