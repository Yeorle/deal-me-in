import type { Player, StandingRow } from '../../shared/types';
import { extraPaid } from './money';
import { survivors, type Tournament } from './state';

// Takes a player out of the tournament as of now. Returns false if they are not playing.
export function eliminate(t: Tournament, playerId: number): boolean {
    const player = survivors(t).find((p) => p.id === playerId);
    if (!player) return false;

    for (const seat of t.tables.flatMap((table) => table.seats)) {
        if (seat.player?.id === playerId) seat.player = null;
    }
    t.unassignedPlayers = t.unassignedPlayers.filter((p) => p.id !== playerId);

    // A record that is still there means that bringing them back was a mistake (see
    // Tournament.bustNumber): put them back exactly where they were.
    if (!(playerId in t.bustNumber)) {
        t.bustNumber[playerId] = Math.max(0, ...Object.values(t.bustNumber)) + 1;
        t.bustElapsed[playerId] = t.elapsedTime;
    }
    t.bustedPlayers = [...t.bustedPlayers, player].sort((a, b) => t.bustNumber[a.id]! - t.bustNumber[b.id]!);
    return true;
}

// Brings an eliminated player back, waiting for a seat. Returns false if they are not out.
export function bringBack(t: Tournament, playerId: number): boolean {
    const player = t.bustedPlayers.find((p) => p.id === playerId);
    if (!player) return false;
    t.bustedPlayers = t.bustedPlayers.filter((p) => p !== player);
    t.unassignedPlayers.push(player);
    return true;
}

// The player is really back in play: their next elimination is a new one.
export function forgetElimination(t: Tournament, playerId: number) {
    delete t.bustElapsed[playerId];
    delete t.bustNumber[playerId];
}

// Everyone in finishing order, with their prize. Survivors come first, by seating;
// eliminated players follow, last one out first. The operator can correct the order within
// each group: players they leave out keep their relative order after the others, so nobody
// is ever dropped. This is the only place that assigns places and prizes.
export function rankPlayers(t: Tournament, survivorIds: number[] = [], eliminatedIds: number[] = []): StandingRow[] {
    const inOrder = (players: Player[], ids: number[]) => {
        const rank = (p: Player) => (ids.includes(p.id) ? ids.indexOf(p.id) : ids.length);
        return players.toSorted((a, b) => rank(a) - rank(b)); // stable
    };
    const stillIn = inOrder(survivors(t), survivorIds);
    const out = inOrder(t.bustedPlayers.toReversed(), eliminatedIds);

    return [...stillIn, ...out].map((player, i) => {
        const place = i + 1;
        const isSurvivor = i < stillIn.length;
        const leftAt = isSurvivor ? t.elapsedTime : (t.bustElapsed[player.id] ?? t.elapsedTime);
        return {
            place,
            playerId: player.id,
            name: player.name,
            photoPath: player.photo_path ?? null,
            playtimeSec: Math.max(0, leftAt - (t.enteredAt[player.id] ?? 0)),
            paid: t.entryFee + extraPaid(t, player.id),
            prize: t.prizes.find((p) => p.place === place)?.amount ?? 0,
            isSurvivor,
        };
    });
}
