import type { CreateTournamentConfig, Prize } from '../../../shared/types';
import type { TranslationKey } from '../../i18n/translations';

export interface TournamentForm {
    name: string;
    structureId: number | null;
    playerIds: number[];
    // Null: as many as the selected players need.
    tableCount: number | null;
    playersPerTable: number | null;
    autoBalance: boolean;
    autoMerge: boolean;
    shuffleFinalTable: boolean;
    entryFee: number | null;
    // Late registration ends with it. Null: no limit.
    lastEntryLevel: number | null;
    // The first one is for first place. Null for a place that wins nothing.
    prizes: PrizeRow[];
}

// The key belongs to the row, so removing one above does not mix up what was typed.
export interface PrizeRow {
    key: number;
    amount: number | null;
}

export const newForm = (structureIds: number[], playerIds: number[]): TournamentForm => ({
    name: '',
    structureId: structureIds[0] ?? null,
    playerIds,
    tableCount: null,
    playersPerTable: 9,
    autoBalance: true,
    autoMerge: true,
    shuffleFinalTable: true,
    entryFee: null,
    lastEntryLevel: null,
    prizes: [{ key: 0, amount: null }],
});

export const addPrize = (prizes: PrizeRow[]): PrizeRow[] => [
    ...prizes,
    { key: Math.max(-1, ...prizes.map((p) => p.key)) + 1, amount: null },
];

// One row for every place up to the last one that wins something, and at least one.
export function toPrizeRows(prizes: Prize[]): PrizeRow[] {
    const places = Math.max(1, ...prizes.map((p) => p.place));
    return Array.from({ length: places }, (_, i) => ({
        key: i,
        amount: prizes.find((p) => p.place === i + 1)?.amount ?? null,
    }));
}

// Gives each row its place before leaving out the empty ones: with nothing for second place,
// third place must stay third.
export const toPrizes = (rows: PrizeRow[]): Prize[] =>
    rows.map((row, i) => ({ place: i + 1, amount: amountOf(row.amount) })).filter((prize) => prize.amount > 0);

const isWholeBetween = (n: number | null, min: number, max: number): n is number =>
    Number.isInteger(n) && n! >= min && n! <= max;

export const isTableSizeValid = (form: TournamentForm) => isWholeBetween(form.playersPerTable, 2, 10);
export const isTableCountValid = (form: TournamentForm) => isWholeBetween(countTables(form), 1, 1000);

export const isLastLevelValid = (level: number | null) => level === null || isWholeBetween(level, 1, 1000);

export function countTables(form: TournamentForm): number {
    if (form.tableCount !== null) return form.tableCount;
    return isTableSizeValid(form) ? Math.max(1, Math.ceil(form.playerIds.length / form.playersPerTable!)) : 1;
}

export const countSeats = (form: TournamentForm): number =>
    isTableSizeValid(form) && isTableCountValid(form) ? countTables(form) * form.playersPerTable! : 0;

// What is typed but cannot be read counts as nothing until it is corrected.
export const amountOf = (amount: number | null): number => amount || 0;

// The first thing that is missing or wrong, or null when the tournament can be created.
export function findProblem(form: TournamentForm): TranslationKey | null {
    if (!form.name.trim()) return 'creator.nameMissing';
    if (form.structureId === null) return 'creator.pleaseSelectStructure';
    if (!isTableSizeValid(form)) return 'creator.invalidTableSize';
    if (!isTableCountValid(form)) return 'creator.invalidTableCount';
    if (!isLastLevelValid(form.lastEntryLevel)) return 'creator.invalidLevel';
    if (form.playerIds.length === 0) return 'creator.pleaseSelectPlayers';
    if (form.playerIds.length > countSeats(form)) return 'creator.notEnoughSeats';
    if ([form.entryFee, ...form.prizes.map((p) => p.amount)].some((n) => Number.isNaN(n))) {
        return 'creator.invalidAmount';
    }
    return null;
}

// Only for a form without problems.
export function toConfig(form: TournamentForm): CreateTournamentConfig {
    return {
        name: form.name.trim(),
        structureId: form.structureId!,
        playerIds: form.playerIds,
        tableCount: countTables(form),
        maxPlayersPerTable: form.playersPerTable!,
        autoBalance: form.autoBalance,
        autoMerge: form.autoMerge,
        shuffleFinalTable: form.shuffleFinalTable,
        entryFee: amountOf(form.entryFee),
        lastEntryLevel: form.lastEntryLevel,
        prizes: toPrizes(form.prizes),
    };
}
