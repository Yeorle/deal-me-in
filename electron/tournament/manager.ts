import { powerSaveBlocker, type BrowserWindow } from 'electron';
import type { ApiEvents } from '../../shared/ipc';
import type { SeatMove, SoundCue, StandingRow, TournamentState } from '../../shared/types';
import {
    archiveTournament,
    createTournament,
    finalizeTournament,
    getRunningTournament,
    getTournamentById,
    setActiveTournament,
    updateTournamentState,
    type TournamentRow,
} from '../db';
import { Clock, timeUntilNextBreak } from './clock';
import { closeIfUnneeded, emptyTables, openTablesForWaiting, seatAt, seatEveryone, tidyTables } from './seating';
import { readSnapshot, toSnapshot } from './snapshot';
import { bringBack, eliminate, rankPlayers } from './standings';
import { emptyTournament, newTournament, survivors, type NewTournament, type Tournament } from './state';

// Moves the operator did not ask for. Nobody may miss a hand because of them.
const PAUSING: SeatMove['reason'][] = ['merge', 'balance', 'final-table'];

// The tournament that is loaded: applies the operator's actions to it with the rules in
// this folder, keeps the clock going, and after every change saves it and shows it in all
// windows. Other running tournaments wait in the database.
export class TournamentManager {
    private id: number | null = null;
    private t: Tournament = emptyTournament();
    // The last save failed, so the current state only exists in memory.
    private saveFailed = false;

    private readonly clock: Clock;
    private ticking: NodeJS.Timeout | null = null;
    private keepingDisplayAwake: number | null = null;

    private readonly windows = new Set<BrowserWindow>();
    private soundWindow: BrowserWindow | null = null;

    constructor(now: () => number = () => performance.now()) {
        this.clock = new Clock(now);
    }

    // ----- Which tournament is loaded

    public initialize(options: NewTournament, structure: { id: number; name: string }) {
        this.pauseTimer();
        this.saveBeforeLeaving();
        // Create the row first: if that fails, the current tournament is still loaded.
        const id = createTournament(
            options.name,
            {},
            {
                entryFee: options.entryFee,
                currency: options.currency,
                structureId: structure.id,
                structureName: structure.name,
            },
        );
        this.open(id, newTournament(options));
        this.rememberAsActive();
        this.broadcastState();
    }

    // At startup: go on with the tournament that was in use last.
    public load() {
        const row = getRunningTournament();
        const saved = row && readSnapshot(row);
        if (saved) this.open(row.id, saved);
        this.broadcastState();
    }

    public switchTournament(id: number) {
        if (this.id === id) return;
        // Check the target before touching the current tournament or its clock.
        const row = getTournamentById(id);
        if (row?.status !== 'running') throw new Error(`Tournament ${id} is not running`);
        const saved = readSnapshot(row);
        if (!saved) throw new Error(`The saved state of tournament ${id} cannot be read`);

        this.pauseTimer();
        this.saveBeforeLeaving();
        this.open(id, saved);
        this.rememberAsActive();
        this.broadcastState();
    }

    // After an import has replaced the database: the current tournament belongs to the old
    // data, so drop it without saving. Its id could be that of an imported tournament.
    public reloadFromDb() {
        this.close();
        this.load();
    }

    // Archives without results.
    public reset() {
        this.pauseTimer();
        if (this.id) archiveTournament(this.id);
        this.close();
        this.broadcastState();
    }

    // Stores the results in the order the operator confirmed (see rankPlayers) and archives.
    // Returns the id, or null if no tournament is loaded.
    public finalize(survivorIds: number[], eliminatedIds: number[] = []): number | null {
        const id = this.id;
        if (!id) return null;
        this.pauseTimer();
        const results = rankPlayers(this.t, survivorIds, eliminatedIds).map((r) => ({
            player_id: r.playerId,
            place: r.place,
            playtime_sec: r.playtimeSec,
            prize: r.prize,
            entry_fee: this.t.entryFee,
        }));
        finalizeTournament(id, results); // if this fails, the tournament stays open
        this.close();
        this.broadcastState();
        return id;
    }

    private open(id: TournamentRow['id'], tournament: Tournament) {
        this.id = id;
        this.t = tournament;
        this.saveFailed = false;
    }

    private close() {
        this.stopClock();
        this.id = null;
        this.t = emptyTournament();
        this.saveFailed = false;
    }

    // Loading another tournament drops the current one from memory, so it must be safely
    // stored first.
    private saveBeforeLeaving() {
        this.persist();
        if (this.saveFailed) {
            this.broadcastState();
            throw new Error('The current tournament could not be saved');
        }
    }

    // So that a restart, above all after a crash, reopens the tournament in use.
    private rememberAsActive() {
        try {
            if (this.id) setActiveTournament(this.id);
        } catch (e) {
            console.error('Failed to remember the active tournament', e); // not worth stopping for
        }
    }

    // ----- Clock

    // Does not check for players without a seat: a dialog that paused a running clock must
    // be able to resume it. The Play button does.
    public startTimer() {
        if (!this.id || this.clock.isRunning || !this.clock.start(this.t)) return;
        this.keepingDisplayAwake = powerSaveBlocker.start('prevent-display-sleep');
        // Four times a second for an even display; it only changes once a second.
        this.ticking = setInterval(() => {
            try {
                this.tick();
            } catch (e) {
                // Stop, or it would fail four times a second from now on.
                console.error('Timer tick failed — pausing the clock', e);
                this.pauseTimer();
            }
        }, 250);
        this.broadcastState();
    }

    public pauseTimer() {
        if (!this.clock.isRunning) return;
        this.stopClock();
        this.broadcastState();
    }

    public pauseForSleep() {
        if (!this.clock.isRunning) return;
        this.clock.stopForSleep(this.t);
        this.stopClock();
        this.broadcastState();
    }

    public setTimeLeftInLevel(seconds: number) {
        if (this.clock.setTimeLeft(this.t, seconds)) this.broadcastState();
    }

    public goToNextLevel() {
        if (!this.clock.nextLevel(this.t)) return;
        this.playSound(this.t.levels[this.t.currentLevelIndex]?.isBreak ? 'break-start' : 'level-start');
        this.broadcastState();
    }

    public goToPreviousLevel() {
        if (this.clock.previousLevel(this.t)) this.broadcastState();
    }

    private tick() {
        const { changed, cue } = this.clock.tick(this.t);
        if (!this.clock.isRunning) this.stopClock(); // the last level is over, or it slept
        if (cue) this.playSound(cue);
        if (changed) this.broadcastState();
    }

    private stopClock() {
        this.clock.stop(this.t);
        if (this.ticking) clearInterval(this.ticking);
        this.ticking = null;
        if (this.keepingDisplayAwake !== null) powerSaveBlocker.stop(this.keepingDisplayAwake);
        this.keepingDisplayAwake = null;
    }

    // ----- Players

    // Draws a seat for everyone who is waiting.
    public randomizeSeating() {
        // The first time, the operator gets the number of tables they asked for, even if
        // fewer would do.
        const isFirstDraw = this.t.tables.length === 0;
        const moves = seatEveryone(this.t);
        if (moves.length > 0) this.announce(isFirstDraw ? moves : this.tidyAfterSeating(moves));
    }

    public seatPlayer(playerId: number, tableNumber: number, seatNumber: number) {
        const moves = seatAt(this.t, playerId, tableNumber, seatNumber);
        if (moves.length > 0) this.announce(this.tidyAfterSeating(moves));
    }

    // Tables are only evened out once everyone has a seat.
    private tidyAfterSeating(moves: SeatMove[]): SeatMove[] {
        return this.t.unassignedPlayers.length === 0 ? [...moves, ...tidyTables(this.t)] : moves;
    }

    public bustPlayer(playerId: number) {
        const emptyBefore = emptyTables(this.t);
        this.clock.sync(this.t);
        if (!eliminate(this.t, playerId)) return;
        closeIfUnneeded(this.t, emptyBefore);
        this.playSound('eliminate');
        this.announce(tidyTables(this.t));
    }

    // Nobody else moves until the player really sits down: it may be a mistake.
    public unbustPlayer(playerId: number) {
        if (!bringBack(this.t, playerId)) return;
        openTablesForWaiting(this.t);
        this.broadcastState();
    }

    // After an edit in the roster. Undefined leaves a value as it is, null removes it.
    public updatePlayerInfo(
        playerId: number,
        changes: { name?: string; nickname?: string | null; photo_path?: string | null },
    ) {
        const player = [...survivors(this.t), ...this.t.bustedPlayers].find((p) => p.id === playerId);
        if (!player) return;
        if (changes.name !== undefined) player.name = changes.name;
        if (changes.nickname !== undefined) player.nickname = changes.nickname ?? undefined;
        if (changes.photo_path !== undefined) player.photo_path = changes.photo_path ?? undefined;
        this.broadcastState();
    }

    public getStandings(): StandingRow[] {
        return rankPlayers(this.t);
    }

    private announce(moves: SeatMove[]) {
        if (moves.some((m) => PAUSING.includes(m.reason))) this.stopClock();
        this.broadcastState();
        if (moves.length > 0) this.send('onSeatMoves', moves);
    }

    // ----- Saving and showing

    // A failure must not stop the evening: the state says so, and every later save tries
    // again.
    public persist() {
        if (!this.id) return;
        try {
            updateTournamentState(this.id, toSnapshot(this.t));
            this.saveFailed = false;
        } catch (e) {
            console.error('Failed to save the tournament', e);
            this.saveFailed = true;
        }
    }

    private broadcastState() {
        this.persist();
        this.send('onTournamentState', this.getState());
    }

    private send<K extends keyof ApiEvents>(event: K, payload: ApiEvents[K]) {
        for (const window of this.windows) {
            if (!window.isDestroyed()) window.webContents.send(event, payload);
        }
    }

    // A copy: whoever gets it can keep it.
    public getState(): TournamentState {
        const { t } = this;
        return structuredClone({
            id: this.id ?? undefined,
            isActive: this.id !== null,
            isPaused: !this.clock.isRunning,
            saveFailed: this.saveFailed,

            name: t.name,
            levels: t.levels,
            currentLevelIndex: t.currentLevelIndex,
            currentLevel: t.levels[t.currentLevelIndex],
            nextLevel: t.levels[t.currentLevelIndex + 1],
            timeLeftInLevel: t.timeLeftInLevel,
            timeUntilNextBreak: timeUntilNextBreak(t),
            elapsedTime: t.elapsedTime,

            tables: t.tables,
            unassignedPlayers: t.unassignedPlayers,
            bustedPlayers: t.bustedPlayers,
            playersRemaining: survivors(t).length,
            totalEntries: t.totalEntries,

            autoBalance: t.autoBalance,
            autoMerge: t.autoMerge,
            shuffleFinalTable: t.shuffleFinalTable,
            startingChips: t.startingChips,
            prizes: t.prizes,
            entryFee: t.entryFee,
            currency: t.currency,
        });
    }

    // From now on the window is told about every change, until it closes.
    public addWindow(window: BrowserWindow) {
        if (this.windows.has(window)) return;
        this.windows.add(window);
        window.on('closed', () => {
            this.windows.delete(window);
            if (this.soundWindow === window) this.soundWindow = null;
        });
        window.webContents.send('onTournamentState', this.getState());
    }

    // The one window that plays sounds, or they would come from every window at once.
    public setPrimaryWindow(window: BrowserWindow) {
        this.soundWindow = window;
    }

    private playSound(cue: SoundCue) {
        const candidates = [this.soundWindow, ...this.windows];
        candidates.find((w) => w && !w.isDestroyed())?.webContents.send('onSoundCue', cue);
    }
}
