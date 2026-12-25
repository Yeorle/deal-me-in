import type { Handlers } from '.';
import type { CreateTournamentConfig, Level, Player, PlayerRecord, Structure } from '../../shared/types';
import {
    deleteTournament,
    getArchivedTournaments,
    getPlayers,
    getRunningTournaments,
    getSettings,
    getStructure,
    getTournamentResults,
} from '../db';
import { MAX_PLAYERS_PER_TABLE, tournamentManager } from '../tournament';
import { getControlPanel } from '../windows';

// Wrong numbers here would end up in the results or make the seating loop forever, so
// refuse them whatever the form allowed.
export function checkConfig(config: CreateTournamentConfig) {
    const { name, tableCount, maxPlayersPerTable, playerIds, entryFee, prizes } = config;
    const isAmount = (n: number) => Number.isFinite(n) && n >= 0;
    if (typeof name !== 'string' || !name.trim()) throw new Error('The tournament needs a name');
    if (!Number.isInteger(maxPlayersPerTable) || maxPlayersPerTable < 1 || maxPlayersPerTable > MAX_PLAYERS_PER_TABLE) {
        throw new Error('Invalid table size');
    }
    if (!Number.isInteger(tableCount) || tableCount < 1) throw new Error('Invalid number of tables');
    if (!Array.isArray(playerIds) || playerIds.length === 0) throw new Error('Invalid player list');
    if (!isAmount(entryFee)) throw new Error('Invalid entry fee');
    if (
        !Array.isArray(prizes) ||
        !prizes.every((p) => Number.isInteger(p.place) && p.place > 0 && isAmount(p.amount))
    ) {
        throw new Error('Invalid prizes');
    }
}

// A structure stores durations in minutes; a tournament counts seconds.
export function toLevels(structure: Structure): Level[] {
    let levels: Level[];
    try {
        levels = JSON.parse(structure.data) as Level[];
    } catch {
        throw new Error('The levels of this structure cannot be read. Save it again in the editor.');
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

export const tournamentHandlers = {
    createTournament(config) {
        checkConfig(config);
        const structure = getStructure(config.structureId);
        if (!structure) throw new Error('Structure not found');
        const window = getControlPanel();
        if (!window) throw new Error('No control panel');
        tournamentManager.initialize(
            window,
            toLevels(structure),
            getPlayers()
                .filter((p) => config.playerIds.includes(p.id))
                .map(toPlayer),
            config.maxPlayersPerTable,
            config.name,
            config.autoBalance,
            config.autoMerge,
            config.shuffleFinalTable,
            structure.starting_chips,
            config.prizes,
            {
                // Copies: history must not change when settings or structures do.
                entryFee: config.entryFee,
                currency: getSettings().currency || 'EUR',
                structureId: structure.id,
                structureName: structure.name,
            },
            config.tableCount,
        );
    },

    getTournamentState: () => tournamentManager.getState(),
    startTimer: () => tournamentManager.startTimer(),
    pauseTimer: () => tournamentManager.pauseTimer(),
    setTimeLeft: (seconds) => tournamentManager.setTimeLeftInLevel(seconds),
    nextLevel: () => tournamentManager.goToNextLevel(),
    previousLevel: () => tournamentManager.goToPreviousLevel(),
    randomizeSeating: () => tournamentManager.randomizeSeating(),
    seatPlayer: (playerId, table, seat) => tournamentManager.seatPlayer(playerId, table, seat),
    bustPlayer: (id) => tournamentManager.bustPlayer(id),
    unbustPlayer: (id) => tournamentManager.unbustPlayer(id),
    getStandings: () => tournamentManager.getStandings(),
    finalizeTournament: (survivorIds, eliminatedIds) => tournamentManager.finalize(survivorIds, eliminatedIds),
    stopTournament: () => tournamentManager.reset(),

    getRunningTournaments,
    switchTournament: (id) => tournamentManager.switchTournament(id),
    getArchivedTournaments,
    getTournamentResults,
    deleteTournament,
} satisfies Partial<Handlers>;
