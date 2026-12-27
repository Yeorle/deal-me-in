import type { Level, Player, Prize, Table } from '../../shared/types';

// Everything there is to know about a tournament, as plain data. The modules in this
// folder contain the rules and change it in place; manager.ts saves and shows it.
export interface Tournament {
    name: string;
    levels: Level[]; // durations in seconds
    currentLevelIndex: number;
    timeLeftInLevel: number;
    elapsedTime: number; // seconds the clock has been running

    // Every player who entered is in exactly one of these places.
    tables: Table[];
    unassignedPlayers: Player[]; // waiting for a seat
    bustedPlayers: Player[]; // in the order they went out

    // The elapsed time when a player entered late, by player id. Nobody else is in here.
    enteredAt: Record<number, number>;

    // How each player went out, by player id: the elapsed time, and a number that increases with every elimination. Bringing a player back keeps
    // both until they are seated again, so that a mistake can be corrected by busting
    // them again: they get their own place and playtime back.
    bustElapsed: Record<number, number>;
    bustNumber: Record<number, number>;

    totalEntries: number;
    lastEntryLevel: number | null; // late registration is open until its end; null: always
    playersPerTable: number;
    tableCount: number; // tables the operator asked for; only the first seating uses it
    autoBalance: boolean;
    autoMerge: boolean;
    shuffleFinalTable: boolean;
    startingChips: number;
    prizes: Prize[]; // may have gaps: 1st and 3rd but no 2nd

    // Copies made at creation: history must not change with the settings.
    entryFee: number;
    currency: string;
}

const DEFAULT_PLAYERS_PER_TABLE = 9;
// So that a typo cannot create a billion seats and hang the app.
export const MAX_PLAYERS_PER_TABLE = 100;

export function emptyTournament(): Tournament {
    return {
        name: '',
        levels: [],
        currentLevelIndex: 0,
        timeLeftInLevel: 0,
        elapsedTime: 0,
        tables: [],
        unassignedPlayers: [],
        bustedPlayers: [],
        enteredAt: {},
        bustElapsed: {},
        bustNumber: {},
        totalEntries: 0,
        lastEntryLevel: null,
        playersPerTable: DEFAULT_PLAYERS_PER_TABLE,
        tableCount: 0,
        autoBalance: true,
        autoMerge: true,
        shuffleFinalTable: false,
        startingChips: 0,
        prizes: [],
        entryFee: 0,
        currency: '',
    };
}

export type NewTournament = Pick<
    Tournament,
    | 'name'
    | 'levels'
    | 'playersPerTable'
    | 'autoBalance'
    | 'autoMerge'
    | 'shuffleFinalTable'
    | 'startingChips'
    | 'prizes'
    | 'lastEntryLevel'
    | 'entryFee'
    | 'currency'
> & { players: Player[]; tableCount?: number };

const byPlace = (prizes: Prize[]) => prizes.toSorted((a, b) => a.place - b.place);

export function newTournament({ players, tableCount = 0, ...options }: NewTournament): Tournament {
    return {
        ...emptyTournament(),
        ...options,
        tableCount,
        playersPerTable: validTableSize(options.playersPerTable),
        prizes: byPlace(options.prizes),
        timeLeftInLevel: options.levels[0]?.duration ?? 0,
        unassignedPlayers: players.map(toPlayer),
        totalEntries: players.length,
    };
}

// Late registration: they wait for a seat. Returns those who were not in the tournament yet.
export function enter(t: Tournament, players: Player[]): Player[] {
    const newPlayers = players.filter((player) => !everyone(t).some((p) => p.id === player.id)).map(toPlayer);
    for (const { id } of newPlayers) t.enteredAt[id] = t.elapsedTime;
    t.unassignedPlayers.push(...newPlayers);
    t.totalEntries += newPlayers.length;
    return newPlayers;
}

export function changePrizes(t: Tournament, prizes: Prize[]) {
    t.prizes = byPlace(prizes);
}

// What all players paid.
export const totalPaid = (t: Tournament): number => t.totalEntries * t.entryFee;

// Whether something that ends with a level is still possible. Players count levels without the
// breaks, and the break after the last level still belongs to it: people register then.
export function isOpenUntil(t: Tournament, lastLevel: number | null): boolean {
    const level = t.levels.slice(0, t.currentLevelIndex + 1).filter((l) => !l.isBreak).length;
    return lastLevel === null || level <= lastLevel;
}

// Seating divides by this number and builds that many seats, so it must be sane.
export function validTableSize(value: unknown): number {
    const isValid = Number.isInteger(value) && (value as number) > 0 && (value as number) <= MAX_PLAYERS_PER_TABLE;
    return isValid ? (value as number) : DEFAULT_PLAYERS_PER_TABLE;
}

// Only what is needed to show a player. Tournament states outlive the player, so an
// email address, say, would survive "delete player".
export function toPlayer({ id, name, nickname, photo_path }: Player): Player {
    return { id, name, nickname, photo_path };
}

// Everyone still in: seated players by table and seat, then those waiting for one.
export function survivors(t: Tournament): Player[] {
    const seated = t.tables.flatMap((table) => table.seats.flatMap((seat) => seat.player ?? []));
    return [...seated, ...t.unassignedPlayers];
}

export const everyone = (t: Tournament): Player[] => [...survivors(t), ...t.bustedPlayers];
