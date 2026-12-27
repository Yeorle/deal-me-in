import type { Handlers } from '.';
import type { CreateTournamentConfig, Level, Player, PlayerRecord, Prize, Structure } from '../../shared/types';
import {
    deleteTournament,
    getArchivedTournaments,
    getPlayers,
    getRunningTournaments,
    getSettings,
    getStructure,
    getTournamentResults,
} from '../db';
import { UserError } from '../texts';
import { MAX_PLAYERS_PER_TABLE, tournamentManager } from '../tournament';

const isAmount = (n: number) => Number.isFinite(n) && n >= 0;

export function checkPrizes(prizes: Prize[]) {
    const isValid = (p: Prize) => Number.isInteger(p.place) && p.place > 0 && isAmount(p.amount);
    if (!Array.isArray(prizes) || !prizes.every(isValid) || new Set(prizes.map((p) => p.place)).size < prizes.length) {
        throw new Error('Invalid prizes');
    }
}

// Wrong numbers here would end up in the results or make the seating loop forever, so
// refuse them whatever the form allowed.
export function checkConfig(config: CreateTournamentConfig) {
    const { name, tableCount, maxPlayersPerTable, playerIds, entryFee, prizes, lastEntryLevel } = config;
    if (typeof name !== 'string' || !name.trim()) throw new Error('The tournament needs a name');
    if (!Number.isInteger(maxPlayersPerTable) || maxPlayersPerTable < 1 || maxPlayersPerTable > MAX_PLAYERS_PER_TABLE) {
        throw new Error('Invalid table size');
    }
    if (!Number.isInteger(tableCount) || tableCount < 1) throw new Error('Invalid number of tables');
    if (!Array.isArray(playerIds) || playerIds.length === 0) throw new Error('Invalid player list');
    if (!isLastLevel(lastEntryLevel)) throw new Error('Invalid level');
    if (!isAmount(entryFee)) throw new Error('Invalid entry fee');
    checkPrizes(prizes);
}

const isLastLevel = (n: number | null) => n === null || (Number.isInteger(n) && n > 0);

// A structure stores durations in minutes; a tournament counts seconds.
export function toLevels(structure: Structure): Level[] {
    let levels: Level[];
    try {
        levels = JSON.parse(structure.data) as Level[];
    } catch {
        throw new UserError('structure.unreadable');
    }
    if (!Array.isArray(levels) || levels.length === 0) throw new Error('This structure has no levels');
    return levels.map((level) => ({ ...level, duration: level.duration * 60 }));
}

const toPlayer = ({ id, name, nickname, photo_path }: PlayerRecord): Player => ({
    id,
    name,
    nickname: nickname ?? undefined,
    photo_path: photo_path ?? undefined,
});

const findPlayers = (ids: number[]): Player[] =>
    getPlayers()
        .filter((p) => ids.includes(p.id))
        .map(toPlayer);

export const tournamentHandlers = {
    createTournament(config) {
        checkConfig(config);
        const structure = getStructure(config.structureId);
        if (!structure) throw new UserError('structure.missing');
        tournamentManager.initialize(
            {
                name: config.name,
                levels: toLevels(structure),
                players: findPlayers(config.playerIds),
                playersPerTable: config.maxPlayersPerTable,
                tableCount: config.tableCount,
                autoBalance: config.autoBalance,
                autoMerge: config.autoMerge,
                shuffleFinalTable: config.shuffleFinalTable,
                startingChips: structure.starting_chips,
                prizes: config.prizes,
                entryFee: config.entryFee,
                lastEntryLevel: config.lastEntryLevel,
                currency: getSettings().currency || 'EUR',
            },
            structure,
        );
    },

    getTournamentState: () => tournamentManager.getState(),
    startTimer: () => tournamentManager.startTimer(),
    pauseTimer: () => tournamentManager.pauseTimer(),
    setTimeLeft: (seconds) => tournamentManager.setTimeLeftInLevel(seconds),
    nextLevel: () => tournamentManager.goToNextLevel(),
    previousLevel: () => tournamentManager.goToPreviousLevel(),
    enterPlayers: (ids) => tournamentManager.enterPlayers(findPlayers(ids)),
    randomizeSeating: () => tournamentManager.randomizeSeating(),
    seatPlayer: (playerId, table, seat) => tournamentManager.seatPlayer(playerId, table, seat),
    bustPlayer: (id) => tournamentManager.bustPlayer(id),
    unbustPlayer: (id) => tournamentManager.unbustPlayer(id),
    undo: (actionId) => tournamentManager.undo(actionId),
    setPrizes(prizes) {
        checkPrizes(prizes);
        tournamentManager.setPrizes(prizes);
    },
    getStandings: () => tournamentManager.getStandings(),
    finalizeTournament: (survivorIds, eliminatedIds) => tournamentManager.finalize(survivorIds, eliminatedIds),
    stopTournament: () => tournamentManager.reset(),

    getRunningTournaments,
    switchTournament: (id) => tournamentManager.switchTournament(id),
    getArchivedTournaments,
    getTournamentResults,
    deleteTournament,
} satisfies Partial<Handlers>;
