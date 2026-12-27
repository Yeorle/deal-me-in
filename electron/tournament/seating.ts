import type { Player, Seat, SeatLocation, SeatMove, SeatMoveReason, Table } from '../../shared/types';
import { forgetElimination } from './standings';
import type { Tournament } from './state';

// Every function here returns who moved where, for the operator to announce.

// Unbiased Fisher–Yates shuffle. Used for every draw.
export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [result[i], result[j]] = [result[j]!, result[i]!];
    }
    return result;
}

const WAITING: SeatLocation = { kind: 'unassigned' };

const locationOf = (table: Table, seat: Seat): SeatLocation => ({
    kind: 'seat',
    tableNumber: table.tableNumber,
    seatNumber: seat.seatNumber,
});

const countPlayers = (table: Table) => table.seats.filter((s) => s.player).length;
const findFreeSeat = (table: Table) => table.seats.find((s) => !s.player);
const countFreeSeats = (tables: Table[]) => tables.reduce((n, t) => n + t.seats.length - countPlayers(t), 0);

const newTable = (tableNumber: number, size: number): Table => ({
    tableNumber,
    seats: Array.from({ length: size }, (_, i) => ({ seatNumber: i + 1, player: null })),
});

function sitDown(
    t: Tournament,
    player: Player,
    table: Table,
    seat: Seat,
    from: SeatLocation,
    reason: SeatMoveReason,
): SeatMove {
    seat.player = player;
    forgetElimination(t, player.id);
    return { playerName: player.name, from, to: locationOf(table, seat), reason };
}

// Draws a seat for everyone who is waiting.
export function seatEveryone(t: Tournament): SeatMove[] {
    const waiting = shuffle(t.unassignedPlayers);
    if (waiting.length === 0) return [];

    if (t.tables.length === 0) {
        // At least enough tables for everyone, and never more tables than players.
        const wanted = Math.max(Math.ceil(waiting.length / t.playersPerTable), Math.trunc(t.tableCount));
        const count = Math.min(wanted, waiting.length);
        t.tables = Array.from({ length: count }, (_, i) => newTable(i + 1, t.playersPerTable));
    } else {
        openTablesForWaiting(t);
    }

    t.unassignedPlayers = [];
    const moves: SeatMove[] = [];
    for (const player of waiting) {
        // The emptiest table first, so the tables stay even.
        const table = t.tables.filter(findFreeSeat).sort((a, b) => countPlayers(a) - countPlayers(b))[0];
        const seat = table && findFreeSeat(table);
        if (seat) moves.push(sitDown(t, player, table, seat, WAITING, 'random'));
        else t.unassignedPlayers.push(player);
    }
    // Table by table, the way it is read out.
    return moves.sort((a, b) => orderOf(a.to) - orderOf(b.to));
}

const orderOf = (l: SeatLocation) => (l.kind === 'seat' ? l.tableNumber * 1000 + l.seatNumber : 0);

// Who sits somewhere else after an undo. Someone who is back in their seat only counts when
// others have to move as well.
export function movesBetween(before: Tournament, after: Tournament): SeatMove[] {
    const from = locations(before);
    const moves: SeatMove[] = [...locations(after)].map(([id, { name, location }]) => ({
        playerName: name,
        from: from.get(id)?.location ?? WAITING,
        to: location,
        reason: 'undo',
    }));
    const changed = moves.filter((m) => orderOf(m.from) !== orderOf(m.to));
    return changed.some((m) => m.from.kind === 'seat') ? changed.sort((a, b) => orderOf(a.to) - orderOf(b.to)) : [];
}

// Where everyone still in is, by player id.
function locations(t: Tournament): Map<number, { name: string; location: SeatLocation }> {
    const seated = t.tables.flatMap((table) =>
        table.seats.flatMap((seat) =>
            seat.player ? [{ player: seat.player, location: locationOf(table, seat) }] : [],
        ),
    );
    const waiting = t.unassignedPlayers.map((player) => ({ player, location: WAITING }));
    return new Map([...seated, ...waiting].map(({ player, location }) => [player.id, { name: player.name, location }]));
}

// Puts a player on a chosen free seat, from another one or from waiting. Does nothing if that
// is not possible.
export function seatAt(t: Tournament, playerId: number, tableNumber: number, seatNumber: number): SeatMove[] {
    const table = t.tables.find((x) => x.tableNumber === tableNumber);
    const seat = table?.seats.find((s) => s.seatNumber === seatNumber);
    if (!table || !seat || seat.player) return [];

    const player = t.unassignedPlayers.find((p) => p.id === playerId);
    if (player) {
        t.unassignedPlayers = t.unassignedPlayers.filter((p) => p !== player);
        return [sitDown(t, player, table, seat, WAITING, 'manual')];
    }
    for (const fromTable of t.tables) {
        const from = fromTable.seats.find((s) => s.player?.id === playerId);
        if (!from?.player) continue;
        const move = sitDown(t, from.player, table, seat, locationOf(fromTable, from), 'manual');
        from.player = null;
        return [move];
    }
    return [];
}

// Makes sure that everyone who is waiting could sit down. Otherwise bringing a player
// back into a full room would block the tournament.
export function openTablesForWaiting(t: Tournament) {
    while (t.tables.length > 0 && countFreeSeats(t.tables) < t.unassignedPlayers.length) {
        t.tables.push(newTable(Math.max(...t.tables.map((x) => x.tableNumber)) + 1, t.playersPerTable));
    }
}

export const emptyTables = (t: Tournament) => t.tables.filter((table) => countPlayers(table) === 0);

// Undoes openTablesForWaiting(): a table that was opened for a player who came back goes
// away again once there is another seat for them, or they are out after all.
export function closeIfUnneeded(t: Tournament, candidates: Table[]) {
    for (const table of candidates.toReversed()) {
        const others = t.tables.filter((x) => x !== table);
        if (others.length > 0 && countFreeSeats(others) >= t.unassignedPlayers.length) t.tables = others;
    }
}

// Applies the options the operator chose, after someone went out or sat down: redraw the
// final table, or else close tables, or else even them out.
export function tidyTables(t: Tournament): SeatMove[] {
    if (t.tables.length < 2) return [];
    // People waiting for a seat count: never take away seats that they need.
    const playing = t.tables.reduce((n, table) => n + countPlayers(table), 0) + t.unassignedPlayers.length;

    if (t.shuffleFinalTable && playing > 0 && playing <= t.playersPerTable) return drawFinalTable(t);

    // Real seat counts: saved tournaments can have tables of different sizes.
    const seatsWithoutLastTable = t.tables.slice(0, -1).reduce((n, table) => n + table.seats.length, 0);
    if (t.autoMerge && playing <= seatsWithoutLastTable) {
        const moves = closeLastTable(t);
        return [...moves, ...tidyTables(t)]; // maybe another one can go, or they are uneven now
    }

    return t.autoBalance ? evenOutTables(t) : [];
}

function drawFinalTable(t: Tournament): SeatMove[] {
    const everyone = [
        ...t.tables.flatMap((table) =>
            table.seats.flatMap((seat) => (seat.player ? { player: seat.player, from: locationOf(table, seat) } : [])),
        ),
        ...t.unassignedPlayers.map((player) => ({ player, from: WAITING })),
    ];
    const table = newTable(1, t.playersPerTable);
    t.tables = [table];
    t.unassignedPlayers = [];
    return shuffle(everyone).map(({ player, from }, i) =>
        sitDown(t, player, table, table.seats[i]!, from, 'final-table'),
    );
}

function closeLastTable(t: Tournament): SeatMove[] {
    const closed = t.tables.pop()!;
    const moves: SeatMove[] = [];
    for (const from of closed.seats) {
        if (!from.player) continue;
        const table = t.tables.find(findFreeSeat);
        const seat = table && findFreeSeat(table);
        if (seat) moves.push(sitDown(t, from.player, table, seat, locationOf(closed, from), 'merge'));
        else t.unassignedPlayers.push(from.player); // cannot happen: the seats were counted
    }
    return moves;
}

// Moves one player at a time from the fullest table until no two tables differ by more
// than one. Who moves is drawn: always taking the lowest seat would pick on the same
// people all night.
function evenOutTables(t: Tournament): SeatMove[] {
    const moves: SeatMove[] = [];
    for (;;) {
        const byCount = t.tables.toSorted((a, b) => countPlayers(a) - countPlayers(b));
        const fullest = byCount.at(-1)!;
        // The emptiest table can be full if it is a small one, so look further. A
        // difference of one is even, and moving anyone then would go on forever.
        const target = byCount.find((x) => findFreeSeat(x) && countPlayers(fullest) - countPlayers(x) >= 2);
        const [from] = shuffle(fullest.seats.filter((s) => s.player));
        const seat = target && findFreeSeat(target);
        if (!seat || !from?.player) return moves;
        moves.push(sitDown(t, from.player, target, seat, locationOf(fullest, from), 'balance'));
        from.player = null;
    }
}
