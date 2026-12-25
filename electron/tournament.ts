import { app, BrowserWindow, powerSaveBlocker } from 'electron';

// Engine logs mention player names, so like the SQL logging in db.ts they are
// dev-only.
function devLog(...args: unknown[]) {
    if (!app?.isPackaged) console.log(...args);
}

export interface Level {
    smallBlind: number;
    bigBlind: number;
    ante?: number;
    duration: number; // in seconds
    isBreak?: boolean;
}

export interface Player {
    id?: number;
    name: string;
    nickname?: string;
    email?: string;
    total_winnings?: number;
    photo_path?: string;
}

export type SeatLocation = { kind: 'unassigned' } | { kind: 'seat'; tableNumber: number; seatNumber: number };

export type SeatMoveReason = 'random' | 'manual' | 'merge' | 'balance' | 'final-table';

export interface SeatMove {
    playerName: string;
    from: SeatLocation;
    to: SeatLocation;
    reason: SeatMoveReason;
}

export interface Prize {
    place: number;
    amount: number;
}

export interface StandingRow {
    place: number;
    playerId: number;
    name: string;
    photoPath?: string | null;
    playtimeSec: number;
    prize: number;
    isSurvivor: boolean; // true = still seated at finalize time (operator orders these)
}

export interface Seat {
    seatNumber: number;
    player: Player | null; // null if empty seat
}

export interface Table {
    tableNumber: number;
    seats: Seat[];
}

export interface TournamentState {
    id?: number;
    currentLevelIndex: number;
    timeLeftInLevel: number; // in seconds
    isPaused: boolean;
    playersRemaining: number;
    totalEntries: number;
    currentLevel?: Level;
    nextLevel?: Level;
    levels: Level[];
    tables: Table[];
    unassignedPlayers: Player[];
    bustedPlayers: Player[];
    isActive: boolean;
    name?: string;
    autoBalance?: boolean;
    autoMerge?: boolean;
    shuffleFinalTable?: boolean;
    startingChips?: number;
    timeUntilNextBreak?: number | null;
    elapsedTime: number; // total seconds the tournament has been running
    prizes: Prize[];
    entryFee?: number;
    // Currency snapshot taken at tournament creation — live money displays
    // must use it, not the current settings currency (which can change
    // mid-tournament and would mislabel the prize panel/projector).
    currency?: string;
    // The last attempt to write this state to the database failed: whatever happened
    // since the last good save would be lost if the app closed now.
    saveFailed: boolean;
}

import {
    setActiveTournament,
    getRunningTournament,
    getTournamentById,
    createTournament,
    updateTournamentState,
    archiveTournament,
    finalizeTournament,
    TournamentMeta,
} from './db';

// Unbiased Fisher–Yates shuffle (returns a new array). Used for every seat
// draw — `sort(() => Math.random() - 0.5)` is measurably non-uniform. `rng` is
// injectable so a test can assert a deterministic permutation (a bias-free
// property the old implementation also satisfied by luck).
export function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

const DEFAULT_PLAYERS_PER_TABLE = 9;

// The clock ticks four times a second. A silence this long means the computer slept
// without telling us, not that the app was busy.
const SLEEP_GAP_MS = 60_000;

// Seat count comes from the renderer/IPC and from imported snapshots. Cap it
// so a typo (1000000000) can't allocate that many Seat objects and hang the
// main process mid-event.
export const MAX_PLAYERS_PER_TABLE = 100;

function normalizePlayersPerTable(value: unknown): number {
    return Number.isInteger(value) && (value as number) > 0 && (value as number) <= MAX_PLAYERS_PER_TABLE
        ? (value as number)
        : DEFAULT_PLAYERS_PER_TABLE;
}

export class TournamentManager {
    private tournamentId: number | null = null;
    private currentLevelIndex: number = 0;
    private timeLeftInLevel: number = 0;
    private isPaused: boolean = true;
    private playersRemaining: number = 0;
    private totalEntries: number = 0;
    private timerInterval: NodeJS.Timeout | null = null;
    private windows: Set<BrowserWindow> = new Set();
    // Sound cues play in a single window only (set to the main control window)
    // to avoid the same effect firing from every open BrowserWindow at once.
    private primaryWindow: BrowserWindow | null = null;
    private levels: Level[] = [];
    private tables: Table[] = [];
    private unassignedPlayers: Player[] = [];
    private bustedPlayers: Player[] = [];
    private playersPerTable: number = 9;
    // How many tables the operator asked for. Only the first seating uses it.
    private tableCount: number = 0;
    private name: string = '';
    private autoBalance: boolean = true;
    private autoMerge: boolean = true;
    private shuffleFinalTable: boolean = false;
    private startingChips: number = 0;
    private elapsedTime: number = 0;
    private prizes: Prize[] = [];
    private entryFee: number = 0;
    // Currency snapshot (from TournamentMeta at creation); restored rows fall
    // back to the Tournaments row's own currency column.
    private currency: string = '';
    // How each player went out, by player id: the elapsed time (seconds), which is
    // their playtime, and a number that increases with every elimination. Un-busting
    // keeps both until the player is seated again, so an un-bust by mistake can be
    // corrected by busting them again: they get their own place and playtime back.
    private bustElapsed: Record<number, number> = {};
    private bustNumber: Record<number, number> = {};

    // Anchor for the currently running segment, on the clock passed to the
    // constructor. Null while paused.
    private segmentStartMs: number | null = null; // when the segment started
    private lastTickMs: number = 0; // when tick() last ran
    private timeLeftAtSegmentStart: number = 0; // timeLeftInLevel at that moment
    private elapsedAtSegmentStart: number = 0; // elapsedTime at that moment

    // Keep the display awake only while a tournament clock is actually running.
    private powerSaveBlockerId: number | null = null;

    // See TournamentState.
    private saveFailed: boolean = false;

    // `now` returns milliseconds that only move forward. Date.now() would not do: when
    // the system clock is corrected, the tournament would jump with it.
    constructor(private readonly now: () => number = () => performance.now()) {}

    public initialize(
        mainWindow: BrowserWindow,
        levels: Level[],
        players: Player[],
        playersPerTable: number,
        name: string,
        autoBalance: boolean,
        autoMerge: boolean,
        shuffleFinalTable: boolean,
        startingChips: number,
        prizes: Prize[],
        meta: TournamentMeta,
        tableCount: number = 0,
    ) {
        // If another tournament is already loaded in the singleton, persist its
        // latest state before we overwrite the in-memory fields. Otherwise any
        // ticks/mutations since the last save would be lost.
        this.pauseTimer();
        this.saveBeforeLeaving();

        // Create the row before touching any field: if that fails, the current
        // tournament is still loaded and intact. The state follows below.
        const newId = Number(createTournament(name, {}, meta).lastInsertRowid);

        this.levels = levels;
        this.name = name;
        // Clamp here too: doSeatPlayers divides by this value, and anything
        // < 1 makes Math.ceil(n/0) = Infinity loop forever building tables.
        this.playersPerTable = normalizePlayersPerTable(playersPerTable);
        this.tableCount = tableCount;
        this.autoBalance = autoBalance;
        this.autoMerge = autoMerge;
        this.shuffleFinalTable = shuffleFinalTable;
        this.startingChips = startingChips;
        this.prizes = [...prizes].sort((a, b) => a.place - b.place);
        this.entryFee = meta.entryFee;
        this.currency = meta.currency;
        this.bustElapsed = {};
        this.bustNumber = {};
        this.saveFailed = false;
        this.unassignedPlayers = [...players]; // Start with all players unassigned
        this.bustedPlayers = [];
        this.playersRemaining = players.length;
        this.totalEntries = players.length;
        this.currentLevelIndex = 0;
        this.tables = [];
        this.elapsedTime = 0;

        // Always reset the clock, even for an empty level list, so a previous
        // tournament's leftover timeLeftInLevel can't leak into this one.
        this.timeLeftInLevel = this.levels.length > 0 ? this.levels[0].duration : 0;

        this.isPaused = true;

        this.tournamentId = newId;
        this.rememberAsActive();
        this.addWindow(mainWindow);
        devLog(`Initialized tournament "${name}" with ID: ${this.tournamentId}`);

        this.broadcastState();
    }

    // Persist only what's needed to render a player. Email (and any other
    // future PII) must not be copied into tournament state snapshots — those
    // rows outlive the player and would survive a "delete player".
    private sanitizePlayer(p: Player): Player {
        return { id: p.id, name: p.name, nickname: p.nickname, photo_path: p.photo_path };
    }

    private getStateForSave() {
        return {
            currentLevelIndex: this.currentLevelIndex,
            timeLeftInLevel: this.timeLeftInLevel,
            isPaused: this.isPaused,
            playersRemaining: this.playersRemaining,
            totalEntries: this.totalEntries,
            levels: this.levels,
            tables: this.tables.map((t) => ({
                tableNumber: t.tableNumber,
                seats: t.seats.map((s) => ({
                    seatNumber: s.seatNumber,
                    player: s.player ? this.sanitizePlayer(s.player) : null,
                })),
            })),
            unassignedPlayers: this.unassignedPlayers.map((p) => this.sanitizePlayer(p)),
            bustedPlayers: this.bustedPlayers.map((p) => this.sanitizePlayer(p)),
            autoBalance: this.autoBalance,
            autoMerge: this.autoMerge,
            shuffleFinalTable: this.shuffleFinalTable,
            playersPerTable: this.playersPerTable,
            tableCount: this.tableCount,
            startingChips: this.startingChips,
            elapsedTime: this.elapsedTime,
            prizes: this.prizes,
            entryFee: this.entryFee,
            bustElapsed: this.bustElapsed,
            bustNumber: this.bustNumber,
            currency: this.currency,
        };
    }

    public load() {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const saved = getRunningTournament() as any;
        const state = saved && this.parseSavedState(saved);
        if (state) this.applySavedState(saved, state);
        // Broadcast so a window that was registered before the load (startup)
        // receives the restored state immediately instead of waiting for the
        // next tick/mutation. reloadFromDb() relies on this too.
        this.broadcastState();
    }

    // Discard the live tournament WITHOUT saving or archiving, then rehydrate
    // from the database — used after a backup import replaces the DB contents.
    // The id is nulled first: the row it points at now belongs to the imported
    // data, and any save() through it would corrupt a freshly imported row.
    public reloadFromDb() {
        this.tournamentId = null;
        this.pauseTimer();
        this.clearInMemory();
        this.load(); // broadcasts the rehydrated state
    }

    public switchTournament(id: number) {
        if (this.tournamentId === id) return;

        // Validate the target BEFORE pausing/saving the live tournament — if
        // the switch is aborted the current clock must keep its exact state.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const saved = getTournamentById(id) as any;
        if (!saved || saved.status !== 'running') throw new Error(`Tournament ${id} is not running`);
        const state = this.parseSavedState(saved);
        if (!state) throw new Error(`The saved state of tournament ${id} cannot be read`);

        this.pauseTimer();
        this.saveBeforeLeaving();
        this.applySavedState(saved, state);
        this.rememberAsActive();
        this.broadcastState();
    }

    // Loading another tournament drops the current one from memory, so it must be
    // safely stored first.
    private saveBeforeLeaving() {
        this.save();
        if (this.saveFailed) {
            this.broadcastState();
            throw new Error('The current tournament could not be saved');
        }
    }

    // So that a restart, above all after a crash, reopens the tournament in use.
    private rememberAsActive() {
        if (!this.tournamentId) return;
        try {
            setActiveTournament(this.tournamentId);
        } catch (e) {
            console.error('Failed to remember the active tournament', e); // not worth stopping for
        }
    }

    // Null (and a log entry) when the row's state is not a JSON object.
    private parseSavedState(saved: { state: string }): Record<string, unknown> | null {
        try {
            const parsed: unknown = JSON.parse(saved.state);
            // JSON.parse('null') succeeds, and arrays and numbers parse too.
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
                return parsed as Record<string, unknown>;
            console.error('Saved tournament state is not an object');
        } catch (e) {
            console.error('Failed to parse saved tournament state', e);
        }
        return null;
    }

    // Everything is validated/coerced into locals BEFORE any in-memory field is
    // committed — a wrong-typed container (e.g. `tables: {}`) would otherwise
    // survive `|| []` and make the next getState()/getStateForSave() throw on
    // `.map`, wedging every window and the timer for the rest of the session.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    private applySavedState(saved: any, state: Record<string, unknown>) {
        const num = (v: unknown, dflt: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : dflt);
        const bool = (v: unknown, dflt: boolean): boolean => (typeof v === 'boolean' ? v : dflt);
        const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
        const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

        const levels: Level[] = asArray(state.levels)
            .filter(isObj)
            .map((l) => ({
                smallBlind: num(l.smallBlind, 0),
                bigBlind: num(l.bigBlind, 0),
                ante: typeof l.ante === 'number' ? l.ante : undefined,
                duration: num(l.duration, 0),
                isBreak: !!l.isBreak,
            }));
        const asPlayer = (p: unknown): Player | null => {
            if (!isObj(p) || typeof p.name !== 'string') return null;
            return {
                id: typeof p.id === 'number' ? p.id : undefined,
                name: p.name,
                nickname: typeof p.nickname === 'string' ? p.nickname : undefined,
                photo_path: typeof p.photo_path === 'string' ? p.photo_path : undefined,
            };
        };
        const asPlayerPool = (v: unknown): Player[] =>
            asArray(v)
                .map(asPlayer)
                .filter((p): p is Player => p !== null);
        const tables: Table[] = asArray(state.tables)
            .filter(isObj)
            .map((t, ti) => ({
                tableNumber: num(t.tableNumber, ti + 1),
                seats: asArray(t.seats)
                    .filter(isObj)
                    .map((s, si) => ({
                        seatNumber: num(s.seatNumber, si + 1),
                        player: asPlayer(s.player),
                    })),
            }));
        const prizes: Prize[] = asArray(state.prizes)
            .filter(isObj)
            .map((p) => ({ place: num(p.place, 0), amount: num(p.amount, 0) }))
            .filter((p) => p.place > 0);
        const asNumberById = (v: unknown): Record<number, number> => {
            const result: Record<number, number> = {};
            if (!isObj(v)) return result;
            for (const [key, value] of Object.entries(v)) {
                const id = Number(key);
                if (Number.isFinite(id) && typeof value === 'number' && Number.isFinite(value)) {
                    result[id] = value;
                }
            }
            return result;
        };
        const bustedPlayers = asPlayerPool(state.bustedPlayers);
        let bustNumber = asNumberById(state.bustNumber);
        // Rows saved before the numbers existed: the list is in elimination order.
        if (bustedPlayers.some((p) => p.id != null && !(p.id in bustNumber))) {
            bustNumber = Object.fromEntries(bustedPlayers.map((p, i) => [p.id, i + 1]));
        }

        // A stale/corrupt index must not point past the levels array.
        const maxIndex = Math.max(0, levels.length - 1);
        const currentLevelIndex = Number.isInteger(state.currentLevelIndex)
            ? Math.min(Math.max(state.currentLevelIndex as number, 0), maxIndex)
            : 0;

        // All validation passed — commit to memory.
        this.tournamentId = saved.id;
        this.saveFailed = false;
        devLog('Restoring tournament state for ID:', this.tournamentId);
        this.name = saved.name;
        this.levels = levels;
        this.currentLevelIndex = currentLevelIndex;
        // Fall back to the level actually being restored, not level 0.
        this.timeLeftInLevel = num(state.timeLeftInLevel, levels[currentLevelIndex]?.duration ?? 0);
        this.isPaused = true; // Always pause on restore/switch
        this.totalEntries = num(state.totalEntries, 0);
        // Fallbacks keep a partial/older snapshot from hydrating into
        // undefined/NaN fields that would silently corrupt later math.
        this.playersRemaining = num(state.playersRemaining, this.totalEntries);
        this.tables = tables;
        this.unassignedPlayers = asPlayerPool(state.unassignedPlayers);
        this.bustedPlayers = bustedPlayers;
        this.autoBalance = bool(state.autoBalance, true);
        this.autoMerge = bool(state.autoMerge, true);
        this.shuffleFinalTable = bool(state.shuffleFinalTable, false);
        // `??` only catches null/undefined — a corrupt 0 or negative value
        // would make ensureSeatCapacity add 0-seat tables forever, and a
        // huge one would hang the process, so validate like initialize().
        this.playersPerTable = normalizePlayersPerTable(state.playersPerTable);
        this.tableCount = num(state.tableCount, 0);
        this.startingChips = num(state.startingChips, 0);
        this.elapsedTime = num(state.elapsedTime, 0);
        this.prizes = prizes;
        // Fall back to the row's snapshot the same way currency does: an
        // older running snapshot predating entryFee in state would otherwise
        // hydrate 0 and finalize every result with a wrong entry_fee even
        // though the Tournaments row itself is correct.
        this.entryFee = num(state.entryFee, num(saved.entry_fee, 0));
        this.bustElapsed = asNumberById(state.bustElapsed);
        this.bustNumber = bustNumber;
        // Newer snapshots carry the currency; older ones don't, but the
        // Tournaments row has had a currency column since it was introduced.
        this.currency =
            typeof state.currency === 'string'
                ? state.currency
                : typeof saved.currency === 'string'
                  ? saved.currency
                  : '';
    }

    public addWindow(window: BrowserWindow) {
        // Guard against duplicate registration (re-initializing a tournament
        // in the same window would otherwise stack 'closed' listeners).
        if (this.windows.has(window)) return;
        this.windows.add(window);
        window.on('closed', () => {
            this.windows.delete(window);
            if (this.primaryWindow === window) this.primaryWindow = null;
        });
        window.webContents.send('timer-update', this.getState());
    }

    // Designate the window that plays sound cues (the main control window).
    public setPrimaryWindow(window: BrowserWindow) {
        this.primaryWindow = window;
    }

    private emitSoundCue(cue: 'level-warning' | 'level-start' | 'break-start' | 'eliminate') {
        // Prefer the designated primary window; fall back to any live window so
        // a cue is never silently dropped if the main window was re-created.
        const target =
            this.primaryWindow && !this.primaryWindow.isDestroyed()
                ? this.primaryWindow
                : ([...this.windows].find((w) => !w.isDestroyed()) ?? null);
        target?.webContents.send('sound-cue', cue);
    }

    private anchorTimer() {
        this.segmentStartMs = this.now();
        this.lastTickMs = this.segmentStartMs;
        this.timeLeftAtSegmentStart = this.timeLeftInLevel;
        this.elapsedAtSegmentStart = this.elapsedTime;
    }

    // Reconcile elapsedTime from the running wall clock without touching
    // timeLeftInLevel (tick() owns level rollover). Used before recording a
    // bust so a main-process stall (e.g. OS suspend) can't understate the
    // busted player's playtime relative to the survivors'.
    private syncElapsed() {
        if (this.segmentStartMs === null) return;
        const elapsedSegment = Math.floor((this.now() - this.segmentStartMs) / 1000);
        this.elapsedTime = this.elapsedAtSegmentStart + elapsedSegment;
    }

    public startTimer() {
        if (!this.isPaused) return;
        // Starting the clock is meaningless without a live tournament — and
        // the first tick would otherwise immediately hit the final-level
        // branch of tick() and self-pause.
        if (!this.tournamentId) return;
        // No usable level to run: an empty/corrupt level list (or an
        // out-of-range playhead) would otherwise anchor the clock and let the
        // first tick reconcile wall-clock time into elapsedTime, inflating
        // survivors' recorded playtime while the display looks frozen.
        if (this.levels.length === 0 || this.currentLevelIndex < 0 || this.currentLevelIndex >= this.levels.length) {
            return;
        }
        // Same for a finished tournament (final level exhausted): every tick
        // would re-pause but still reconcile wall-clock time into elapsedTime,
        // silently inflating survivors' recorded playtime while the display
        // sits frozen at 0. setTimeLeftInLevel can rewind the playhead, which
        // makes the clock startable again.
        if (this.currentLevelIndex === this.levels.length - 1 && this.timeLeftInLevel === 0) {
            return;
        }

        this.isPaused = false;
        this.anchorTimer();
        if (this.powerSaveBlockerId === null) {
            this.powerSaveBlockerId = powerSaveBlocker.start('prevent-display-sleep');
        }
        this.broadcastState();

        // Run at 250ms for a smoother display; tick() gates broadcasts on a
        // whole-second change so SQLite writes stay at ~1/sec.
        this.timerInterval = setInterval(() => {
            try {
                this.tick();
            } catch (e) {
                // An interval whose callback throws keeps firing every 250ms —
                // stop the clock instead of spinning on the error.
                console.error('Timer tick failed — pausing the clock', e);
                this.pauseTimer();
            }
        }, 250);
    }

    // The computer is going to sleep: nobody is playing. Depending on the system this
    // can also arrive after waking up, so go by when the clock was last seen running.
    public pauseForSleep() {
        const now = this.now();
        this.pauseTimer(now - this.lastTickMs > 2_000 ? this.lastTickMs : now);
    }

    public pauseTimer(at: number = this.now()) {
        if (this.isPaused) return;

        this.isPaused = true;

        // Reconcile the wall clock so the pause captures every elapsed second
        // since the last tick (ticks run at 250ms, so this is at most a
        // fraction of a second) — survivors' playtime at finalize depends on
        // this value.
        if (this.segmentStartMs !== null) {
            const elapsedSegment = Math.floor((at - this.segmentStartMs) / 1000);
            this.elapsedTime = this.elapsedAtSegmentStart + elapsedSegment;
            this.timeLeftInLevel = Math.max(0, this.timeLeftAtSegmentStart - elapsedSegment);
            this.segmentStartMs = null;
        }

        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
        if (this.powerSaveBlockerId !== null) {
            powerSaveBlocker.stop(this.powerSaveBlockerId);
            this.powerSaveBlockerId = null;
        }
        this.broadcastState();
    }

    public toggleTimer() {
        if (this.isPaused) {
            this.startTimer();
        } else {
            this.pauseTimer();
        }
    }

    private tick() {
        if (this.segmentStartMs === null) return;

        const now = this.now();
        if (now - this.lastTickMs > SLEEP_GAP_MS) {
            this.pauseForSleep();
            return;
        }
        this.lastTickMs = now;

        const elapsedSegment = Math.floor((now - this.segmentStartMs) / 1000);
        const prevTimeLeft = this.timeLeftInLevel;

        this.elapsedTime = this.elapsedAtSegmentStart + elapsedSegment;
        let newTimeLeft = this.timeLeftAtSegmentStart - elapsedSegment;

        // Roll over every level that has ended; a late tick can cross several. The
        // new segment starts exactly when the level did, so no time is lost.
        let rolledOver = false;
        while (newTimeLeft <= 0 && this.currentLevelIndex < this.levels.length - 1) {
            this.segmentStartMs += this.timeLeftAtSegmentStart * 1000;
            this.elapsedAtSegmentStart += this.timeLeftAtSegmentStart;
            this.currentLevelIndex++;
            this.timeLeftAtSegmentStart = this.levels[this.currentLevelIndex].duration;
            newTimeLeft += this.timeLeftAtSegmentStart;
            rolledOver = true;
        }
        if (newTimeLeft <= 0) {
            this.pauseTimer(); // final level finished
            return;
        }
        if (rolledOver) {
            this.emitSoundCue(this.levels[this.currentLevelIndex].isBreak ? 'break-start' : 'level-start');
        }

        // Warning cue: fire when we CROSS the 5s mark (a lagged tick may skip exactly 5).
        // Never on the tick that rolled over into a new level — that level just
        // began, warning about its end 5 seconds in is bogus.
        if (!rolledOver && prevTimeLeft > 5 && newTimeLeft <= 5) {
            this.emitSoundCue('level-warning');
        }

        const changed = newTimeLeft !== this.timeLeftInLevel;
        this.timeLeftInLevel = newTimeLeft;
        if (changed) this.broadcastState();
    }

    // Move the playhead within the current level. `seconds` = desired timeLeftInLevel.
    public setTimeLeftInLevel(seconds: number) {
        const cur = this.levels[this.currentLevelIndex];
        if (!cur) return;
        // NaN would poison timeLeftInLevel (Math.max/min propagate it) and the
        // saved snapshot until the next level change.
        if (!Number.isFinite(seconds)) return;
        this.timeLeftInLevel = Math.round(Math.max(0, Math.min(seconds, cur.duration)));
        if (!this.isPaused) {
            // Reconcile wall-clock time BEFORE re-anchoring, exactly like
            // bustPlayer(): anchorTimer() would otherwise take the stale
            // elapsedTime from the last tick and drop every second the main
            // process was stalled (OS suspend, long DB op) — understating
            // survivors' recorded playtime permanently.
            this.syncElapsed();
            this.anchorTimer();
        }
        this.broadcastState();
    }

    // Skip forward to the next level/break (no-op at the last level).
    public goToNextLevel() {
        if (this.currentLevelIndex >= this.levels.length - 1) return;
        this.currentLevelIndex++;
        this.timeLeftInLevel = this.levels[this.currentLevelIndex].duration;
        this.emitSoundCue(this.levels[this.currentLevelIndex].isBreak ? 'break-start' : 'level-start');
        if (!this.isPaused) {
            this.syncElapsed();
            this.anchorTimer();
        }
        this.broadcastState();
    }

    // Back: >10s into current level → restart current level; else → previous level start.
    public goToPreviousLevel() {
        const cur = this.levels[this.currentLevelIndex];
        if (!cur) return;
        const elapsedInLevel = cur.duration - this.timeLeftInLevel;
        if (elapsedInLevel > 10 || this.currentLevelIndex === 0) {
            this.timeLeftInLevel = cur.duration; // restart current
        } else {
            this.currentLevelIndex--; // start of previous
            this.timeLeftInLevel = this.levels[this.currentLevelIndex].duration;
        }
        if (!this.isPaused) {
            this.syncElapsed();
            this.anchorTimer();
        }
        this.broadcastState();
    }

    public reset() {
        this.pauseTimer();
        if (this.tournamentId) {
            devLog(`Archiving tournament ${this.tournamentId}`);
            archiveTournament(this.tournamentId);
            this.tournamentId = null;
        }

        this.clearInMemory();
        this.broadcastState();
    }

    public randomizeSeating(playersPerTable?: number) {
        if (this.unassignedPlayers.length === 0) return;

        // Adopt the requested table size globally: every downstream capacity
        // calculation (ensureSeatCapacity, merge, final-table collapse) uses
        // this.playersPerTable, so tables must never be built at a different
        // size than the one the math assumes. IPC input is not trusted — a
        // non-integer value would make doSeatPlayers bail after unassigned
        // players were already cleared, stranding them outside every list.
        if (
            playersPerTable !== undefined &&
            Number.isInteger(playersPerTable) &&
            playersPerTable > 0 &&
            playersPerTable <= MAX_PLAYERS_PER_TABLE
        ) {
            this.playersPerTable = playersPerTable;
        }
        const ppt = this.playersPerTable;
        devLog(`Randomizing seating for ${this.unassignedPlayers.length} unassigned players with ${ppt} per table...`);

        const playersToSeat = shuffle(this.unassignedPlayers);

        // If tables already exist (e.g. re-seating an unbusted player), fill the
        // emptiest tables first instead of rebuilding the whole seating chart.
        if (this.tables.length > 0) {
            this.ensureSeatCapacity();
            const moves: SeatMove[] = [];
            const remaining: Player[] = [];

            for (const player of playersToSeat) {
                const candidates = this.tables
                    .map((t) => ({
                        table: t,
                        count: t.seats.filter((s) => s.player).length,
                        emptySeat: t.seats.find((s) => s.player === null),
                    }))
                    .filter((c) => c.emptySeat)
                    .sort((a, b) => a.count - b.count);

                if (candidates.length === 0) {
                    remaining.push(player);
                    continue;
                }

                const target = candidates[0];
                target.emptySeat!.player = player;
                this.forgetElimination(player);
                moves.push({
                    playerName: player.name,
                    from: { kind: 'unassigned' },
                    to: {
                        kind: 'seat',
                        tableNumber: target.table.tableNumber,
                        seatNumber: target.emptySeat!.seatNumber,
                    },
                    reason: 'random',
                });
            }

            this.unassignedPlayers = remaining;
            this.broadcastMoves(moves);
            if (remaining.length === 0) this.checkTableHealth();
            this.broadcastState();
            return;
        }

        this.unassignedPlayers = []; // All will be seated
        this.doSeatPlayers(playersToSeat, ppt);
    }

    public seatPlayer(playerId: number, tableNumber: number, seatNumber: number) {
        const playerIdx = this.unassignedPlayers.findIndex((p) => p.id === playerId);
        if (playerIdx === -1) return;

        const table = this.tables.find((t) => t.tableNumber === tableNumber);
        if (!table) return;

        const seat = table.seats.find((s) => s.seatNumber === seatNumber);
        if (!seat || seat.player !== null) return;

        const [player] = this.unassignedPlayers.splice(playerIdx, 1);
        seat.player = player;
        this.forgetElimination(player);

        this.broadcastMoves([
            {
                playerName: player.name,
                from: { kind: 'unassigned' },
                to: { kind: 'seat', tableNumber, seatNumber },
                reason: 'manual',
            },
        ]);
        if (this.unassignedPlayers.length === 0) this.checkTableHealth();
        this.broadcastState();
    }

    // The player is back in play, so if they were un-busted that was no mistake:
    // their next elimination is a new one.
    private forgetElimination(player: Player) {
        if (player.id == null) return;
        delete this.bustElapsed[player.id];
        delete this.bustNumber[player.id];
    }

    private doSeatPlayers(players: Player[], playersPerTable: number) {
        if (!Number.isInteger(playersPerTable) || playersPerTable < 1) {
            // Degenerate table size (e.g. a corrupt saved playersPerTable):
            // Math.ceil(n/0) = Infinity would loop forever building tables.
            console.error('doSeatPlayers: invalid playersPerTable', playersPerTable);
            return;
        }
        const shuffledPlayers = shuffle(players);
        shuffledPlayers.forEach((p) => this.forgetElimination(p));

        // At least enough tables for everyone, and never more tables than players.
        const numTables = Math.min(
            Math.max(Math.ceil(shuffledPlayers.length / playersPerTable), Math.trunc(this.tableCount)),
            shuffledPlayers.length,
        );
        this.tables = [];

        // Balanced distribution calculation
        const totalPlayers = shuffledPlayers.length;
        const basePlayers = Math.floor(totalPlayers / numTables);
        const extraPlayers = totalPlayers % numTables;

        let currentPlayerIdx = 0;
        const moves: SeatMove[] = [];

        for (let i = 0; i < numTables; i++) {
            const tableSeats: Seat[] = [];
            // Calculate how many players in this table
            // First 'extraPlayers' tables get basePlayers + 1, rest get basePlayers
            const playersInThisTable = i < extraPlayers ? basePlayers + 1 : basePlayers;

            for (let j = 0; j < playersPerTable; j++) {
                if (j < playersInThisTable && currentPlayerIdx < shuffledPlayers.length) {
                    const player = shuffledPlayers[currentPlayerIdx++];
                    tableSeats.push({
                        seatNumber: j + 1,
                        player: player,
                    });
                    moves.push({
                        playerName: player.name,
                        from: { kind: 'unassigned' },
                        to: { kind: 'seat', tableNumber: i + 1, seatNumber: j + 1 },
                        reason: 'random',
                    });
                } else {
                    tableSeats.push({
                        seatNumber: j + 1,
                        player: null,
                    });
                }
            }
            this.tables.push({
                tableNumber: i + 1,
                seats: tableSeats,
            });
        }

        // Update counts. totalEntries must NOT be reset here: players can be
        // busted while still unassigned (before the first seating), and the
        // entry count is a persisted, displayed stat that includes them.
        // playersRemaining is every live player: the input array contains all
        // of them at this point (tables.length === 0 means nobody is seated),
        // so counting the input is exact.
        this.playersRemaining = shuffledPlayers.length;

        this.save();
        this.broadcastState();
        this.broadcastMoves(moves);
    }

    public bustPlayer(playerId: number) {
        let bustedPlayer: Player | null = null;
        const emptyTables = this.tables.filter((t) => t.seats.every((s) => s.player === null));

        for (const table of this.tables) {
            for (const seat of table.seats) {
                if (seat.player && seat.player.id === playerId) {
                    bustedPlayer = seat.player;
                    seat.player = null;
                    break;
                }
            }
            if (bustedPlayer) break;
        }

        // Unassigned players can bust too — most importantly this makes an
        // accidental un-bust reversible even when no seat is available.
        if (!bustedPlayer) {
            const idx = this.unassignedPlayers.findIndex((p) => p.id === playerId);
            if (idx !== -1) {
                [bustedPlayer] = this.unassignedPlayers.splice(idx, 1);
            }
        }

        if (bustedPlayer) {
            this.closeIfUnneeded(emptyTables);
            this.syncElapsed();
            this.playersRemaining--;
            // A record that is still there means the un-bust was a mistake (see
            // bustNumber): put the player back exactly where they were.
            if (!(playerId in this.bustNumber)) {
                this.bustNumber[playerId] = Math.max(0, ...Object.values(this.bustNumber)) + 1;
                this.bustElapsed[playerId] = this.elapsedTime;
            }
            const later = this.bustedPlayers.findIndex((p) => this.bustNumber[p.id!] > this.bustNumber[playerId]);
            this.bustedPlayers.splice(later === -1 ? this.bustedPlayers.length : later, 0, bustedPlayer);
            devLog(`Player ${bustedPlayer.name} busted and removed from seat.`);
            this.emitSoundCue('eliminate');
            this.checkTableHealth();
            this.broadcastState();
        }
    }

    public unbustPlayer(playerId: number) {
        const playerIndex = this.bustedPlayers.findIndex((p) => p.id === playerId);
        if (playerIndex !== -1) {
            const player = this.bustedPlayers[playerIndex];
            this.bustedPlayers.splice(playerIndex, 1);

            // Move to unassigned players
            this.unassignedPlayers.push(player);
            this.playersRemaining++;

            devLog(`Player ${player.name} unbusted and moved to unassigned.`);

            // If every seat is already taken (e.g. an auto-merge just filled the
            // room), open a fresh table so the player has somewhere to go —
            // otherwise the tournament would deadlock with an unseatable player.
            // Nobody else moves until the player really sits down: the un-bust
            // may be a mistake.
            this.ensureSeatCapacity();
            this.broadcastState();
        }
    }

    // Undo ensureSeatCapacity(): a table that was opened for an un-busted player goes
    // away again once there is another seat for them, or they are out after all.
    private closeIfUnneeded(emptyTables: Table[]) {
        for (const table of [...emptyTables].reverse()) {
            const others = this.tables.filter((t) => t !== table);
            const freeSeats = others.reduce((n, t) => n + t.seats.filter((s) => !s.player).length, 0);
            if (others.length > 0 && freeSeats >= this.unassignedPlayers.length) this.tables = others;
        }
    }

    // Refresh an in-memory player after a roster edit (name/nickname/photo).
    // The singleton holds its own copies in seats/unassigned/busted — without
    // this, broadcasts keep re-saving stale values, and a replaced photo file
    // (unlinked by updatePlayer) leaves a dangling path behind live references.
    public updatePlayerInfo(
        playerId: number,
        patch: { name?: string; nickname?: string | null; photo_path?: string | null },
    ) {
        let touched = false;
        const apply = (p: Player) => {
            if (p.id !== playerId) return;
            touched = true;
            if (patch.name !== undefined) p.name = patch.name;
            // The DB stores NULL for "none"; the in-memory Player uses undefined.
            if (patch.nickname !== undefined) p.nickname = patch.nickname ?? undefined;
            if (patch.photo_path !== undefined) p.photo_path = patch.photo_path ?? undefined;
        };
        for (const table of this.tables) {
            for (const seat of table.seats) {
                if (seat.player) apply(seat.player);
            }
        }
        for (const p of this.unassignedPlayers) apply(p);
        for (const p of this.bustedPlayers) apply(p);
        if (touched) this.broadcastState();
    }

    // Add empty tables until every unassigned player has a seat available.
    private ensureSeatCapacity() {
        if (this.tables.length === 0) return;
        // A degenerate playersPerTable would add 0-seat tables forever here
        // (the loop below never gains empty seats). Defense in depth on top
        // of the hydration clamp in applySavedRow().
        if (!Number.isInteger(this.playersPerTable) || this.playersPerTable < 1) {
            console.error('ensureSeatCapacity: invalid playersPerTable', this.playersPerTable);
            return;
        }
        let emptySeats = this.tables.reduce((n, t) => n + t.seats.filter((s) => !s.player).length, 0);
        while (emptySeats < this.unassignedPlayers.length) {
            const tableNumber = Math.max(...this.tables.map((t) => t.tableNumber)) + 1;
            const seats: Seat[] = [];
            for (let j = 0; j < this.playersPerTable; j++) {
                seats.push({ seatNumber: j + 1, player: null });
            }
            this.tables.push({ tableNumber, seats });
            devLog(`Opened table ${tableNumber} to make room for unassigned players.`);
            emptySeats += this.playersPerTable;
        }
    }

    private checkTableHealth() {
        if (!this.tables || this.tables.length === 0) return;

        // active players per table
        const tableCounts = this.tables.map((t) => t.seats.filter((s) => s.player).length);

        // Unassigned players count toward capacity: a merge or final-table
        // collapse must never remove seats that pending players still need.
        const totalActive = tableCounts.reduce((a, b) => a + b, 0) + this.unassignedPlayers.length;

        // -- FINAL TABLE SHUFFLE --
        // When everyone left fits on a single table, redraw all seats onto
        // table 1 (once). Takes precedence over merge/balance since it
        // collapses the field entirely. Requires >1 table so a tournament that
        // started on a single table isn't reshuffled on its first bust.
        if (
            this.shuffleFinalTable &&
            this.tables.length > 1 &&
            totalActive > 0 &&
            totalActive <= this.playersPerTable
        ) {
            this.collapseToFinalTable();
            return;
        }

        // -- AUTO MERGE CHECK --
        if (this.autoMerge && this.tables.length > 1) {
            // Can we fit everyone into N-1 tables? mergeTables() removes the
            // LAST table and redistributes into the others, so capacity must
            // come from those tables' actual seat counts — assuming
            // playersPerTable breaks when tables were built at a different
            // size (e.g. randomizeSeating adopted a new size mid-tournament).
            const possibleCapacity = this.tables.slice(0, -1).reduce((n, t) => n + t.seats.length, 0);
            if (totalActive <= possibleCapacity) {
                this.mergeTables();
                return; // Merging effectively rebalances, so return
            }
        }

        // -- AUTO BALANCE CHECK --
        if (this.autoBalance && this.tables.length > 1) {
            const minCount = Math.min(...tableCounts);
            const maxCount = Math.max(...tableCounts);

            if (maxCount - minCount >= 2) {
                devLog('Tables unbalanced! Balancing...');
                this.balanceTables();
            }
        }
    }

    private mergeTables() {
        devLog('Merging tables...');
        this.pauseTimer();

        // Strategy: Take the last table, move its active players to empty spots in other tables.
        // Then remove the last table.
        // Rinse and repeat if we could merge multiple times, but one step is fine per check.

        const tableToRemoveIndex = this.tables.length - 1;
        const tableToRemove = this.tables[tableToRemoveIndex];
        const moves: SeatMove[] = [];

        const playersToMove = tableToRemove.seats
            .filter((s) => s.player)
            .map((s) => ({ player: s.player!, fromSeat: s.seatNumber }));

        // Remove the table
        this.tables.splice(tableToRemoveIndex, 1);

        // Distribute players
        for (const { player, fromSeat } of playersToMove) {
            let seated = false;
            for (const table of this.tables) {
                // Find empty spot
                const emptySeat = table.seats.find((s) => s.player === null);
                if (emptySeat) {
                    moves.push({
                        playerName: player.name,
                        from: { kind: 'seat', tableNumber: tableToRemove.tableNumber, seatNumber: fromSeat },
                        to: { kind: 'seat', tableNumber: table.tableNumber, seatNumber: emptySeat.seatNumber },
                        reason: 'merge',
                    });

                    emptySeat.player = player;
                    seated = true;
                    break;
                }
            }
            if (!seated) {
                console.error('CRITICAL: Could not find seat for merged player', player.name);
                // Fallback: park the player in the unassigned pool instead of
                // silently dropping them from the tournament entirely.
                this.unassignedPlayers.push(player);
            }
        }

        this.broadcastMoves(moves);

        // Re-check health after merge (might need balancing now)
        this.checkTableHealth();
    }

    // Redraw the final table: gather every remaining seated player, shuffle
    // them, and reseat them all on a single table (number 1). Called once from
    // checkTableHealth when the field first collapses to one table's worth.
    private collapseToFinalTable() {
        devLog('Final table reached — redrawing seats...');
        this.pauseTimer();

        const active: { player: Player; from: SeatLocation }[] = [];
        for (const table of this.tables) {
            for (const seat of table.seats) {
                if (seat.player) {
                    active.push({
                        player: seat.player,
                        from: { kind: 'seat', tableNumber: table.tableNumber, seatNumber: seat.seatNumber },
                    });
                }
            }
        }
        // Pending players get drawn into the final table too — the capacity
        // check in checkTableHealth already counted them.
        for (const player of this.unassignedPlayers) {
            active.push({ player, from: { kind: 'unassigned' } });
        }
        this.unassignedPlayers = [];
        active.forEach(({ player }) => this.forgetElimination(player));

        const shuffled = shuffle(active);

        const seats: Seat[] = [];
        for (let j = 0; j < this.playersPerTable; j++) {
            seats.push({ seatNumber: j + 1, player: j < shuffled.length ? shuffled[j].player : null });
        }
        this.tables = [{ tableNumber: 1, seats }];

        const moves: SeatMove[] = shuffled.map((entry, j) => ({
            playerName: entry.player.name,
            from: entry.from,
            to: { kind: 'seat', tableNumber: 1, seatNumber: j + 1 },
            reason: 'final-table',
        }));
        this.broadcastMoves(moves);
    }

    private balanceTables() {
        // Simple balancing: take from max table, give to min table.
        // Repeat until balanced.
        // Balanced means max - min <= 1.

        // Only pause the clock if a move can actually happen. With mixed table
        // sizes (randomizeSeating can adopt a new playersPerTable
        // mid-tournament) the min-count table can be physically full and no
        // other table may have a free seat — pausing here would stop a live
        // clock for a no-op rebalance the operator can't even see.
        const counts = this.tables.map((t) => t.seats.filter((s) => s.player).length);
        const maxCount = Math.max(...counts);
        const canMove = this.tables.some(
            (t) => t.seats.filter((s) => s.player).length < maxCount && t.seats.some((s) => s.player === null),
        );
        if (!canMove) return;

        // Like merge and final-table, players are never moved with the blinds
        // clock running — the operator restarts it once everyone is settled.
        this.pauseTimer();

        let loops = 0;
        const moves: SeatMove[] = [];

        while (loops < 100) {
            // Safety break
            const tableCounts = this.tables.map((t) => ({
                id: t.tableNumber,
                count: t.seats.filter((s) => s.player).length,
                table: t,
            }));

            tableCounts.sort((a, b) => a.count - b.count); // Ascending
            const minTable = tableCounts[0];
            const maxTable = tableCounts[tableCounts.length - 1];

            if (maxTable.count - minTable.count <= 1) break;

            // Move one player off the fullest table. Prefer the smallest
            // table, but with mixed table sizes (randomizeSeating can adopt a
            // new playersPerTable mid-tournament) the min-count table can be
            // physically full — fall back to the next-smallest table with an
            // empty seat instead of giving up and leaving the clock paused.
            const target = tableCounts.find(
                (tc) => tc !== maxTable && tc.count < maxTable.count && tc.table.seats.some((s) => s.player === null),
            );
            // Draw who has to move: always taking the lowest seat would pick on
            // the same people all night.
            const [playerToMoveSeat] = shuffle(maxTable.table.seats.filter((s) => s.player));
            const targetSeat = target?.table.seats.find((s) => s.player === null);

            if (target && playerToMoveSeat && playerToMoveSeat.player && targetSeat) {
                devLog(`Moving ${playerToMoveSeat.player.name} from Table ${maxTable.id} to Table ${target.id}`);

                moves.push({
                    playerName: playerToMoveSeat.player.name,
                    from: { kind: 'seat', tableNumber: maxTable.id, seatNumber: playerToMoveSeat.seatNumber },
                    to: { kind: 'seat', tableNumber: target.id, seatNumber: targetSeat.seatNumber },
                    reason: 'balance',
                });

                targetSeat.player = playerToMoveSeat.player;
                playerToMoveSeat.player = null;
            } else {
                console.error('Could not balance tables despite count mismatch');
                break;
            }
            loops++;
        }
        if (moves.length > 0) {
            this.broadcastMoves(moves);
        }
    }

    private save() {
        if (!this.tournamentId) return;
        try {
            updateTournamentState(this.tournamentId, this.getStateForSave());
            this.saveFailed = false;
        } catch (e) {
            // Never let a DB hiccup escape: save() runs inside the timer tick's
            // catch (which pauses and broadcasts) and inside broadcastState, so
            // a throw here would turn a transient write failure into an
            // unhandled exception out of the interval callback.
            console.error('Failed to persist tournament state', e);
            // The next broadcast tells the operator, and every later save retries.
            this.saveFailed = true;
        }
    }

    // Flush the live tournament to its DB row on demand (no-op when idle).
    // Used by the backup export so the archive captures the state as of the
    // moment of export, not the last broadcast.
    public persist() {
        this.save();
    }

    private broadcastState() {
        this.save();
        const state = this.getState();
        for (const window of this.windows) {
            if (!window.isDestroyed()) {
                window.webContents.send('timer-update', state);
            }
        }
    }

    private broadcastMoves(moves: SeatMove[]) {
        if (moves.length === 0) return;
        for (const window of this.windows) {
            if (!window.isDestroyed()) {
                window.webContents.send('seat-moves-notification', moves);
            }
        }
    }

    public getState(): TournamentState {
        // Players are sanitized (no email/PII) before leaving the main
        // process — the same rule as persisted snapshots applies to every
        // window, including the projector.
        return {
            id: this.tournamentId ?? undefined,
            currentLevelIndex: this.currentLevelIndex,
            timeLeftInLevel: this.timeLeftInLevel,
            isPaused: this.isPaused,
            playersRemaining: this.playersRemaining,
            totalEntries: this.totalEntries,
            nextLevel: this.levels[this.currentLevelIndex + 1],
            currentLevel: this.levels[this.currentLevelIndex],
            levels: this.levels,
            tables: this.tables.map((t) => ({
                tableNumber: t.tableNumber,
                seats: t.seats.map((s) => ({
                    seatNumber: s.seatNumber,
                    player: s.player ? this.sanitizePlayer(s.player) : null,
                })),
            })),
            unassignedPlayers: this.unassignedPlayers.map((p) => this.sanitizePlayer(p)),
            bustedPlayers: this.bustedPlayers.map((p) => this.sanitizePlayer(p)),
            isActive: !!this.tournamentId,
            name: this.name,
            autoBalance: this.autoBalance,
            autoMerge: this.autoMerge,
            shuffleFinalTable: this.shuffleFinalTable,
            startingChips: this.startingChips,
            timeUntilNextBreak: this.computeTimeUntilNextBreak(),
            elapsedTime: this.elapsedTime,
            prizes: this.prizes,
            entryFee: this.entryFee,
            currency: this.currency,
            saveFailed: this.saveFailed,
        };
    }

    private prizeForPlace(place: number): number {
        return this.prizes.find((p) => p.place === place)?.amount ?? 0;
    }

    // Players still in the tournament (seated or waiting to be seated). They take
    // the top places; their relative order is decided by the operator at finalize.
    private getSurvivors(): Player[] {
        const seated = this.tables.flatMap((t) => t.seats.map((s) => s.player).filter((p): p is Player => p !== null));
        return [...seated, ...this.unassignedPlayers];
    }

    // Everyone in finishing order. Survivors come first, by seating; eliminated
    // players follow, last one out first. The operator can correct the order within
    // each group: players they leave out keep their relative order after the others,
    // so nobody is ever dropped.
    private rankPlayers(survivorIds: number[] = [], eliminatedIds: number[] = []): StandingRow[] {
        const inOrder = (players: Player[], ids: number[]) => {
            const rank = (p: Player) => {
                const index = ids.indexOf(p.id!);
                return index === -1 ? ids.length : index;
            };
            return [...players].sort((a, b) => rank(a) - rank(b)); // stable
        };
        const survivors = inOrder(this.getSurvivors(), survivorIds);
        const eliminated = inOrder([...this.bustedPlayers].reverse(), eliminatedIds);

        return [...survivors, ...eliminated].map((p, i) => {
            const isSurvivor = i < survivors.length;
            return {
                place: i + 1,
                playerId: p.id!,
                name: p.name,
                photoPath: p.photo_path ?? null,
                playtimeSec: isSurvivor ? this.elapsedTime : (this.bustElapsed[p.id!] ?? this.elapsedTime),
                prize: this.prizeForPlace(i + 1),
                isSurvivor,
            };
        });
    }

    // Provisional standings for the finalize dialog.
    public getStandings(): StandingRow[] {
        return this.rankPlayers();
    }

    // Persist final results and archive, in the order the operator confirmed (see
    // rankPlayers). Returns the archived tournament id, or null if there was nothing
    // to finalize.
    public finalize(survivorIds: number[], eliminatedIds: number[] = []): number | null {
        if (!this.tournamentId) return null;
        this.pauseTimer();

        const results = this.rankPlayers(survivorIds, eliminatedIds)
            .filter((r) => r.playerId != null)
            .map((r) => ({
                player_id: r.playerId,
                place: r.place,
                playtime_sec: r.playtimeSec,
                prize: r.prize,
                entry_fee: this.entryFee,
            }));

        const archivedId = this.tournamentId;
        // One transaction: results + archive must not be separable (a crash
        // in between would resume a "finished" tournament on next launch).
        finalizeTournament(archivedId, results);
        this.tournamentId = null;
        this.clearInMemory();
        this.broadcastState();
        return archivedId;
    }

    // Clear the live singleton without archiving (archiving is handled by the
    // caller — either reset() or finalize()).
    private clearInMemory() {
        this.levels = [];
        this.tables = [];
        this.unassignedPlayers = [];
        this.bustedPlayers = [];
        this.playersRemaining = 0;
        this.totalEntries = 0;
        this.currentLevelIndex = 0;
        this.timeLeftInLevel = 0;
        this.name = '';
        this.playersPerTable = 9;
        this.tableCount = 0;
        this.autoBalance = true;
        this.autoMerge = true;
        this.shuffleFinalTable = false;
        this.startingChips = 0;
        this.elapsedTime = 0;
        this.prizes = [];
        this.entryFee = 0;
        this.currency = '';
        this.bustElapsed = {};
        this.bustNumber = {};
        this.saveFailed = false;
    }

    private computeTimeUntilNextBreak(): number | null {
        if (this.levels.length === 0) return null;
        const current = this.levels[this.currentLevelIndex];
        if (current?.isBreak) return 0;
        let total = this.timeLeftInLevel;
        for (let i = this.currentLevelIndex + 1; i < this.levels.length; i++) {
            if (this.levels[i].isBreak) return total;
            total += this.levels[i].duration;
        }
        return null;
    }
}

export const tournamentManager = new TournamentManager();
