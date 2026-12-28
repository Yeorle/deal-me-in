import { powerSaveBlocker, type BrowserWindow } from 'electron';
import type { ApiEvents } from '../../shared/ipc';
import type {
    Offer,
    Offers,
    Player,
    Prize,
    PurchaseKind,
    SeatMove,
    SoundCue,
    StandingRow,
    TournamentState,
    UndoAction,
} from '../../shared/types';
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
import { UserError } from '../texts';
import {
    closeIfUnneeded,
    emptyTables,
    movesBetween,
    openTablesForWaiting,
    seatAt,
    seatEveryone,
    tidyTables,
} from './seating';
import { readSnapshot, toSnapshot } from './snapshot';
import { extraPaid, purchasesOf, totalChips, totalPaid } from './money';
import { buy, changeOffers, removePurchase } from './rebuys';
import { bringBack, eliminate, rankPlayers } from './standings';
import {
    changePrizes,
    emptyTournament,
    enter,
    everyone,
    isOpenUntil,
    newTournament,
    survivors,
    type NewTournament,
    type Tournament,
} from './state';
import { isClockAction, UndoHistory, withClockOf } from './undo';

// Moves the operator did not ask for. Nobody may miss a hand because of them.
const PAUSING: SeatMove['reason'][] = ['merge', 'balance', 'final-table', 'undo'];

// Whoever is shown the tournament without being a window. It must not throw: play goes on.
export interface Viewer {
    send<K extends keyof ApiEvents>(event: K, payload: ApiEvents[K]): void;
}

// The tournament that is loaded: applies the operator's actions to it with the rules in
// this folder, keeps the clock going, and after every change saves it and shows it in all
// windows. Other running tournaments wait in the database.
export class TournamentManager {
    private id: number | null = null;
    private t: Tournament = emptyTournament();
    // The last save failed, so the current state only exists in memory.
    private saveFailed = false;
    private readonly history = new UndoHistory();

    private readonly clock: Clock;
    private ticking: NodeJS.Timeout | null = null;
    private keepingDisplayAwake: number | null = null;

    private readonly windows = new Set<BrowserWindow>();
    private readonly viewers = new Set<Viewer>();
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
        if (!saved) throw new UserError('tournament.unreadable');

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
    // `seen` is what they confirmed it for, see shared/ipc.ts.
    public finalize(
        survivorIds: number[],
        eliminatedIds: number[] = [],
        seen?: Pick<TournamentState, 'undo' | 'elapsedTime'>,
    ): number | null {
        const id = this.id;
        if (!id) return null;
        this.pauseTimer();
        // Everything that changes the results is an action or takes time.
        if (seen && (seen.undo?.id !== this.history.last?.id || seen.elapsedTime !== this.t.elapsedTime)) {
            throw new UserError('tournament.changedBeforeSaving');
        }
        const results = rankPlayers(this.t, survivorIds, eliminatedIds).map((r) => ({
            player_id: r.playerId,
            place: r.place,
            playtime_sec: r.playtimeSec,
            prize: r.prize,
            entry_fee: this.t.entryFee,
            rebuys: purchasesOf(this.t, r.playerId, 'rebuy').length,
            add_ons: purchasesOf(this.t, r.playerId, 'addOn').length,
            extra_paid: extraPaid(this.t, r.playerId),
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
        this.history.clear();
    }

    private close() {
        this.stopClock();
        this.id = null;
        this.t = emptyTournament();
        this.saveFailed = false;
        this.history.clear();
    }

    // Loading another tournament drops the current one from memory, so it must be safely
    // stored first.
    private saveBeforeLeaving() {
        this.persist();
        if (this.saveFailed) {
            this.broadcastState();
            throw new UserError('tournament.notSaved');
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

    // ----- Undo

    // Runs one action of the operator, saves it once, and shows it. `run` returns who moved, or
    // null when there was nothing to do. If it fails halfway, nothing has changed.
    private act(action: UndoAction, playerIds: number[], run: () => SeatMove[] | null) {
        const before = structuredClone(this.t);
        let moves: SeatMove[] | null;
        try {
            moves = run();
        } catch (e) {
            this.t = before;
            throw e;
        }
        if (!moves) return;
        this.history.add(action, playerIds, before);
        this.announce(moves);
    }

    // The id is that of the action the operator saw (TournamentState.undo).
    public undo(id: number) {
        const entry = this.history.take(id);
        if (!entry) return;
        if (isClockAction(entry.action)) {
            this.clock.undoJump(this.t, entry.before);
            this.broadcastState();
        } else {
            const now = this.t;
            this.t = withClockOf(entry.before, now);
            this.announce(movesBetween(now, this.t));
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

    public setTimeLeftInLevel(seconds: number, level = this.t.currentLevelIndex) {
        if (level !== this.t.currentLevelIndex) return;
        const before = this.t.timeLeftInLevel;
        this.act('setTime', [], () =>
            this.clock.setTimeLeft(this.t, seconds) && this.t.timeLeftInLevel !== before ? [] : null,
        );
    }

    // `from` is the level the operator saw, see shared/ipc.ts.
    public goToNextLevel(from = this.t.currentLevelIndex) {
        this.act('nextLevel', [], () => {
            if (from !== this.t.currentLevelIndex) return null;
            if (!this.clock.nextLevel(this.t)) return null;
            this.playSound(this.t.levels[this.t.currentLevelIndex]?.isBreak ? 'break-start' : 'level-start');
            return [];
        });
    }

    public goToPreviousLevel(from = this.t.currentLevelIndex, timeLeft = this.t.timeLeftInLevel) {
        this.act('previousLevel', [], () => {
            // Someone has just restarted it. What the operator saw is never more than a moment old.
            const isRestarted = Math.abs(timeLeft - this.t.timeLeftInLevel) > 5;
            if (from !== this.t.currentLevelIndex || isRestarted) return null;
            return this.clock.previousLevel(this.t) ? [] : null;
        });
    }

    private tick() {
        const { changed, cue } = this.clock.tick(this.t);
        if (!this.clock.isRunning) this.stopClock(); // the computer slept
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

    // Late registration. The operator decides whether it is still possible: the limit is only
    // shown to them.
    public enterPlayers(players: Player[]) {
        const ids = players.map((p) => p.id);
        this.act('enter', ids, () => {
            this.clock.sync(this.t);
            if (enter(this.t, players).length === 0) return null;
            openTablesForWaiting(this.t);
            return [];
        });
    }

    // Draws a seat for everyone who is waiting.
    public randomizeSeating() {
        this.act('draw', [], () => {
            // The first time, the operator gets the number of tables they asked for, even if
            // fewer would do.
            const isFirstDraw = this.t.tables.length === 0;
            const moves = seatEveryone(this.t);
            if (moves.length === 0) return null;
            return isFirstDraw ? moves : this.tidyAfterSeating(moves);
        });
    }

    public seatPlayer(playerId: number, tableNumber: number, seatNumber: number) {
        const isWaiting = this.t.unassignedPlayers.some((p) => p.id === playerId);
        this.act(isWaiting ? 'seat' : 'move', [playerId], () => {
            const moves = seatAt(this.t, playerId, tableNumber, seatNumber);
            if (moves.length === 0) return null;
            // Evening out the tables after a move could send someone straight back.
            return isWaiting ? this.tidyAfterSeating(moves) : moves;
        });
    }

    // Tables are only evened out once everyone has a seat.
    private tidyAfterSeating(moves: SeatMove[]): SeatMove[] {
        return this.t.unassignedPlayers.length === 0 ? [...moves, ...tidyTables(this.t)] : moves;
    }

    public bustPlayer(playerId: number) {
        this.act('bust', [playerId], () => {
            const emptyBefore = emptyTables(this.t);
            this.clock.sync(this.t);
            if (!eliminate(this.t, playerId)) return null;
            closeIfUnneeded(this.t, emptyBefore);
            this.playSound('eliminate');
            return tidyTables(this.t);
        });
    }

    // Nobody else moves until the player really sits down: it may be a mistake.
    public unbustPlayer(playerId: number) {
        this.act('unbust', [playerId], () => {
            if (!bringBack(this.t, playerId)) return null;
            openTablesForWaiting(this.t);
            return [];
        });
    }

    public setPrizes(prizes: Prize[]) {
        this.act('prizes', [], () => {
            changePrizes(this.t, prizes);
            return [];
        });
    }

    // The prices and the limits. What was bought before stays as it is.
    public setOffers(offers: Offers) {
        this.act('offers', [], () => {
            changeOffers(this.t, offers);
            return [];
        });
    }

    // Someone who still plays keeps their seat; someone who is out comes back and needs one.
    // `bought` is how many of these the operator saw, see shared/ipc.ts.
    public buy(playerId: number, kind: PurchaseKind, bought = purchasesOf(this.t, playerId, kind).length) {
        this.act(kind, [playerId], () => {
            const count = purchasesOf(this.t, playerId, kind).length;
            if (bought < count) return null; // someone else has recorded it
            if (bought > count) throw new UserError('tournament.purchaseUndone');
            if (!buy(this.t, playerId, kind)) return null;
            openTablesForWaiting(this.t);
            return [];
        });
    }

    public removePurchase(playerId: number, kind: PurchaseKind) {
        this.act('removePurchase', [playerId], () => (removePurchase(this.t, playerId, kind) ? [] : null));
    }

    // Whether someone is in the tournament that is loaded, which can be ahead of the database.
    public hasPlayer(playerId: number): boolean {
        return everyone(this.t).some((p) => p.id === playerId);
    }

    // After an edit in the roster. Undefined leaves a value as it is, null removes it.
    public updatePlayerInfo(
        playerId: number,
        changes: { name?: string; nickname?: string | null; photo_path?: string | null },
    ) {
        if (!everyone(this.t).some((p) => p.id === playerId)) return;
        for (const player of [this.t, ...this.history.copies].flatMap(everyone)) {
            if (player.id !== playerId) continue;
            if (changes.name !== undefined) player.name = changes.name;
            if (changes.nickname !== undefined) player.nickname = changes.nickname ?? undefined;
            if (changes.photo_path !== undefined) player.photo_path = changes.photo_path ?? undefined;
        }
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

    // Someone has announced them, so the others do not have to.
    public markSeatMovesRead(moves: SeatMove[]) {
        this.send('onSeatMovesRead', moves);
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
        for (const viewer of this.viewers) viewer.send(event, payload);
    }

    // A copy: whoever gets it can keep it.
    public getState(): TournamentState {
        const { t } = this;
        const { last } = this.history;
        const withState = (offer: Offer | null) => offer && { ...offer, isOpen: isOpenUntil(t, offer.lastLevel) };
        return structuredClone({
            id: this.id ?? undefined,
            isActive: this.id !== null,
            isPaused: !this.clock.isRunning,
            saveFailed: this.saveFailed,
            undo: last && {
                id: last.id,
                action: last.action,
                // As they are called now.
                playerNames: everyone(t).flatMap((p) => (last.playerIds.includes(p.id) ? p.name : [])),
            },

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
            lateEntry: { lastLevel: t.lastEntryLevel, isOpen: isOpenUntil(t, t.lastEntryLevel) },

            autoBalance: t.autoBalance,
            autoMerge: t.autoMerge,
            shuffleFinalTable: t.shuffleFinalTable,
            startingChips: t.startingChips,
            prizes: t.prizes,
            entryFee: t.entryFee,
            totalPaid: totalPaid(t),
            totalChips: totalChips(t),
            rebuy: withState(t.rebuy),
            addOn: withState(t.addOn),
            purchases: t.purchases,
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

    public addViewer(viewer: Viewer) {
        this.viewers.add(viewer);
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
