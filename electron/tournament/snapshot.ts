import type { Level, Offer, Player, Prize, Purchase, Table } from '../../shared/types';
import type { TournamentRow } from '../db';
import { emptyTournament, survivors, toPlayer, validTableSize, type Tournament } from './state';

// What is stored in the `state` column of a running tournament.
export function toSnapshot(t: Tournament): object {
    // The name has its own column. The count could be derived, but the database layer
    // (removePlayer) and earlier versions of the app use it.
    return { ...t, name: undefined, playersRemaining: survivors(t).length };
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
const objects = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isObject) : []);
const number = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const boolean = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const level = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : null);
const string = (v: unknown) => (typeof v === 'string' ? v : undefined);

const readLevel = (v: Json): Level => ({
    smallBlind: number(v.smallBlind, 0),
    bigBlind: number(v.bigBlind, 0),
    ante: typeof v.ante === 'number' ? v.ante : undefined,
    duration: number(v.duration, 0),
    isBreak: !!v.isBreak,
});

function readPlayer(v: unknown): Player | null {
    if (!isObject(v) || typeof v.id !== 'number' || typeof v.name !== 'string') return null;
    return toPlayer({ id: v.id, name: v.name, nickname: string(v.nickname), photo_path: string(v.photo_path) });
}

const readPlayers = (v: unknown): Player[] => objects(v).flatMap((p) => readPlayer(p) ?? []);

const readTable = (v: Json, i: number): Table => ({
    tableNumber: number(v.tableNumber, i + 1),
    seats: objects(v.seats).map((s, j) => ({ seatNumber: number(s.seatNumber, j + 1), player: readPlayer(s.player) })),
});

// More would make a list of that many fields.
const MAX_PLACE = 1000;

const readPrizes = (v: unknown): Prize[] =>
    objects(v)
        .map((p) => ({ place: number(p.place, 0), amount: number(p.amount, 0) }))
        .filter((p) => Number.isInteger(p.place) && p.place > 0 && p.place <= MAX_PLACE);

const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

const readOffer = (v: unknown): Offer | null =>
    isObject(v) && isAmount(v.price) && isAmount(v.chips)
        ? { price: v.price, chips: v.chips, lastLevel: level(v.lastLevel) }
        : null;

const readPurchases = (v: unknown): Purchase[] =>
    objects(v).flatMap(({ playerId, kind, price, chips }) =>
        typeof playerId === 'number' && (kind === 'rebuy' || kind === 'addOn') && isAmount(price) && isAmount(chips)
            ? { playerId, kind, price, chips }
            : [],
    );

function readNumbersById(v: unknown): Record<number, number> {
    const entries = isObject(v) ? Object.entries(v) : [];
    return Object.fromEntries(
        entries.filter((e): e is [string, number] => Number.isFinite(Number(e[0])) && Number.isFinite(e[1])),
    );
}

// Rebuilds a tournament from its database row. The row can come from any earlier version
// or from an imported backup, so every value is checked and replaced by a default if it is
// missing or of the wrong type: one bad value must not stop the evening. Returns null when
// the state is not readable at all.
export function readSnapshot(row: TournamentRow): Tournament | null {
    let state: unknown;
    try {
        state = JSON.parse(row.state ?? 'null');
    } catch (e) {
        console.error('Failed to parse saved tournament state', e);
        return null;
    }
    if (!isObject(state)) {
        console.error('Saved tournament state is not an object');
        return null;
    }

    const defaults = emptyTournament();
    const levels = objects(state.levels).map(readLevel);
    const lastLevel = Math.max(0, levels.length - 1);
    const currentLevelIndex = Math.min(Math.max(Math.trunc(number(state.currentLevelIndex, 0)), 0), lastLevel);

    const bustedPlayers = readPlayers(state.bustedPlayers);
    let bustNumber = readNumbersById(state.bustNumber);
    // Saved before the numbers existed: the list is in elimination order.
    if (bustedPlayers.some((p) => !(p.id in bustNumber))) {
        bustNumber = Object.fromEntries(bustedPlayers.map((p, i) => [p.id, i + 1]));
    }

    return {
        name: row.name,
        levels,
        currentLevelIndex,
        timeLeftInLevel: number(state.timeLeftInLevel, levels[currentLevelIndex]?.duration ?? 0),
        elapsedTime: number(state.elapsedTime, 0),
        tables: objects(state.tables).map(readTable),
        unassignedPlayers: readPlayers(state.unassignedPlayers),
        bustedPlayers,
        enteredAt: readNumbersById(state.enteredAt),
        bustElapsed: readNumbersById(state.bustElapsed),
        bustNumber,
        totalEntries: number(state.totalEntries, 0),
        lastEntryLevel: level(state.lastEntryLevel),
        rebuy: readOffer(state.rebuy),
        addOn: readOffer(state.addOn),
        purchases: readPurchases(state.purchases),
        playersPerTable: validTableSize(state.playersPerTable),
        tableCount: number(state.tableCount, defaults.tableCount),
        autoBalance: boolean(state.autoBalance, defaults.autoBalance),
        autoMerge: boolean(state.autoMerge, defaults.autoMerge),
        shuffleFinalTable: boolean(state.shuffleFinalTable, defaults.shuffleFinalTable),
        startingChips: number(state.startingChips, 0),
        prizes: readPrizes(state.prizes),
        // Older states lack these two; the row has always had them.
        entryFee: number(state.entryFee, number(row.entry_fee, 0)),
        currency: string(state.currency) ?? row.currency ?? '',
    };
}
