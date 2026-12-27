import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { BrowserWindow } from 'electron';

// The engine imports electron (BrowserWindow type, powerSaveBlocker) and the
// db layer (which opens SQLite inside Electron's userData). Both are mocked so
// the pure tournament logic can run under plain Node.
vi.mock('electron', () => ({
    BrowserWindow: class {},
    powerSaveBlocker: { start: vi.fn(() => 1), stop: vi.fn() },
    app: { isPackaged: true }, // silences devLog output in test runs
}));

vi.mock('../electron/db', () => ({
    getRunningTournament: vi.fn(() => undefined),
    getTournamentById: vi.fn(() => undefined),
    createTournament: vi.fn(() => 1),
    updateTournamentState: vi.fn(),
    archiveTournament: vi.fn(),
    setActiveTournament: vi.fn(),
    finalizeTournament: vi.fn(),
}));

import { TournamentManager, shuffle } from '../electron/tournament';
import type { TournamentRow } from '../electron/db';
import type { Level, Player, Prize } from '../shared/types';
import { bustedPlaces } from '../src/utils/place';
import {
    archiveTournament,
    createTournament,
    finalizeTournament,
    updateTournamentState,
    getTournamentById,
    getRunningTournament,
    setActiveTournament,
} from '../electron/db';

// Runs on Date, which fake timers control: vi.setSystemTime() simulates a stall.
const newManager = () => new TournamentManager(() => Date.now());

// The tests describe a tournament with positional arguments, as the engine used to.
function initialize(
    manager: TournamentManager,
    window: BrowserWindow,
    levels: Level[],
    players: Player[],
    playersPerTable: number,
    name: string,
    autoBalance: boolean,
    autoMerge: boolean,
    shuffleFinalTable: boolean,
    startingChips: number,
    prizes: Prize[],
    meta: { entryFee: number; currency: string; structureId: number; structureName: string },
    tableCount?: number,
) {
    manager.addWindow(window);
    manager.initialize(
        {
            levels,
            players,
            playersPerTable,
            name,
            autoBalance,
            autoMerge,
            shuffleFinalTable,
            startingChips,
            prizes,
            entryFee: meta.entryFee,
            lastEntryLevel: 1,
            rebuy: { price: 20, chips: 5000, lastLevel: 1 },
            addOn: { price: 10, chips: 3000, lastLevel: null },
            currency: meta.currency,
            tableCount,
        },
        { id: meta.structureId, name: meta.structureName },
    );
}

function fakeWindow(): BrowserWindow {
    return {
        on: vi.fn(),
        isDestroyed: () => false,
        webContents: { send: vi.fn() },
    } as unknown as BrowserWindow;
}

function savedRow(row: Partial<TournamentRow>): TournamentRow {
    return {
        id: 1,
        name: 'Saved',
        status: 'running',
        state: null,
        entry_fee: 0,
        currency: 'EUR',
        structure_id: null,
        structure_name: null,
        ...row,
    };
}

// Email is deliberately present: every broadcast/snapshot must sanitize it
// away (see toPlayer()).
function makePlayers(n: number): Player[] {
    return Array.from({ length: n }, (_, i) => ({
        id: i + 1,
        name: `Player ${i + 1}`,
        email: `p${i + 1}@example.com`,
    }));
}

interface SetupOptions {
    players?: number;
    playersPerTable?: number;
    autoBalance?: boolean;
    autoMerge?: boolean;
    shuffleFinalTable?: boolean;
    prizes?: Prize[];
}

function setup(opts: SetupOptions = {}) {
    const manager = newManager();
    initialize(
        manager,
        fakeWindow(),
        [
            { smallBlind: 100, bigBlind: 200, duration: 900 },
            { smallBlind: 200, bigBlind: 400, duration: 900 },
        ],
        makePlayers(opts.players ?? 10),
        opts.playersPerTable ?? 9,
        'Test Tournament',
        opts.autoBalance ?? true,
        opts.autoMerge ?? true,
        opts.shuffleFinalTable ?? false,
        10000,
        opts.prizes ?? [],
        { entryFee: 50, currency: 'EUR', structureId: 1, structureName: 'Turbo' },
    );
    manager.randomizeSeating();
    return manager;
}

function seatedCount(manager: TournamentManager): number {
    return manager.getState().tables.reduce((n, t) => n + t.seats.filter((s) => s.player).length, 0);
}

function tableCounts(manager: TournamentManager): number[] {
    return manager.getState().tables.map((t) => t.seats.filter((s) => s.player).length);
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe('shuffle', () => {
    it('returns a permutation of the input without mutating it', () => {
        const input = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
        const copy = [...input];
        const result = shuffle(input);
        expect(input).toEqual(copy);
        expect(result).toHaveLength(input.length);
        expect([...result].sort((a, b) => a - b)).toEqual(copy);
    });

    it('lets every item stay where it is, which an unfair draw would not', () => {
        expect(shuffle([1, 2, 3, 4, 5], () => 0.999)).toEqual([1, 2, 3, 4, 5]);
    });
});

describe('seating', () => {
    it('seats all players across the derived number of tables', () => {
        const manager = setup({ players: 10, playersPerTable: 9 });
        const state = manager.getState();
        expect(state.tables).toHaveLength(2);
        expect(state.unassignedPlayers).toHaveLength(0);
        expect(seatedCount(manager)).toBe(10);
        // Balanced 5/5, not 9/1.
        expect(tableCounts(manager)).toEqual([5, 5]);
    });

    it('seatPlayer: manual placement, occupied-seat and unknown-target refusal', () => {
        const manager = setup({ players: 10, playersPerTable: 5, autoMerge: false, autoBalance: false });
        // Un-bust someone to get an unassigned player.
        manager.bustPlayer(1);
        manager.unbustPlayer(1);
        expect(manager.getState().unassignedPlayers.map((p) => p.id)).toEqual([1]);

        // Unknown table → no-op.
        manager.seatPlayer(1, 99, 1);
        expect(manager.getState().unassignedPlayers).toHaveLength(1);
        // Occupied seat → refused.
        const occupied = manager.getState().tables[0].seats.find((s) => s.player)!;
        manager.seatPlayer(1, 1, occupied.seatNumber);
        expect(manager.getState().unassignedPlayers).toHaveLength(1);
        expect(
            manager.getState().tables[0].seats.find((s) => s.seatNumber === occupied.seatNumber)!.player!.id,
        ).not.toBe(1);
        // Empty seat (wherever the bust left it — the shuffle decides the table)
        // → seated.
        const empty = manager
            .getState()
            .tables.flatMap((t) =>
                t.seats.filter((s) => !s.player).map((s) => ({ tableNumber: t.tableNumber, seatNumber: s.seatNumber })),
            )
            .at(0)!;
        manager.seatPlayer(1, empty.tableNumber, empty.seatNumber);
        const state = manager.getState();
        expect(state.unassignedPlayers).toHaveLength(0);
        expect(
            state.tables
                .find((t) => t.tableNumber === empty.tableNumber)!
                .seats.find((s) => s.seatNumber === empty.seatNumber)!.player!.id,
        ).toBe(1);
    });
});

describe('moving a player who has a seat', () => {
    const seatsOf = (manager: TournamentManager) =>
        manager.getState().tables.map((table) => table.seats.map((seat) => seat.player?.id ?? null));

    it('moves them to a free seat and leaves everyone else where they are', () => {
        const manager = setup({ players: 6, playersPerTable: 5 }); // three at each table
        const window = fakeWindow();
        manager.addWindow(window);
        manager.startTimer();
        const [first, second] = seatsOf(manager);
        manager.seatPlayer(first[0]!, 2, 5);
        // Uneven by two, but the operator wants it so.
        expect(seatsOf(manager)).toEqual([
            [null, ...first.slice(1)],
            [...second.slice(0, 4), first[0]],
        ]);
        expect(manager.getState()).toMatchObject({ isPaused: false, undo: { action: 'move' }, playersRemaining: 6 });
        expect(window.webContents.send).toHaveBeenLastCalledWith('onSeatMoves', [
            {
                playerName: `Player ${first[0]}`,
                from: { kind: 'seat', tableNumber: 1, seatNumber: 1 },
                to: { kind: 'seat', tableNumber: 2, seatNumber: 5 },
                reason: 'manual',
            },
        ]);
        manager.pauseTimer();

        manager.undo(manager.getState().undo!.id);
        expect(seatsOf(manager)).toEqual([first, second]);
    });

    it('refuses a seat that is taken, their own, or not there, and someone who is out', () => {
        const manager = setup({ players: 7, playersPerTable: 5, autoMerge: false, autoBalance: false });
        const [first, second] = seatsOf(manager);
        const [out, ...others] = first.filter((id) => id !== null);
        manager.bustPlayer(out);
        const before = manager.getState();
        manager.seatPlayer(others[0], 2, second.findIndex((id) => id !== null) + 1);
        manager.seatPlayer(others[0], 1, first.indexOf(others[0]) + 1);
        manager.seatPlayer(others[0], 9, 1);
        manager.seatPlayer(others[0], 1, 9);
        manager.seatPlayer(out, 1, 1);
        expect(manager.getState()).toEqual(before);
    });
});

describe('bust / unbust', () => {
    it('moves a player to bustedPlayers and back', () => {
        const manager = setup({ players: 10, playersPerTable: 5, autoMerge: false, autoBalance: false });
        manager.bustPlayer(3);
        let state = manager.getState();
        expect(state.bustedPlayers.map((p) => p.id)).toEqual([3]);
        expect(state.playersRemaining).toBe(9);

        manager.unbustPlayer(3);
        state = manager.getState();
        expect(state.bustedPlayers).toHaveLength(0);
        expect(state.playersRemaining).toBe(10);
        expect(state.unassignedPlayers.map((p) => p.id)).toEqual([3]);
    });

    it('can bust a player who is still unassigned (reversible un-bust)', () => {
        const manager = setup({ players: 10, playersPerTable: 5, autoMerge: false, autoBalance: false });
        manager.bustPlayer(3);
        manager.unbustPlayer(3); // now unassigned
        manager.bustPlayer(3); // must not be a silent no-op
        const state = manager.getState();
        expect(state.bustedPlayers.map((p) => p.id)).toEqual([3]);
        expect(state.unassignedPlayers).toHaveLength(0);
        expect(state.playersRemaining).toBe(9);
    });

    it('records a new playtime for a player who came back and was seated again', () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
        try {
            vi.setSystemTime(0);
            const manager = setup({ players: 5, playersPerTable: 9, autoMerge: false, autoBalance: false });
            manager.startTimer();
            vi.advanceTimersByTime(10_000);
            manager.bustPlayer(2); // playtime 10s
            manager.unbustPlayer(2);
            manager.randomizeSeating();
            manager.startTimer();
            vi.advanceTimersByTime(10_000); // total elapsed now 20s
            manager.bustPlayer(2);
            const playtime = manager.getStandings().find((r) => r.playerId === 2)!.playtimeSec;
            expect(playtime).toBe(20);
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('auto-merge', () => {
    it('collapses to fewer tables when the field fits', () => {
        const manager = setup({ players: 10, playersPerTable: 9 });
        manager.bustPlayer(1); // 9 active fit on one 9-seat table
        const state = manager.getState();
        expect(state.tables).toHaveLength(1);
        expect(seatedCount(manager)).toBe(9);
    });

    it('un-busting after a merge into a full room does not deadlock (C1)', () => {
        const manager = setup({ players: 10, playersPerTable: 9 });
        manager.bustPlayer(1); // merge → one full 9/9 table
        expect(manager.getState().tables).toHaveLength(1);

        manager.unbustPlayer(1); // room is full — must open a table
        const state = manager.getState();
        const emptySeats = state.tables.reduce((n, t) => n + t.seats.filter((s) => !s.player).length, 0);
        expect(emptySeats).toBeGreaterThanOrEqual(state.unassignedPlayers.length);
        expect(state.playersRemaining).toBe(10);

        manager.randomizeSeating(); // and the player can actually sit down
        expect(manager.getState().unassignedPlayers).toHaveLength(0);
        expect(seatedCount(manager)).toBe(10);
    });

    it('never merges away seats that unassigned players still need', () => {
        const manager = setup({ players: 10, playersPerTable: 9 });
        manager.bustPlayer(1); // merge to one table
        manager.unbustPlayer(1); // new table opened, player unassigned (10 total again)
        // Health check must not immediately merge the fresh table away:
        // 9 seated + 1 unassigned = 10 > 9 seats.
        expect(manager.getState().tables.length).toBeGreaterThan(1);
    });

    // Saved by versions in which the table size could change during a tournament.
    function withMixedTables(sizes: { seats: number; players: number }[], playersPerTable: number) {
        let id = 0;
        const tables = sizes.map(({ seats, players }, i) => ({
            tableNumber: i + 1,
            seats: Array.from({ length: seats }, (_, j) => ({
                seatNumber: j + 1,
                player: j < players ? makePlayers(id + 1)[id++] : null,
            })),
        }));
        const state = JSON.stringify({ tables, playersPerTable, autoMerge: true, autoBalance: true, totalEntries: id });
        vi.mocked(getRunningTournament).mockReturnValueOnce(savedRow({ state }));
        const manager = newManager();
        manager.load();
        return manager;
    }

    it('counts the seats that are really there when tables have different sizes', () => {
        const manager = withMixedTables(
            [
                { seats: 5, players: 5 },
                { seats: 5, players: 5 },
            ],
            9,
        );
        // Nine players do not fit on one table of five, whatever playersPerTable says.
        manager.bustPlayer(1);
        expect(tableCounts(manager)).toEqual([4, 5]);
        expect(manager.getState().unassignedPlayers).toEqual([]);
    });

    it('does not move players back and forth when a small table is full', () => {
        const manager = withMixedTables(
            [
                { seats: 9, players: 6 },
                { seats: 9, players: 5 },
                { seats: 2, players: 2 },
            ],
            9,
        );
        const main = { send: vi.fn(), on: vi.fn(), isDestroyed: () => false };
        manager.addWindow({ ...main, webContents: main } as unknown as BrowserWindow);
        manager.bustPlayer(12); // out of the small table
        const moves = main.send.mock.calls.filter((c) => c[0] === 'onSeatMoves').flatMap((c) => c[1] as object[]);
        expect(moves.length).toBeLessThanOrEqual(2);
        expect(seatedCount(manager)).toBe(12);
    });
});

describe('auto-balance', () => {
    it('rebalances when tables differ by 2+ and pauses the clock', () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
        try {
            vi.setSystemTime(0);
            const manager = setup({ players: 10, playersPerTable: 5, autoMerge: false });
            // The clock must actually be running first, otherwise "isPaused"
            // asserts nothing about balanceTables' pause.
            manager.startTimer();
            expect(manager.getState().isPaused).toBe(false);

            // Bust two players from the same table to force a 3/5 imbalance.
            const state = manager.getState();
            const firstTable = state.tables[0];
            const ids = firstTable.seats.filter((s) => s.player).map((s) => s.player!.id);
            manager.bustPlayer(ids[0]);
            manager.bustPlayer(ids[1]);

            const counts = tableCounts(manager);
            expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
            expect(manager.getState().isPaused).toBe(true);
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('final table', () => {
    it('collapses everyone onto table 1 when the field fits one table', () => {
        const manager = setup({ players: 10, playersPerTable: 9, shuffleFinalTable: true, autoMerge: false });
        manager.bustPlayer(1); // 9 left → final table
        const state = manager.getState();
        expect(state.tables).toHaveLength(1);
        expect(state.tables[0].tableNumber).toBe(1);
        expect(seatedCount(manager)).toBe(9);
        expect(state.unassignedPlayers).toHaveLength(0);
    });

    describe('with a player waiting for a seat', () => {
        // Two tables of five. The draw decides who sits where, so go by table, not by id.
        function twoTables() {
            const options = { shuffleFinalTable: true, autoMerge: false, autoBalance: false };
            const manager = setup({ players: 10, playersPerTable: 5, ...options });
            const [a, b] = manager.getState().tables.map((t) => t.seats.map((s) => s.player!.id));
            return { manager, a, b };
        }
        const playersAt = (manager: TournamentManager) =>
            manager.getState().tables.map((t) => t.seats.flatMap((s) => (s.player ? [s.player.id] : [])).sort());

        it('draws them into the final table too', () => {
            const { manager, a, b } = twoTables();
            for (const id of [a[0], b[0], a[1], b[1]]) manager.bustPlayer(id);
            manager.unbustPlayer(a[0]);
            manager.bustPlayer(a[2]);
            expect(manager.getState().tables).toHaveLength(2);
            manager.bustPlayer(b[2]); // 4 seated + 1 waiting = 5: they fit on one table
            expect(playersAt(manager)).toEqual([[a[0], a[3], a[4], b[3], b[4]].sort()]);
            expect(manager.getState().unassignedPlayers).toEqual([]);
        });

        it('keeps a seat for them when the other table is already empty', () => {
            const { manager, a, b } = twoTables();
            for (const id of a.slice(0, 4)) manager.bustPlayer(id);
            manager.unbustPlayer(a[0]);
            manager.bustPlayer(a[4]);
            manager.bustPlayer(b[0]);
            expect(playersAt(manager)).toEqual([b.slice(1).sort()]);
            manager.randomizeSeating();
            expect(playersAt(manager)).toEqual([[a[0], ...b.slice(1)].sort()]);
        });
    });
});

describe('standings and prizes', () => {
    const prizes: Prize[] = [
        { place: 1, amount: 500 },
        { place: 3, amount: 200 },
    ];

    it('shows the busted players in the places of the standings', () => {
        const manager = setup({ players: 12, playersPerTable: 6, autoMerge: false, autoBalance: false });
        const expectPlaces = (expected: [playerId: number, place: number][]) => {
            const shown = bustedPlaces(manager.getState()).map(({ player, place }) => [player.id, place]);
            const ranked = manager.getStandings().filter((row) => !row.isSurvivor);
            expect(shown).toEqual(ranked.map((row) => [row.playerId, row.place]));
            expect(shown).toEqual(expected);
        };
        expectPlaces([]);

        for (const id of [4, 9, 2]) manager.bustPlayer(id);
        const threeOut: [number, number][] = [
            [2, 10],
            [9, 11],
            [4, 12],
        ];
        expectPlaces(threeOut);

        // Back in the tournament but without a seat: already counts as playing.
        manager.unbustPlayer(9);
        expectPlaces([
            [2, 11],
            [4, 12],
        ]);
        // A mistake, corrected: the old place again.
        manager.bustPlayer(9);
        expectPlaces(threeOut);

        // Seated again before going out: a new place.
        manager.unbustPlayer(4);
        manager.randomizeSeating();
        manager.bustPlayer(4);
        expectPlaces([
            [4, 10],
            [2, 11],
            [9, 12],
        ]);

        // Down to nobody.
        for (const id of [1, 3, 5, 6, 7, 8, 10, 11, 12]) manager.bustPlayer(id);
        expectPlaces([12, 11, 10, 8, 7, 6, 5, 3, 1, 4, 2, 9].map((id, i) => [id, i + 1]));
    });

    it('orders busted players by reverse elimination and maps prizes by place (gaps preserved)', () => {
        const manager = setup({ players: 4, playersPerTable: 9, prizes });
        manager.bustPlayer(1); // first out → 4th place
        manager.bustPlayer(2); // second out → 3rd place

        const standings = manager.getStandings();
        expect(standings.map((r) => r.place)).toEqual([1, 2, 3, 4]);

        const byPlace = new Map(standings.map((r) => [r.place, r]));
        expect(byPlace.get(3)!.playerId).toBe(2);
        expect(byPlace.get(4)!.playerId).toBe(1);
        // Prize gap: place 2 gets nothing, place 3 keeps its 200.
        expect(byPlace.get(1)!.prize).toBe(500);
        expect(byPlace.get(2)!.prize).toBe(0);
        expect(byPlace.get(3)!.prize).toBe(200);

        expect(byPlace.get(1)!.isSurvivor).toBe(true);
        expect(byPlace.get(4)!.isSurvivor).toBe(false);
    });

    it('finalize writes one result row per player in operator order and archives', () => {
        const manager = setup({ players: 4, playersPerTable: 9, prizes });
        manager.bustPlayer(1);
        manager.bustPlayer(2);

        // Operator says player 4 beat player 3.
        const archivedId = manager.finalize([4, 3]);
        expect(archivedId).toBe(1);
        // finalize persists results and archives atomically in one db call.
        expect(finalizeTournament).toHaveBeenCalledTimes(1);

        const [tournamentId, rows] = vi.mocked(finalizeTournament).mock.calls[0];
        expect(tournamentId).toBe(1);
        const byPlace = new Map(rows.map((r) => [r.place, r]));
        expect(byPlace.get(1)!.player_id).toBe(4);
        expect(byPlace.get(2)!.player_id).toBe(3);
        expect(byPlace.get(3)!.player_id).toBe(2);
        expect(byPlace.get(4)!.player_id).toBe(1);
        expect(byPlace.get(1)!.prize).toBe(500);
        expect(byPlace.get(2)!.prize).toBe(0);
        expect(byPlace.get(3)!.prize).toBe(200);
        expect(rows.every((r) => r.entry_fee === 50)).toBe(true);

        // Singleton cleared.
        const state = manager.getState();
        expect(state.isActive).toBe(false);
        expect(state.tables).toHaveLength(0);
    });

    it('falls back to seating order for survivor ids the operator did not order', () => {
        const manager = setup({ players: 3, playersPerTable: 9, prizes });
        // Survivor rows from getStandings are pre-ordered by seating.
        const seatingOrder = manager
            .getStandings()
            .filter((r) => r.isSurvivor)
            .map((r) => r.playerId);

        const archivedId = manager.finalize([]); // no operator input at all
        expect(archivedId).toBe(1);
        const [, rows] = vi.mocked(finalizeTournament).mock.calls[0];
        expect(rows).toHaveLength(3);
        expect(new Set(rows.map((r) => r.place))).toEqual(new Set([1, 2, 3]));
        // Assert the actual order, not just the place set: a reversed/arbitrary
        // fallback would still pass the set check.
        const byPlace = new Map(rows.map((r) => [r.place, r.player_id]));
        expect(byPlace.get(1)).toBe(seatingOrder[0]);
        expect(byPlace.get(2)).toBe(seatingOrder[1]);
        expect(byPlace.get(3)).toBe(seatingOrder[2]);
    });
});

describe('timer / elapsed time', () => {
    it('reconciles elapsedTime and timeLeftInLevel on pause between ticks', () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
        try {
            vi.setSystemTime(0);
            const manager = setup({ players: 4, playersPerTable: 9 });
            manager.startTimer();
            vi.advanceTimersByTime(1000); // a few ticks; Date.now() = 1_000
            expect(manager.getState().elapsedTime).toBe(1);

            // The wall clock ran on but no tick fired (main process blocked,
            // system suspend, …). Pausing must capture every elapsed second —
            // survivors' playtime at finalize depends on this.
            vi.setSystemTime(15_900);
            manager.pauseTimer();
            const state = manager.getState();
            expect(state.elapsedTime).toBe(15);
            expect(state.timeLeftInLevel).toBe(885);
        } finally {
            vi.useRealTimers();
        }
    });

    it('does not double-count overshoot when a tick spans a level boundary', () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
        try {
            vi.setSystemTime(0);
            const manager = setup({ players: 4, playersPerTable: 9 });
            manager.startTimer();
            vi.advanceTimersByTime(890_000);
            expect(manager.getState().elapsedTime).toBe(890);

            // Stall until 905s: level 1 (900s) crossed with a 5s overshoot.
            vi.setSystemTime(905_000);
            vi.advanceTimersByTime(250);
            expect(manager.getState().currentLevelIndex).toBe(1);
            expect(manager.getState().timeLeftInLevel).toBe(895);

            vi.setSystemTime(906_000);
            vi.advanceTimersByTime(250);
            // Without the overshoot fix this reads 911 — the 5 overshoot
            // seconds were counted a second time against the re-anchored
            // segment.
            expect(manager.getState().elapsedTime).toBe(906);
            expect(manager.getState().timeLeftInLevel).toBe(894);
        } finally {
            vi.useRealTimers();
        }
    });

    it('startTimer without a live tournament does not run the clock', () => {
        const manager = newManager();
        manager.startTimer();
        expect(manager.getState().isPaused).toBe(true);
    });

    it('goes on after the last level, so later eliminations get their own playtime', () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
        try {
            vi.setSystemTime(0);
            const manager = setup({ players: 4, playersPerTable: 9 }); // two levels of 900 s
            const playtime = (id: number) => manager.getStandings().find((r) => r.playerId === id)!.playtimeSec;
            manager.startTimer();
            vi.advanceTimersByTime(1_860_000);
            expect(manager.getState()).toMatchObject({ isPaused: false, timeLeftInLevel: 0, elapsedTime: 1860 });
            manager.bustPlayer(1);
            vi.advanceTimersByTime(60_000);
            manager.bustPlayer(2);
            expect([playtime(1), playtime(2)]).toEqual([1860, 1920]);

            // A pause does not count, and neither the level nor its time changes.
            manager.pauseTimer();
            vi.advanceTimersByTime(600_000);
            manager.startTimer();
            vi.advanceTimersByTime(5_000);
            expect(manager.getState()).toMatchObject({
                isPaused: false,
                timeLeftInLevel: 0,
                elapsedTime: 1925,
                currentLevelIndex: 1,
            });

            // The operator can still give the last level more time.
            manager.setTimeLeftInLevel(300);
            vi.advanceTimersByTime(10_000);
            expect(manager.getState()).toMatchObject({ timeLeftInLevel: 290, elapsedTime: 1935 });
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('sanitization', () => {
    it('strips email from both the broadcast state and the persisted snapshot', () => {
        const manager = setup({ players: 4 });
        const state = manager.getState();
        const anySeated = state.tables[0].seats.find((s) => s.player)!.player!;
        expect(anySeated.name).toBeTruthy();
        expect('email' in anySeated).toBe(false);

        const lastSave = vi.mocked(updateTournamentState).mock.calls.at(-1)![1];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const savedPlayer = (lastSave as any).tables[0].seats.find((s: any) => s.player).player;
        expect('email' in savedPlayer).toBe(false);
    });
});

describe('seating edge cases', () => {
    it('busting before the first seating keeps totalEntries intact', () => {
        const manager = newManager();
        initialize(
            manager,
            fakeWindow(),
            [{ smallBlind: 100, bigBlind: 200, duration: 900 }],
            makePlayers(10),
            9,
            'Test Tournament',
            true,
            true,
            false,
            10000,
            [],
            { entryFee: 50, currency: 'EUR', structureId: 1, structureName: 'Turbo' },
        );
        manager.bustPlayer(1); // player is still unassigned — a "no-show" bust
        manager.randomizeSeating();
        const state = manager.getState();
        // totalEntries must stay 10 (it is persisted and shown in history);
        // playersRemaining tracks the 9 live players.
        expect(state.totalEntries).toBe(10);
        expect(state.playersRemaining).toBe(9);
        expect(seatedCount(manager)).toBe(9);
    });
});

describe('switchTournament', () => {
    it('aborts without pausing/saving the live clock when the target is not running', () => {
        // Fake timers so the started interval cannot leak into later tests and
        // call save() at arbitrary moments.
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
        try {
            const manager = setup({ players: 4 });
            manager.startTimer();
            expect(manager.getState().isPaused).toBe(false);

            vi.mocked(updateTournamentState).mockClear();
            expect(() => manager.switchTournament(42)).toThrow('not running'); // getTournamentById is mocked → undefined

            expect(manager.getState().isPaused).toBe(false);
            // The stale save() must not have been flushed either.
            expect(updateTournamentState).not.toHaveBeenCalled();
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('reloadFromDb (backup import)', () => {
    it('discards the live tournament without archiving or writing through the old id', () => {
        const manager = setup({ players: 4 });
        expect(manager.getState().isActive).toBe(true);

        vi.mocked(updateTournamentState).mockClear();
        manager.reloadFromDb();

        // The old row must be neither archived nor overwritten — after a backup
        // import its id belongs to freshly imported data.
        expect(archiveTournament).not.toHaveBeenCalled();
        expect(updateTournamentState).not.toHaveBeenCalled();

        // No running tournament in the (mocked) DB → singleton ends up empty.
        const state = manager.getState();
        expect(state.isActive).toBe(false);
        expect(state.tables).toHaveLength(0);
        expect(state.bustedPlayers).toHaveLength(0);
    });
});

describe('state hydration hardening', () => {
    it('clamps a non-positive playersPerTable so seating cannot loop forever', () => {
        const manager = newManager();
        initialize(
            manager,
            fakeWindow(),
            [{ smallBlind: 100, bigBlind: 200, duration: 900 }],
            makePlayers(10),
            0, // invalid — would make Math.ceil(n/0) = Infinity loop forever
            'Test Tournament',
            true,
            true,
            false,
            10000,
            [],
            { entryFee: 50, currency: 'EUR', structureId: 1, structureName: 'Turbo' },
        );
        manager.randomizeSeating();
        const state = manager.getState();
        expect(state.tables).toHaveLength(2);
        expect(seatedCount(manager)).toBe(10);
        for (const table of state.tables) {
            expect(table.seats).toHaveLength(9);
        }
    });

    it('applies sane defaults to a snapshot missing core fields', () => {
        // A legacy/hand-edited row without currentLevelIndex/timeLeft/etc.
        // must not hydrate into undefined/NaN fields.
        vi.mocked(getRunningTournament).mockImplementationOnce(() =>
            savedRow({
                id: 7,
                name: 'Legacy',
                state: JSON.stringify({ levels: [{ smallBlind: 100, bigBlind: 200, duration: 900 }] }),
            }),
        );
        const manager = newManager();
        manager.load();
        const state = manager.getState();
        expect(state.isActive).toBe(true);
        expect(state.currentLevelIndex).toBe(0);
        expect(state.timeLeftInLevel).toBe(900);
        expect(state.totalEntries).toBe(0);
        expect(state.playersRemaining).toBe(0);
    });

    it('clamps a corrupt playersPerTable restored from a snapshot (0 → 9)', () => {
        const manager = setup({ players: 10, playersPerTable: 5, autoMerge: false, autoBalance: false });
        manager.bustPlayer(1);
        // Corrupt the persisted snapshot the way a hand-edit would — `??`
        // alone only catches null/undefined, not 0.
        const savedState = vi.mocked(updateTournamentState).mock.calls.at(-1)![1];
        const corrupt = JSON.parse(JSON.stringify(savedState));
        corrupt.playersPerTable = 0;
        vi.mocked(getTournamentById).mockImplementationOnce(() =>
            savedRow({
                id: 1,
                name: 'Test Tournament',
                status: 'running',
                state: JSON.stringify(corrupt),
            }),
        );
        // A FRESH manager so switchTournament actually rehydrates — on the live
        // manager the matching id short-circuits and applySavedRow never runs.
        const restored = newManager();
        restored.switchTournament(1);

        // unbust → opening tables would add 0-seat tables forever without
        // the clamp (the loop never gains empty seats).
        restored.unbustPlayer(1);
        const state = restored.getState();
        expect(state.unassignedPlayers.map((p) => p.id)).toEqual([1]);
        for (const table of state.tables) {
            expect(table.seats.length).toBeGreaterThan(0);
        }
        restored.randomizeSeating();
        expect(seatedCount(restored)).toBe(10);
    });
});

describe('updatePlayerInfo (roster edit while running)', () => {
    it('refreshes name/photo across seats, unassigned and busted lists', () => {
        const manager = setup({ players: 5, playersPerTable: 9, autoMerge: false, autoBalance: false });
        manager.bustPlayer(2);
        manager.bustPlayer(3);
        manager.unbustPlayer(3); // player 3 is now unassigned

        manager.updatePlayerInfo(1, { name: 'Renamed', photo_path: '/new/path.png' });
        const state = manager.getState();
        const seated1 = state.tables.flatMap((t) => t.seats).find((s) => s.player?.id === 1)?.player;
        expect(seated1?.name).toBe('Renamed');
        expect(seated1?.photo_path).toBe('/new/path.png');

        manager.updatePlayerInfo(1, { photo_path: null });
        const without = manager
            .getState()
            .tables.flatMap((t) => t.seats)
            .find((s) => s.player?.id === 1)?.player;
        expect(without?.name).toBe('Renamed');
        expect(without?.photo_path).toBeUndefined();

        manager.updatePlayerInfo(2, { name: 'Busted Renamed' });
        expect(manager.getState().bustedPlayers.find((p) => p.id === 2)?.name).toBe('Busted Renamed');

        // Untouched players keep their values.
        expect(state.unassignedPlayers.find((p) => p.id === 3)?.name).toBe('Player 3');
    });
});

describe('state persistence round-trip', () => {
    it('preserves bustElapsed (playtime) across save → restore so a late finalize is correct', () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
        try {
            vi.setSystemTime(0);
            const manager = setup({ players: 5, playersPerTable: 9, autoMerge: false, autoBalance: false });
            manager.startTimer();
            vi.advanceTimersByTime(30_000);
            manager.pauseTimer();
            manager.bustPlayer(2); // player 2's playtime = 30s, recorded in bustElapsed

            // Rehydrate the persisted snapshot like a restart/switch would.
            const savedState = vi.mocked(updateTournamentState).mock.calls.at(-1)![1];
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const row = { id: 1, name: 'Test Tournament', status: 'running', state: JSON.stringify(savedState) } as any;
            vi.mocked(getTournamentById).mockReturnValueOnce(row);

            // A FRESH manager so switchTournament actually rehydrates via
            // applySavedRow (the live manager's matching id short-circuits).
            const restored = newManager();
            restored.switchTournament(1);
            expect(restored.getState().playersRemaining).toBe(4);

            restored.finalize(
                restored
                    .getStandings()
                    .filter((r) => r.isSurvivor)
                    .map((r) => r.playerId),
            );
            const [, rows] = vi.mocked(finalizeTournament).mock.calls.at(-1)!;
            expect(rows.find((r) => r.player_id === 2)!.playtime_sec).toBe(30);
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('reset (archive without results)', () => {
    it('archives the row, writes no results, and clears the singleton', () => {
        const manager = setup({ players: 5, playersPerTable: 9 });
        manager.bustPlayer(2);
        expect(manager.getState().isActive).toBe(true);

        manager.reset();

        expect(archiveTournament).toHaveBeenCalledWith(1);
        // Unlike finalize(), the stop path records no per-player results.
        expect(finalizeTournament).not.toHaveBeenCalled();

        const state = manager.getState();
        expect(state.isActive).toBe(false);
        expect(state.tables).toHaveLength(0);
        expect(state.bustedPlayers).toHaveLength(0);
        expect(state.playersRemaining).toBe(0);
        expect(state.levels).toHaveLength(0);
    });
});

describe('level controls', () => {
    it('skips forward (no-op at the last level) and re-anchors the running clock', () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
        try {
            vi.setSystemTime(0);
            const manager = setup({ players: 4 });
            manager.startTimer();
            vi.advanceTimersByTime(10_000);

            manager.goToNextLevel();
            const state = manager.getState();
            expect(state.currentLevelIndex).toBe(1);
            expect(state.timeLeftInLevel).toBe(900);

            // The clock must keep counting from the new level's start.
            vi.advanceTimersByTime(60_000);
            expect(manager.getState().elapsedTime).toBe(70);
            expect(manager.getState().timeLeftInLevel).toBe(840);

            // At the last level skip is a no-op.
            manager.goToNextLevel();
            expect(manager.getState().currentLevelIndex).toBe(1);
        } finally {
            vi.useRealTimers();
        }
    });

    it('goes back: restarts the level when >10s in, otherwise jumps to the previous level', () => {
        const manager = setup({ players: 4 });

        // Fresh level (0s in): "back" at index 0 restarts the current level.
        manager.goToPreviousLevel();
        expect(manager.getState().currentLevelIndex).toBe(0);
        expect(manager.getState().timeLeftInLevel).toBe(900);

        manager.goToNextLevel(); // now on level 2
        manager.setTimeLeftInLevel(895); // 5s into level 2 (< 10s)

        manager.goToPreviousLevel();
        expect(manager.getState().currentLevelIndex).toBe(0);
        expect(manager.getState().timeLeftInLevel).toBe(900);

        // >10s into a level: restart it instead of jumping back.
        manager.goToNextLevel();
        manager.setTimeLeftInLevel(870); // 30s in
        manager.goToPreviousLevel();
        expect(manager.getState().currentLevelIndex).toBe(1);
        expect(manager.getState().timeLeftInLevel).toBe(900);
    });

    it('skips one level when two people skip it at once', () => {
        const manager = setup({ players: 4 });
        const { currentLevelIndex } = manager.getState();
        manager.goToNextLevel(currentLevelIndex);
        const { undo } = manager.getState();
        manager.goToNextLevel(currentLevelIndex);
        manager.goToPreviousLevel(currentLevelIndex);
        expect(manager.getState()).toMatchObject({ currentLevelIndex: currentLevelIndex + 1, undo });
    });

    it('goes back once when two people go back at once', () => {
        const manager = setup({ players: 4 });
        manager.goToNextLevel();
        manager.setTimeLeftInLevel(500);
        manager.goToPreviousLevel(1, 501); // the state is a second old on the way
        expect(manager.getState()).toMatchObject({ currentLevelIndex: 1, timeLeftInLevel: 900 });
        manager.goToPreviousLevel(1, 500); // would now go to the level before
        expect(manager.getState()).toMatchObject({ currentLevelIndex: 1, timeLeftInLevel: 900 });
        manager.goToPreviousLevel(1, 900); // someone who saw the restart
        expect(manager.getState()).toMatchObject({ currentLevelIndex: 0 });
    });

    it('does not set the time of a level nobody saw', () => {
        const manager = setup({ players: 4 });
        manager.goToNextLevel();
        manager.setTimeLeftInLevel(30, 0);
        expect(manager.getState().timeLeftInLevel).toBe(900);
        manager.setTimeLeftInLevel(30, 1);
        expect(manager.getState().timeLeftInLevel).toBe(30);
    });

    it('setTimeLeftInLevel clamps to [0, level duration]', () => {
        const manager = setup({ players: 4 });
        manager.setTimeLeftInLevel(300);
        expect(manager.getState().timeLeftInLevel).toBe(300);
        manager.setTimeLeftInLevel(-5);
        expect(manager.getState().timeLeftInLevel).toBe(0);
        manager.setTimeLeftInLevel(10_000);
        expect(manager.getState().timeLeftInLevel).toBe(900);
    });

    it('resumes cleanly after a pause, counting only the running segments', () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
        try {
            vi.setSystemTime(0);
            const manager = setup({ players: 4 });
            manager.startTimer();
            vi.advanceTimersByTime(15_000);
            manager.pauseTimer();
            expect(manager.getState().elapsedTime).toBe(15);

            // 60s of wall-clock pause time must not count toward the tournament.
            vi.advanceTimersByTime(60_000);
            manager.startTimer();
            vi.advanceTimersByTime(3_000);

            const state = manager.getState();
            expect(state.elapsedTime).toBe(18);
            expect(state.timeLeftInLevel).toBe(882);
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('round-5 hardening', () => {
    it('shuffle is a deterministic permutation for a fixed rng', () => {
        // The biased sort-shuffle the engine used before also passes a bare
        // "is a permutation" check, so pin the output for a known sequence.
        const input = [1, 2, 3, 4, 5];
        const seq = [0.1, 0.9, 0.3, 0.7];
        let i = 0;
        const rng = () => seq[i++ % seq.length];
        const first = shuffle(input, rng);
        i = 0;
        const second = shuffle(input, rng);
        expect(first).toEqual(second);
        expect(input).toEqual([1, 2, 3, 4, 5]); // not mutated
        expect([...first].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
    });

    it('rejects a null/non-object saved state without half-hydrating the singleton', () => {
        vi.mocked(getTournamentById).mockImplementationOnce(() =>
            savedRow({
                id: 99,
                name: 'Corrupt',
                status: 'running',
                state: 'null',
            }),
        );
        const manager = newManager();
        vi.spyOn(console, 'error').mockImplementationOnce(() => {});
        expect(() => manager.switchTournament(99)).toThrow('cannot be read');

        const state = manager.getState();
        expect(state.isActive).toBe(false);
        expect(state.levels).toHaveLength(0);
        expect(state.tables).toHaveLength(0);
    });

    it('startTimer is a no-op with an empty level list (no elapsedTime inflation)', () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
        try {
            vi.setSystemTime(0);
            vi.mocked(getTournamentById).mockImplementationOnce(() =>
                savedRow({
                    id: 5,
                    name: 'Empty',
                    status: 'running',
                    state: JSON.stringify({ levels: [] }),
                }),
            );
            const manager = newManager();
            manager.switchTournament(5);
            manager.startTimer();
            vi.advanceTimersByTime(60_000);

            const state = manager.getState();
            expect(state.isPaused).toBe(true);
            expect(state.elapsedTime).toBe(0);
        } finally {
            vi.useRealTimers();
        }
    });

    it('falls back to the Tournaments row entry_fee when the snapshot predates it', () => {
        vi.mocked(getTournamentById).mockImplementationOnce(() =>
            savedRow({
                id: 6,
                name: 'Legacy',
                status: 'running',
                entry_fee: 75,
                state: JSON.stringify({ levels: [{ smallBlind: 1, bigBlind: 2, duration: 60 }] }),
            }),
        );
        const manager = newManager();
        manager.switchTournament(6);
        expect(manager.getState().entryFee).toBe(75);
    });

    it('caps an absurd playersPerTable rather than allocating unbounded seats', () => {
        const manager = newManager();
        initialize(
            manager,
            fakeWindow(),
            [{ smallBlind: 100, bigBlind: 200, duration: 900 }],
            makePlayers(4),
            1_000_000,
            'Test Tournament',
            false,
            false,
            false,
            10000,
            [],
            { entryFee: 0, currency: 'EUR', structureId: 1, structureName: 'S' },
        );
        manager.randomizeSeating();
        const state = manager.getState();
        expect(state.tables).toHaveLength(1);
        expect(state.tables[0].seats.length).toBe(9); // clamped to the default
    });

    it('setTimeLeftInLevel ignores NaN instead of poisoning the clock', () => {
        const manager = setup({ players: 4 });
        manager.setTimeLeftInLevel(NaN);
        expect(manager.getState().timeLeftInLevel).toBe(900);
    });

    it('sanitizes email out of unassigned and busted lists too', () => {
        const manager = setup({ players: 5, playersPerTable: 9, autoMerge: false, autoBalance: false });
        manager.bustPlayer(2);
        manager.unbustPlayer(3); // player 3 → unassigned

        const state = manager.getState();
        const everyPlayer: Player[] = [
            ...state.tables.flatMap((t) => t.seats.map((s) => s.player)),
            ...state.unassignedPlayers,
            ...state.bustedPlayers,
        ].filter((p): p is Player => p !== null);
        expect(everyPlayer.length).toBeGreaterThan(0);
        for (const p of everyPlayer) {
            expect('email' in p).toBe(false);
        }
    });
});

describe('round-6 hardening', () => {
    it('coerces wrong-typed snapshot containers instead of wedging the engine', () => {
        vi.mocked(getTournamentById).mockImplementationOnce(() =>
            savedRow({
                id: 11,
                name: 'Corrupt',
                status: 'running',
                state: JSON.stringify({
                    levels: [{ smallBlind: 100, bigBlind: 200, duration: 900 }],
                    tables: {}, // was accepted by `state.tables || []`
                    unassignedPlayers: 'nope',
                    bustedPlayers: 3,
                    prizes: {},
                }),
            }),
        );
        const manager = newManager();
        manager.switchTournament(11);

        const state = manager.getState();
        expect(state.isActive).toBe(true);
        expect(state.tables).toEqual([]);
        expect(state.unassignedPlayers).toEqual([]);
        expect(state.bustedPlayers).toEqual([]);
        expect(state.prizes).toEqual([]);
        // every later call threw on `.map`
        // / `.find` before the fix, wedging every window and the timer.
        expect(() => manager.getState()).not.toThrow();
        expect(() => manager.getStandings()).not.toThrow();
    });

    it('preserves stalled wall-clock time when skipping a level', () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
        try {
            vi.setSystemTime(0);
            const manager = setup({ players: 4 });
            manager.startTimer();

            // Main process stalls (OS suspend / long DB op): the wall clock
            // jumps but no tick runs.
            vi.setSystemTime(600_000);
            manager.goToNextLevel();
            vi.advanceTimersByTime(1_000);

            const state = manager.getState();
            expect(state.currentLevelIndex).toBe(1);
            // Without syncElapsed() before the re-anchor this reads 1 — the 600
            // stalled seconds would be dropped from survivors' playtime.
            expect(state.elapsedTime).toBe(601);
        } finally {
            vi.useRealTimers();
        }
    });

    it('computes time until the next break and null when none remains', () => {
        const manager = newManager();
        initialize(
            manager,
            fakeWindow(),
            [
                { smallBlind: 100, bigBlind: 200, duration: 900 },
                { smallBlind: 0, bigBlind: 0, duration: 300, isBreak: true },
                { smallBlind: 200, bigBlind: 400, duration: 900 },
            ],
            makePlayers(4),
            9,
            'Break Test',
            true,
            false,
            false,
            10000,
            [],
            { entryFee: 0, currency: 'EUR', structureId: 1, structureName: 'S' },
        );
        manager.randomizeSeating();

        expect(manager.getState().timeUntilNextBreak).toBe(900);
        manager.goToNextLevel(); // now on the break
        expect(manager.getState().timeUntilNextBreak).toBe(0);
        manager.goToNextLevel(); // level 3 — no break ahead
        expect(manager.getState().timeUntilNextBreak).toBeNull();
    });

    it('broadcasts the restored state so already-registered windows update', () => {
        const win = fakeWindow();
        vi.mocked(getRunningTournament).mockReturnValueOnce(
            savedRow({
                id: 21,
                name: 'Resumed',
                status: 'running',
                state: JSON.stringify({
                    levels: [{ smallBlind: 1, bigBlind: 2, duration: 60 }],
                    tables: [],
                    unassignedPlayers: [],
                    bustedPlayers: [],
                }),
            }),
        );
        const manager = newManager();
        manager.addWindow(win); // sends an immediate (empty) snapshot first
        vi.mocked(win.webContents.send).mockClear();

        manager.load();

        const calls = vi.mocked(win.webContents.send).mock.calls;
        const last = calls[calls.length - 1];
        expect(last[0]).toBe('onTournamentState');

        expect(last[1].id).toBe(21);
    });
});

// Each of these guards a rule that could be broken without any other test failing.
describe('rules the operator relies on', () => {
    const START = 1_700_000_000_000;
    const LEVELS = [
        { smallBlind: 100, bigBlind: 200, duration: 60 },
        { smallBlind: 0, bigBlind: 0, duration: 60, isBreak: true },
        { smallBlind: 200, bigBlind: 400, duration: 60 },
    ];

    // A window that records what it is sent.
    function recordingWindow() {
        const send = vi.fn();
        const closeHandlers: (() => void)[] = [];
        const window = {
            on: (event: string, handler: () => void) => {
                if (event === 'closed') closeHandlers.push(handler);
            },
            isDestroyed: () => false,
            webContents: { send },
        } as unknown as BrowserWindow;
        const received = (channel: string) => send.mock.calls.filter((c) => c[0] === channel).map((c) => c[1]);
        return { window, received, close: () => closeHandlers.forEach((h) => h()) };
    }

    function start(players: number, options: SetupOptions = {}) {
        const main = recordingWindow();
        const manager = newManager();
        manager.setPrimaryWindow(main.window);
        initialize(
            manager,
            main.window,
            LEVELS,
            makePlayers(players),
            options.playersPerTable ?? 9,
            'Rules',
            options.autoBalance ?? false,
            options.autoMerge ?? false,
            options.shuffleFinalTable ?? false,
            10000,
            options.prizes ?? [],
            { entryFee: 50, currency: 'EUR', structureId: 1, structureName: 'S' },
        );
        manager.randomizeSeating();
        return { manager, main };
    }

    const savedState = () => JSON.parse(JSON.stringify(vi.mocked(updateTournamentState).mock.calls.at(-1)![1]));
    const seatedAt = (manager: TournamentManager, table: number) =>
        manager.getState().tables[table].seats.flatMap((s) => (s.player ? [s.player.id] : []));

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'], now: START });
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('records how long an eliminated player played, not how long the tournament lasted', () => {
        const { manager } = start(3);
        manager.startTimer();
        vi.advanceTimersByTime(20_000);
        manager.bustPlayer(1);
        vi.advanceTimersByTime(30_000);
        const playtime = Object.fromEntries(manager.getStandings().map((r) => [r.playerId, r.playtimeSec]));
        expect(playtime).toEqual({ 1: 20, 2: 50, 3: 50 });
    });

    it('counts time the app was stalled when a player busts or a level is restarted', () => {
        const { manager } = start(3);
        manager.startTimer();
        vi.setSystemTime(START + 30_000); // no tick ran
        manager.bustPlayer(1);
        expect(manager.getStandings().at(-1)!.playtimeSec).toBe(30);
        vi.setSystemTime(START + 45_000);
        manager.goToPreviousLevel();
        expect(manager.getState().elapsedTime).toBe(45);
    });

    it('counts time up to the moment the clock is paused', () => {
        const { manager } = start(3);
        manager.startTimer();
        vi.setSystemTime(START + 12_000); // no tick ran
        manager.pauseTimer();
        expect(manager.getState()).toMatchObject({ elapsedTime: 12, timeLeftInLevel: 48, isPaused: true });
    });

    it('loses no time when levels end between two ticks', () => {
        const { manager } = start(3);
        manager.startTimer();
        // Ticks that run late by 0.9 s, as on a busy computer.
        for (let i = 0; i < 100; i++) {
            vi.setSystemTime(Date.now() + 900);
            vi.advanceTimersByTime(250);
        }
        expect(manager.getState()).toMatchObject({ elapsedTime: 115, currentLevelIndex: 1, timeLeftInLevel: 5 });
    });

    describe('when the computer sleeps', () => {
        const HOUR = 3_600_000;

        it('pauses at the moment it goes to sleep', () => {
            const { manager } = start(3);
            manager.startTimer();
            vi.advanceTimersByTime(20_000);
            manager.pauseForSleep();
            vi.setSystemTime(Date.now() + HOUR);
            vi.advanceTimersByTime(5_000);
            expect(manager.getState()).toMatchObject({
                isPaused: true,
                elapsedTime: 20,
                timeLeftInLevel: 40,
                currentLevelIndex: 0,
            });
        });

        it.each(['only learns about it after waking up', 'is never told'])('pauses even if the app %s', (how) => {
            const { manager, main } = start(3);
            manager.startTimer();
            vi.advanceTimersByTime(20_000);
            vi.setSystemTime(Date.now() + HOUR);
            if (how === 'is never told') vi.advanceTimersByTime(250);
            else manager.pauseForSleep();
            expect(manager.getState()).toMatchObject({
                isPaused: true,
                elapsedTime: 20,
                timeLeftInLevel: 40,
                currentLevelIndex: 0,
            });
            expect(main.received('onSoundCue')).toEqual([]);
        });
    });

    it('is not affected when the system clock is changed', () => {
        vi.useRealTimers();
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date', 'performance'], now: START });
        const manager = new TournamentManager(); // the clock the app really uses
        initialize(manager, fakeWindow(), LEVELS, makePlayers(3), 9, 'Clock', false, false, false, 1000, [], {
            entryFee: 0,
            currency: 'EUR',
            structureId: 1,
            structureName: 'S',
        });
        manager.randomizeSeating();
        manager.startTimer();
        vi.advanceTimersByTime(10_000);
        for (const change of [-3_600_000, 7_200_000]) {
            vi.setSystemTime(Date.now() + change);
            vi.advanceTimersByTime(5_000);
        }
        expect(manager.getState()).toMatchObject({ isPaused: false, elapsedTime: 20, timeLeftInLevel: 40 });
    });

    it('resumes a clock that a dialog paused, even while someone waits for a seat', () => {
        const { manager } = start(3);
        manager.startTimer();
        manager.bustPlayer(1);
        manager.unbustPlayer(1);
        expect(manager.getState().isPaused).toBe(false);
        manager.pauseTimer(); // the finalize dialog opens
        manager.startTimer(); // and is cancelled
        expect(manager.getState().isPaused).toBe(false);
    });

    it('brings prizes, waiting players, chips and options back after a restart', () => {
        const prizes = [
            { place: 1, amount: 300 },
            { place: 3, amount: 50 },
        ];
        const { manager } = start(6, { prizes, playersPerTable: 3, shuffleFinalTable: true });
        manager.updatePlayerInfo(1, { nickname: 'Ace', photo_path: '/photos/1.jpg' });
        manager.bustPlayer(1);
        manager.unbustPlayer(1);
        expect(manager.getState().unassignedPlayers.map((p) => p.id)).toEqual([1]);

        vi.mocked(getRunningTournament).mockReturnValueOnce(
            savedRow({
                id: 1,
                name: 'Rules',
                status: 'running',
                state: JSON.stringify(savedState()),
            }),
        );
        const restored = newManager();
        restored.load();
        expect(restored.getState()).toMatchObject({
            prizes,
            startingChips: 10000,
            autoBalance: false,
            autoMerge: false,
            shuffleFinalTable: true,
            entryFee: 50,
            currency: 'EUR',
            unassignedPlayers: [{ id: 1, nickname: 'Ace', photo_path: '/photos/1.jpg' }],
        });
        expect(restored.getStandings().map((r) => r.prize)).toEqual([300, 0, 50, 0, 0, 0]);
    });

    describe('correcting a mistake', () => {
        const prizes = [
            { place: 1, amount: 500 },
            { place: 2, amount: 300 },
            { place: 3, amount: 200 },
        ];
        const seating = (manager: TournamentManager) =>
            manager.getState().tables.map((t) => t.seats.map((s) => s.player?.id ?? null));

        it('gives a player un-busted by mistake their own place, prize and playtime back', () => {
            const { manager } = start(7, { prizes });
            for (const id of [7, 6, 5, 4, 3]) {
                manager.startTimer();
                vi.advanceTimersByTime(10_000);
                manager.bustPlayer(id);
            }
            const before = manager.getStandings();
            manager.unbustPlayer(7);
            manager.unbustPlayer(5);
            manager.bustPlayer(7);
            manager.bustPlayer(5);
            expect(manager.getStandings()).toEqual(before);
            expect(before.at(-1)).toMatchObject({ playerId: 7, place: 7, prize: 0, playtimeSec: 10 });
        });

        it('still knows about the mistake after a restart', () => {
            const { manager } = start(5, { prizes });
            for (const id of [5, 4, 3]) manager.bustPlayer(id);
            const before = manager.getStandings();
            manager.unbustPlayer(5);
            vi.mocked(getRunningTournament).mockReturnValueOnce(
                savedRow({
                    id: 1,
                    name: 'Rules',
                    status: 'running',
                    state: JSON.stringify(savedState()),
                }),
            );
            const restored = newManager();
            restored.load();
            restored.bustPlayer(5);
            expect(restored.getStandings().map((r) => [r.place, r.playerId])).toEqual(
                before.map((r) => [r.place, r.playerId]),
            );
        });

        it('treats a player who was seated again as newly eliminated', () => {
            const { manager } = start(5, { prizes });
            for (const id of [5, 4]) manager.bustPlayer(id);
            manager.unbustPlayer(5);
            manager.randomizeSeating();
            manager.bustPlayer(5);
            expect(
                manager
                    .getStandings()
                    .filter((r) => !r.isSurvivor)
                    .map((r) => r.playerId),
            ).toEqual([5, 4]);
        });

        it('moves nobody when a player is un-busted into a full room by mistake', () => {
            const { manager, main } = start(10, {
                playersPerTable: 9,
                autoMerge: true,
                autoBalance: true,
                shuffleFinalTable: true,
            });
            manager.bustPlayer(1); // nine left: final table
            const before = seating(manager);
            const moves = main.received('onSeatMoves').length;

            manager.unbustPlayer(1);
            expect(manager.getState().tables).toHaveLength(2); // room to sit down
            expect(seating(manager)[0]).toEqual(before[0]);
            manager.bustPlayer(1);
            expect(seating(manager)).toEqual(before);
            expect(main.received('onSeatMoves')).toHaveLength(moves);

            // If they really are back, the tables are evened out once they sit down.
            manager.unbustPlayer(1);
            manager.randomizeSeating();
            expect(tableCounts(manager)).toEqual([5, 5]);
        });

        it('does not redraw the final table when the wrong player was busted', () => {
            const { manager, main } = start(10, {
                playersPerTable: 9,
                autoMerge: true,
                autoBalance: true,
                shuffleFinalTable: true,
            });
            manager.bustPlayer(1); // a mistake: it was player 2
            const before = seating(manager);
            const moves = main.received('onSeatMoves').length;

            manager.unbustPlayer(1);
            manager.bustPlayer(2);
            expect(seating(manager)).toEqual(before.map((table) => table.map((id) => (id === 2 ? null : id))));
            manager.randomizeSeating();
            expect(seating(manager)).toEqual(before.map((table) => table.map((id) => (id === 2 ? 1 : id))));
            expect(main.received('onSeatMoves')).toHaveLength(moves + 1); // only player 1 sits down
        });

        it('still draws the final table when the last player of the other table goes out', () => {
            const { manager, main } = start(10, { playersPerTable: 9, shuffleFinalTable: true });
            manager.bustPlayer(seatedAt(manager, 1)[0]);
            const last = main.received('onSeatMoves').at(-1) as { reason: string }[];
            expect(last[0].reason).toBe('final-table');
        });

        it('saves the order the operator confirms, for eliminated players too', () => {
            const { manager } = start(5, { prizes });
            for (const id of [5, 4, 3]) manager.bustPlayer(id); // 4 and 3 were busted in the wrong order
            manager.finalize([2, 1], [4, 3]); // 5 is left out and keeps last place
            const [, rows] = vi.mocked(finalizeTournament).mock.calls.at(-1)!;
            expect(rows.map((r) => [r.place, r.player_id, r.prize])).toEqual([
                [1, 2, 500],
                [2, 1, 300],
                [3, 4, 200],
                [4, 3, 0],
                [5, 5, 0],
            ]);
        });

        it('reads eliminations saved by versions without an elimination number', () => {
            const { manager } = start(5);
            for (const id of [5, 4]) manager.bustPlayer(id);
            const { bustNumber, ...old } = savedState();
            expect(bustNumber).toEqual({ 5: 1, 4: 2 });
            vi.mocked(getRunningTournament).mockReturnValueOnce(
                savedRow({
                    id: 1,
                    name: 'Rules',
                    status: 'running',
                    state: JSON.stringify(old),
                }),
            );
            const restored = newManager();
            restored.load();
            restored.bustPlayer(3);
            expect(
                restored
                    .getStandings()
                    .filter((r) => !r.isSurvivor)
                    .map((r) => r.playerId),
            ).toEqual([3, 4, 5]);
        });
    });

    it('seats players at the number of tables the operator asked for, also after a restart', () => {
        const create = (players: number, playersPerTable: number, tableCount?: number) => {
            const manager = newManager();
            initialize(
                manager,
                fakeWindow(),
                LEVELS,
                makePlayers(players),
                playersPerTable,
                'Tables',
                true,
                true,
                false,
                10000,
                [],
                { entryFee: 0, currency: 'EUR', structureId: 1, structureName: 'S' },
                tableCount,
            );
            return manager;
        };
        const seated = (manager: TournamentManager) => {
            manager.randomizeSeating();
            return tableCounts(manager);
        };
        expect(seated(create(10, 9, 4))).toEqual([3, 3, 2, 2]);
        expect(seated(create(10, 9))).toEqual([5, 5]);
        expect(seated(create(10, 4, 1))).toEqual([4, 3, 3]); // too few: everyone still gets a seat
        expect(seated(create(3, 9, 8))).toEqual([1, 1, 1]); // never an empty table

        create(10, 9, 4);
        vi.mocked(getRunningTournament).mockReturnValueOnce(
            savedRow({
                id: 1,
                name: 'Tables',
                status: 'running',
                state: JSON.stringify(savedState()),
            }),
        );
        const restored = newManager();
        restored.load();
        expect(seated(restored)).toEqual([3, 3, 2, 2]);
    });

    it('draws who has to move when balancing', () => {
        const movedFrom = new Set<number>();
        for (let i = 0; i < 60; i++) {
            const { manager, main } = start(12, { playersPerTable: 6, autoBalance: true });
            for (const id of seatedAt(manager, 0).slice(0, 2)) manager.bustPlayer(id);
            const [move] = main.received('onSeatMoves').at(-1) as { from: { seatNumber: number } }[];
            movedFrom.add(move.from.seatNumber);
        }
        expect(movedFrom.size).toBeGreaterThan(3); // out of 6 seats
    });

    it('leaves tables alone when merging and balancing are switched off', () => {
        const { manager, main } = start(12, { playersPerTable: 6 });
        for (const id of seatedAt(manager, 0).slice(0, 5)) manager.bustPlayer(id);
        for (const id of seatedAt(manager, 1).slice(0, 2)) manager.bustPlayer(id);
        expect(tableCounts(manager)).toEqual([1, 4]);
        expect(main.received('onSeatMoves')).toHaveLength(1); // only the first draw
    });

    it.each([
        { feature: 'merge', options: { autoMerge: true } },
        { feature: 'balance', options: { autoBalance: true } },
        { feature: 'final-table', options: { shuffleFinalTable: true } },
    ])('$feature stops the clock and announces the moves', ({ feature, options }) => {
        const { manager, main } = start(12, { playersPerTable: 6, ...options });
        manager.startTimer();
        let i = 0;
        const from = seatedAt(manager, 0);
        while (!manager.getState().isPaused) {
            if (i >= from.length) throw new Error(`${feature} never happened`);
            manager.bustPlayer(from[i++]);
        }
        const last = main.received('onSeatMoves').at(-1) as { reason: string }[];
        expect(new Set(last.map((m) => m.reason))).toEqual(new Set([feature]));
    });

    it('plays each sound cue once, in the control window only', () => {
        const { manager, main } = start(3);
        const projector = recordingWindow();
        manager.addWindow(projector.window);
        manager.startTimer();
        manager.bustPlayer(1);
        vi.advanceTimersByTime(125_000);
        expect(main.received('onSoundCue')).toEqual([
            'eliminate',
            'level-warning',
            'break-start',
            'level-warning',
            'level-start',
        ]);
        expect(projector.received('onSoundCue')).toEqual([]);
        expect(projector.received('onTournamentState').length).toBeGreaterThan(100);
    });

    it('announces a level the operator skips to', () => {
        const { manager, main } = start(3);
        manager.goToNextLevel();
        manager.goToNextLevel();
        expect(main.received('onSoundCue')).toEqual(['break-start', 'level-start']);
    });

    it('shows a roster change straight away', () => {
        const { manager, main } = start(3);
        const updates = main.received('onTournamentState').length;
        manager.updatePlayerInfo(1, { name: 'Renamed' });
        expect(main.received('onTournamentState')).toHaveLength(updates + 1);
        manager.updatePlayerInfo(99, { name: 'Not playing' });
        expect(main.received('onTournamentState')).toHaveLength(updates + 1);
    });

    it('leaves nothing of a finished tournament behind', () => {
        const { manager } = start(6, {
            prizes: [{ place: 1, amount: 300 }],
            playersPerTable: 3,
            shuffleFinalTable: true,
        });
        manager.startTimer();
        vi.advanceTimersByTime(70_000);
        manager.bustPlayer(1);
        manager.reset();
        expect(manager.getState()).toEqual(newManager().getState());
    });

    it('stops sending to a window once it is closed', () => {
        const { manager } = start(3);
        const projector = recordingWindow();
        manager.addWindow(projector.window);
        projector.close();
        const sent = projector.received('onTournamentState').length;
        manager.bustPlayer(1);
        expect(projector.received('onTournamentState')).toHaveLength(sent);
    });

    it('saves and stops the current tournament before a new one replaces it', () => {
        const { manager, main } = start(3);
        manager.startTimer();
        vi.setSystemTime(START + 7_000); // no tick ran, so only a final save can record this
        vi.mocked(updateTournamentState).mockClear();
        vi.mocked(createTournament).mockReturnValueOnce(2);
        initialize(manager, main.window, LEVELS, makePlayers(2), 9, 'Second', true, true, false, 5000, [], {
            entryFee: 0,
            currency: 'EUR',
            structureId: 1,
            structureName: 'S',
        });

        const toFirst = vi.mocked(updateTournamentState).mock.calls.filter((c) => c[0] === 1);
        expect(toFirst.at(-1)![1]).toMatchObject({ elapsedTime: 7, totalEntries: 3 });
        expect(manager.getState()).toMatchObject({
            id: 2,
            name: 'Second',
            isPaused: true,
            elapsedTime: 0,
            totalEntries: 2,
        });
        expect(vi.getTimerCount()).toBe(0);
    });

    it('remembers and shows the tournament that is switched to, with its clock stopped', () => {
        const { manager, main } = start(3);
        expect(setActiveTournament).toHaveBeenLastCalledWith(1);
        manager.startTimer();
        vi.mocked(getTournamentById).mockReturnValueOnce(
            savedRow({ id: 2, name: 'Other', state: JSON.stringify(savedState()) }),
        );
        manager.switchTournament(2);
        expect(setActiveTournament).toHaveBeenLastCalledWith(2);
        expect(main.received('onTournamentState').at(-1)).toMatchObject({ id: 2, name: 'Other', isPaused: true });
        expect(vi.getTimerCount()).toBe(0);
    });

    it('lists the seats of a draw table by table', () => {
        const { main } = start(12, { playersPerTable: 6 });
        const [draw] = main.received('onSeatMoves') as { to: { tableNumber: number; seatNumber: number } }[][];
        const seats = draw.map((m) => [m.to.tableNumber, m.to.seatNumber]);
        expect(seats).toEqual([1, 2].flatMap((table) => [1, 2, 3, 4, 5, 6].map((seat) => [table, seat])));
    });

    it('keeps the clock running when an empty table closes and nobody has to move', () => {
        const { manager, main } = start(5, { playersPerTable: 2, autoMerge: true });
        manager.startTimer();
        const draws = main.received('onSeatMoves').length;
        manager.bustPlayer(seatedAt(manager, 2)[0]); // the only player at table 3
        expect(manager.getState().tables).toHaveLength(2);
        expect(manager.getState().isPaused).toBe(false);
        expect(main.received('onSeatMoves')).toHaveLength(draws);
    });

    it('keeps the tournament when its results cannot be stored', () => {
        const { manager } = start(3);
        manager.bustPlayer(1);
        vi.mocked(finalizeTournament).mockImplementationOnce(() => {
            throw new Error('disk full');
        });
        expect(() => manager.finalize([3, 2])).toThrow('disk full');
        expect(manager.getState()).toMatchObject({ isActive: true, playersRemaining: 2 });
        expect(manager.finalize([3, 2])).toBe(1); // a retry works
    });

    describe('when saving fails', () => {
        const failSaves = () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            vi.mocked(updateTournamentState).mockImplementation(() => {
                throw new Error('disk full');
            });
        };
        afterEach(() => {
            vi.mocked(updateTournamentState).mockReset();
        });

        it('keeps playing, warns the operator, and stops warning once saving works', () => {
            const { manager, main } = start(4);
            failSaves();
            expect(() => manager.bustPlayer(1)).not.toThrow();
            expect(main.received('onTournamentState').at(-1)).toMatchObject({ playersRemaining: 3, saveFailed: true });
            vi.mocked(updateTournamentState).mockReset();
            manager.bustPlayer(2);
            expect(main.received('onTournamentState').at(-1)).toMatchObject({ playersRemaining: 2, saveFailed: false });
        });

        it('refuses to replace the current tournament, which only exists in memory', () => {
            const { manager, main } = start(4);
            const other = savedRow({ id: 2, name: 'Other', status: 'running', state: JSON.stringify(savedState()) });
            vi.mocked(createTournament).mockClear();
            failSaves();
            manager.bustPlayer(1);
            vi.mocked(getTournamentById).mockReturnValueOnce(other);
            expect(() => manager.switchTournament(2)).toThrow('could not be saved');
            expect(() =>
                initialize(manager, main.window, LEVELS, makePlayers(2), 9, 'New', true, true, false, 5000, [], {
                    entryFee: 0,
                    currency: 'EUR',
                    structureId: 1,
                    structureName: 'S',
                }),
            ).toThrow('could not be saved');
            expect(createTournament).not.toHaveBeenCalled();
            expect(manager.getState()).toMatchObject({ id: 1, name: 'Rules', playersRemaining: 3, saveFailed: true });
        });
    });

    it('keeps the current tournament when a new one cannot be created', () => {
        const { manager, main } = start(4);
        manager.bustPlayer(1);
        const before = manager.getState();
        vi.mocked(createTournament).mockImplementationOnce(() => {
            throw new Error('disk full');
        });
        expect(() =>
            initialize(manager, main.window, LEVELS, makePlayers(2), 9, 'New', true, true, false, 5000, [], {
                entryFee: 0,
                currency: 'EUR',
                structureId: 1,
                structureName: 'S',
            }),
        ).toThrow('disk full');
        expect(manager.getState()).toEqual(before);
    });

    it('stops the clock when a tick fails instead of failing four times a second', () => {
        const { manager, main } = start(3);
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
        manager.startTimer();
        vi.mocked(main.window.webContents.send).mockImplementationOnce(() => {
            throw new Error('window gone');
        });
        vi.advanceTimersByTime(5_000);
        expect(manager.getState().isPaused).toBe(true);
        expect(logged).toHaveBeenCalledTimes(1);
    });
});

describe('ending a tournament', () => {
    const confirm = (manager: TournamentManager) => {
        const seen = manager.getState();
        const rows = manager.getStandings();
        const ids = (isSurvivor: boolean) => rows.filter((r) => r.isSurvivor === isSurvivor).map((r) => r.playerId);
        return () => manager.finalize(ids(true), ids(false), seen);
    };

    // The dialog is open on the computer, and someone goes on with a phone.
    it.each<[string, (manager: TournamentManager) => void]>([
        ['someone is out', (manager) => manager.bustPlayer(2)],
        ['someone buys in again', (manager) => manager.buy(2, 'rebuy')],
        ['someone undoes the last action', (manager) => manager.undo(manager.getState().undo!.id)],
        ['the clock goes on', (manager) => manager.startTimer()],
    ])('saves nothing if %s after the places were confirmed', (_what, change) => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
        try {
            const manager = setup({ players: 6 });
            manager.bustPlayer(1);
            const save = confirm(manager);
            change(manager);
            vi.advanceTimersByTime(3000);
            vi.mocked(finalizeTournament).mockClear();
            expect(save).toThrow('changed');
            expect(finalizeTournament).not.toHaveBeenCalled();
            expect(manager.getState()).toMatchObject({ isActive: true, isPaused: true });
            expect(confirm(manager)()).not.toBeNull();
            expect(finalizeTournament).toHaveBeenCalledOnce();
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('viewers', () => {
    it('are shown the same as the windows', () => {
        const manager = newManager();
        const send = vi.fn();
        manager.addViewer({ send });
        const window = fakeWindow();
        initialize(
            manager,
            window,
            [{ smallBlind: 1, bigBlind: 2, duration: 900 }],
            makePlayers(4),
            9,
            'Viewed',
            true,
            true,
            true,
            1000,
            [],
            { entryFee: 0, currency: 'EUR', structureId: 1, structureName: 'S' },
        );
        manager.randomizeSeating();
        const sentToWindow = vi.mocked(window.webContents.send).mock.calls.slice(1); // the first is from before
        expect(send.mock.calls).toEqual(sentToWindow);
        expect(send.mock.calls.map(([event]) => event as string)).toEqual([
            'onTournamentState',
            'onTournamentState',
            'onSeatMoves',
        ]);
    });
});

describe('rebuys and add-ons', () => {
    const REBUY = { price: 20, chips: 5000, lastLevel: 1 };
    const paid = (manager: TournamentManager, id: number) =>
        manager.getStandings().find((r) => r.playerId === id)!.paid;

    it('leaves a player who buys in again in their seat', () => {
        const manager = setup({ players: 6 });
        manager.startTimer();
        const before = manager.getState();
        manager.buy(1, 'rebuy');
        const after = manager.getState();
        expect(after.tables).toEqual(before.tables);
        expect(after).toMatchObject({ isPaused: false, playersRemaining: 6, totalEntries: 6 });
        expect(after).toMatchObject({ totalPaid: 320, totalChips: 65000 });
        expect(paid(manager, 1)).toBe(70);
        expect(paid(manager, 2)).toBe(50);
        manager.pauseTimer();
    });

    it('brings back a player who is out, whose next elimination is a new one', () => {
        const manager = setup({ players: 6 });
        manager.bustPlayer(1);
        manager.bustPlayer(2);
        manager.buy(1, 'rebuy');
        expect(manager.getState().unassignedPlayers.map((p) => p.id)).toEqual([1]);
        // Out again before they sat down: not the correction of a mistake.
        manager.bustPlayer(1);
        expect(manager.getState().bustedPlayers.map((p) => p.id)).toEqual([2, 1]);
        expect(paid(manager, 1)).toBe(70);
    });

    it('counts someone who still waits after an un-bust as back in play', () => {
        const manager = setup({ players: 6 });
        for (const id of [1, 2, 3]) manager.bustPlayer(id);
        manager.unbustPlayer(1);
        manager.buy(1, 'rebuy');
        manager.bustPlayer(1); // before they got a seat
        expect(manager.getState().bustedPlayers.map((p) => p.id)).toEqual([2, 3, 1]);
    });

    it('can take back one that was recorded by mistake, long after', () => {
        const manager = setup({ players: 6 });
        manager.buy(1, 'rebuy');
        manager.setOffers({ rebuy: { price: 30, chips: 8000, lastLevel: null }, addOn: null, lastEntryLevel: null });
        manager.buy(1, 'rebuy');
        manager.buy(2, 'rebuy');
        manager.bustPlayer(1);
        manager.removePurchase(1, 'rebuy');
        expect(paid(manager, 1)).toBe(70); // the last one is gone
        expect(paid(manager, 2)).toBe(80);
        expect(manager.getState().bustedPlayers.map((p) => p.id)).toEqual([1]);
        const { undo } = manager.getState();
        manager.removePurchase(1, 'addOn');
        manager.removePurchase(3, 'rebuy');
        expect(manager.getState().undo).toEqual(undo);
    });

    it('sells one add-on to each player who is still in', () => {
        const manager = setup({ players: 6 });
        manager.bustPlayer(1);
        manager.buy(1, 'addOn');
        manager.buy(2, 'addOn');
        manager.buy(2, 'addOn');
        manager.buy(99, 'addOn');
        manager.buy(99, 'rebuy');
        expect(manager.getState().purchases).toEqual([{ playerId: 2, kind: 'addOn', price: 10, chips: 3000 }]);
    });

    it('records a rebuy once when two people record it', () => {
        const manager = setup({ players: 6 });
        manager.bustPlayer(1);
        manager.buy(1, 'rebuy', 0);
        const once = manager.getState();
        manager.buy(1, 'rebuy', 0);
        expect(manager.getState()).toEqual(once);
        manager.buy(1, 'rebuy', 1); // the next one
        expect(paid(manager, 1)).toBe(90);
        // Someone undoes it while the operator looks at two and records a third.
        manager.undo(manager.getState().undo!.id);
        expect(() => manager.buy(1, 'rebuy', 2)).toThrow('undone');
        expect(paid(manager, 1)).toBe(70);
    });

    it('sells nothing that is not offered', () => {
        const manager = setup({ players: 6 });
        manager.setOffers({ rebuy: null, addOn: null, lastEntryLevel: null });
        const before = manager.getState();
        manager.buy(1, 'rebuy');
        manager.buy(1, 'addOn');
        expect(manager.getState()).toEqual(before);
    });

    it('keeps what was paid when the price changes', () => {
        const manager = setup({ players: 6 });
        manager.buy(1, 'rebuy');
        manager.setOffers({ rebuy: { price: 30, chips: 8000, lastLevel: null }, addOn: null, lastEntryLevel: 3 });
        manager.buy(1, 'rebuy');
        expect(paid(manager, 1)).toBe(100);
        expect(manager.getState().totalChips).toBe(73000);
        expect(manager.getState().lateEntry.lastLevel).toBe(3);
    });

    it('says when the time for it is over, and still allows it', () => {
        const manager = setup({ players: 6 });
        expect(manager.getState()).toMatchObject({ rebuy: { ...REBUY, isOpen: true }, addOn: { isOpen: true } });
        manager.goToNextLevel();
        expect(manager.getState()).toMatchObject({ rebuy: { isOpen: false }, addOn: { isOpen: true } });
        manager.buy(1, 'rebuy');
        expect(paid(manager, 1)).toBe(70);
    });

    it('is undone with everything it brought', () => {
        const manager = setup({ players: 6 });
        manager.bustPlayer(1);
        const { tables, bustedPlayers, totalPaid, totalChips } = manager.getState();
        manager.buy(1, 'rebuy');
        expect(manager.getState().undo).toMatchObject({ action: 'rebuy', playerNames: ['Player 1'] });
        manager.undo(manager.getState().undo!.id);
        expect(manager.getState()).toMatchObject({ tables, bustedPlayers, totalPaid, totalChips, purchases: [] });
    });

    it('comes through a restart into the results', () => {
        const manager = setup({ players: 3, prizes: [{ place: 1, amount: 200 }] });
        manager.buy(1, 'rebuy');
        manager.buy(1, 'rebuy');
        manager.buy(1, 'addOn');
        const state = JSON.stringify(vi.mocked(updateTournamentState).mock.calls.at(-1)![1]);
        vi.mocked(getRunningTournament).mockReturnValueOnce(savedRow({ state }));
        const restarted = newManager();
        restarted.load();
        const { purchases, totalPaid, totalChips, rebuy, addOn } = manager.getState();
        expect(restarted.getState()).toMatchObject({ purchases, totalPaid, totalChips, rebuy, addOn });
        restarted.finalize([1, 2, 3]);
        const [, results] = vi.mocked(finalizeTournament).mock.calls.at(-1)!;
        expect(results[0]).toMatchObject({ player_id: 1, entry_fee: 50, rebuys: 2, add_ons: 1, extra_paid: 50 });
        expect(results[1]).toMatchObject({ player_id: 2, entry_fee: 50, rebuys: 0, add_ons: 0, extra_paid: 0 });
    });

    it('reads a damaged state without inventing money', () => {
        const good = { playerId: 1, kind: 'rebuy', price: 20, chips: 5000 };
        const bad = [null, { ...good, price: '20' }, { ...good, kind: 'gift' }, { ...good, chips: -1 }, { price: 5 }];
        const prizes = [1, 1e12, 2.5].map((place) => ({ place, amount: 10 }));
        const state = { prizes, purchases: [good, ...bad], rebuy: { price: 5 }, addOn: 'yes', lastEntryLevel: -3 };
        vi.mocked(getRunningTournament).mockReturnValueOnce(savedRow({ state: JSON.stringify(state) }));
        const manager = newManager();
        manager.load();
        expect(manager.getState()).toMatchObject({
            prizes: [{ place: 1, amount: 10 }],
            purchases: [good],
            rebuy: null,
            addOn: null,
            lateEntry: { lastLevel: null },
        });
    });
});

describe('changing the prizes', () => {
    it('counts for the standings, survives a restart, and can be undone', () => {
        const manager = setup({ players: 3, prizes: [{ place: 1, amount: 150 }] });
        expect(manager.getState().totalPaid).toBe(150);
        manager.enterPlayers([{ id: 20, name: 'Late' }]);
        expect(manager.getState().totalPaid).toBe(200);
        manager.setPrizes([
            { place: 3, amount: 50 },
            { place: 1, amount: 150 },
        ]);
        expect(manager.getStandings().map((r) => r.prize)).toEqual([150, 0, 50, 0]);
        expect(manager.getState().prizes.map((p) => p.place)).toEqual([1, 3]);

        const state = JSON.stringify(vi.mocked(updateTournamentState).mock.calls.at(-1)![1]);
        vi.mocked(getRunningTournament).mockReturnValueOnce(savedRow({ state }));
        const restarted = newManager();
        restarted.load();
        expect(restarted.getState().prizes).toEqual(manager.getState().prizes);

        manager.undo(manager.getState().undo!.id);
        expect(manager.getState().prizes).toEqual([{ place: 1, amount: 150 }]);
        expect(manager.getState().totalEntries).toBe(4);
    });
});

describe('late registration', () => {
    const late = (id: number): Player => ({ id, name: `Late ${id}`, email: 'late@example.com' }) as Player;

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'], now: 1_700_000_000_000 });
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('adds a player who waits for a seat, while the clock runs on', () => {
        const manager = setup({ players: 8 });
        manager.startTimer();
        vi.advanceTimersByTime(100_000);
        manager.enterPlayers([late(20)]);
        const state = manager.getState();
        expect(state).toMatchObject({ isPaused: false, totalEntries: 9, playersRemaining: 9 });
        expect(state.unassignedPlayers).toEqual([{ id: 20, name: 'Late 20' }]); // no email address
        expect(state.undo).toMatchObject({ action: 'enter', playerNames: ['Late 20'] });
    });

    it('counts their playing time from when they came, also after a restart', () => {
        let manager = setup({ players: 8 });
        manager.startTimer();
        vi.advanceTimersByTime(100_000);
        manager.enterPlayers([late(20), late(21)]);
        manager.randomizeSeating();
        manager.startTimer(); // in case someone had to move
        vi.advanceTimersByTime(50_000);
        manager.pauseTimer();
        const state = JSON.stringify(vi.mocked(updateTournamentState).mock.calls.at(-1)![1]);
        vi.mocked(getRunningTournament).mockReturnValueOnce(savedRow({ state }));
        manager = newManager();
        manager.load();
        manager.bustPlayer(20);
        manager.bustPlayer(1);
        const playtime = Object.fromEntries(manager.getStandings().map((r) => [r.playerId, r.playtimeSec]));
        expect(playtime).toMatchObject({ 20: 50, 1: 150, 21: 50, 2: 150 });
    });

    it('opens a table when the room is full', () => {
        const manager = setup({ players: 9, playersPerTable: 9 });
        manager.enterPlayers([late(20)]);
        expect(manager.getState().tables).toHaveLength(2);
        manager.randomizeSeating();
        expect(tableCounts(manager)).toEqual([5, 5]);
    });

    it('works before the first draw', () => {
        const manager = setup({ players: 9 });
        manager.undo(manager.getState().undo!.id); // the draw
        manager.enterPlayers([late(20)]);
        expect(manager.getState().tables).toEqual([]);
        manager.randomizeSeating();
        expect(seatedCount(manager)).toBe(10);
    });

    it('never enters anyone twice, whether they play, wait or are out', () => {
        const manager = setup({ players: 9 });
        manager.bustPlayer(1);
        manager.bustPlayer(2);
        manager.unbustPlayer(2);
        const before = manager.getState();
        manager.enterPlayers([late(1), late(2), late(3)]);
        expect(manager.getState()).toEqual(before);
        manager.enterPlayers([late(3), late(20)]);
        expect(manager.getState().totalEntries).toBe(10);
    });

    it('says when it is over, and goes on to accept players', () => {
        const manager = newManager();
        initialize(
            manager,
            fakeWindow(),
            [
                { smallBlind: 100, bigBlind: 200, duration: 900 },
                { smallBlind: 0, bigBlind: 0, duration: 600, isBreak: true },
                { smallBlind: 200, bigBlind: 400, duration: 900 },
            ],
            makePlayers(5),
            9,
            'Until the end of level 1',
            true,
            true,
            true,
            10000,
            [],
            { entryFee: 0, currency: 'EUR', structureId: 1, structureName: 'S' },
        );
        expect(manager.getState().lateEntry).toEqual({ lastLevel: 1, isOpen: true });
        manager.goToNextLevel();
        expect(manager.getState().lateEntry.isOpen).toBe(true); // the break after it
        manager.goToNextLevel();
        expect(manager.getState().lateEntry.isOpen).toBe(false);
        manager.enterPlayers([late(20)]);
        expect(manager.getState().totalEntries).toBe(6);
        manager.goToPreviousLevel();
        expect(manager.getState().lateEntry.isOpen).toBe(true);
    });
});

describe('undo', () => {
    const undoLast = (manager: TournamentManager) => manager.undo(manager.getState().undo!.id);
    const seating = (manager: TournamentManager) => {
        const { tables, unassignedPlayers, bustedPlayers } = manager.getState();
        return { tables, unassignedPlayers, bustedPlayers };
    };

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'], now: 1_700_000_000_000 });
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('takes back an elimination with the merge it caused, and says who has to go back', () => {
        const manager = setup({ players: 10, playersPerTable: 9 });
        const window = fakeWindow();
        manager.addWindow(window);
        const before = seating(manager);
        manager.startTimer();
        vi.advanceTimersByTime(60_000);
        manager.bustPlayer(3); // nine left: one table closes
        expect(manager.getState().tables).toHaveLength(1);
        expect(manager.getState().undo).toMatchObject({ action: 'bust', playerNames: ['Player 3'] });

        vi.mocked(window.webContents.send).mockClear();
        undoLast(manager);
        expect(seating(manager)).toEqual(before);
        // The time was played, whoever was eliminated.
        expect(manager.getState()).toMatchObject({ isPaused: true, elapsedTime: 60, timeLeftInLevel: 840 });
        const [, moves] = vi.mocked(window.webContents.send).mock.calls.find(([event]) => event === 'onSeatMoves')!;
        expect((moves as { reason: string }[]).every((m) => m.reason === 'undo')).toBe(true);
    });

    it('leaves the clock running when nobody has to move', () => {
        const manager = setup({ players: 8 });
        manager.startTimer();
        manager.bustPlayer(3);
        vi.advanceTimersByTime(30_000);
        undoLast(manager);
        expect(manager.getState()).toMatchObject({ isPaused: false, elapsedTime: 30, playersRemaining: 8 });
        // Eliminated for real later, they get the later time.
        vi.advanceTimersByTime(30_000);
        manager.bustPlayer(3);
        expect(manager.getStandings().at(-1)).toMatchObject({ playerId: 3, playtimeSec: 60 });
    });

    it('keeps a level that began after the elimination', () => {
        const manager = setup({ players: 8 });
        manager.startTimer();
        vi.advanceTimersByTime(890_000);
        manager.bustPlayer(3);
        vi.advanceTimersByTime(20_000);
        undoLast(manager);
        expect(manager.getState()).toMatchObject({ currentLevelIndex: 1, timeLeftInLevel: 890, elapsedTime: 910 });
    });

    it('takes back a level that was skipped as if it had never happened', () => {
        const manager = setup();
        manager.startTimer();
        vi.advanceTimersByTime(300_000);
        manager.goToNextLevel();
        vi.advanceTimersByTime(20_000);
        manager.bustPlayer(1);
        undoLast(manager); // the elimination: the level stays
        expect(manager.getState()).toMatchObject({ currentLevelIndex: 1, timeLeftInLevel: 880 });
        undoLast(manager);
        expect(manager.getState()).toMatchObject({ currentLevelIndex: 0, timeLeftInLevel: 580, elapsedTime: 320 });
        // The clock goes on from there.
        manager.startTimer();
        vi.advanceTimersByTime(10_000);
        expect(manager.getState()).toMatchObject({ currentLevelIndex: 0, timeLeftInLevel: 570, elapsedTime: 330 });
    });

    it('goes on to the next level when the one it goes back to would have ended', () => {
        const manager = setup();
        manager.startTimer();
        vi.advanceTimersByTime(100_000);
        manager.setTimeLeftInLevel(5);
        manager.setTimeLeftInLevel(900);
        vi.advanceTimersByTime(20_000);
        undoLast(manager); // five seconds were left, twenty have been played
        expect(manager.getState()).toMatchObject({ currentLevelIndex: 1, timeLeftInLevel: 885 });
    });

    it('does nothing for an action that is not the last one anymore', () => {
        const manager = setup();
        manager.bustPlayer(1);
        const { id } = manager.getState().undo!;
        manager.bustPlayer(2);
        const before = manager.getState();
        manager.undo(id);
        expect(manager.getState()).toEqual(before);
        // A double click.
        manager.undo(before.undo!.id);
        manager.undo(before.undo!.id);
        expect(manager.getState().bustedPlayers.map((p) => p.id)).toEqual([1]);
    });

    it('does not remember actions that changed nothing', () => {
        const manager = setup();
        manager.bustPlayer(1);
        const { undo } = manager.getState();
        manager.bustPlayer(1);
        manager.unbustPlayer(2);
        manager.seatPlayer(2, 1, 1);
        manager.randomizeSeating();
        manager.setTimeLeftInLevel(manager.getState().timeLeftInLevel);
        expect(manager.getState().undo).toEqual(undo);
    });

    it('keeps a name and a photo that were changed in the meantime', () => {
        const manager = setup();
        manager.bustPlayer(1);
        manager.updatePlayerInfo(1, { name: 'New Name', photo_path: null });
        expect(manager.getState().undo!.playerNames).toEqual(['New Name']);
        undoLast(manager);
        expect(manager.getStandings().find((r) => r.playerId === 1)).toMatchObject({ name: 'New Name' });
    });

    it('forgets everything when another tournament is opened', () => {
        const manager = setup();
        manager.bustPlayer(1);
        const { id } = manager.getState().undo!;
        manager.reset();
        expect(manager.getState().undo).toBeUndefined();
        manager.undo(id);
        expect(manager.getState().isActive).toBe(false);
    });

    it('changes nothing when an action fails halfway', () => {
        const manager = setup({ players: 20 }); // three tables, evened out after a bust
        const before = manager.getState();
        vi.spyOn(Array.prototype, 'toSorted').mockImplementation(() => {
            throw new Error('broken');
        });
        try {
            expect(() => manager.bustPlayer(1)).toThrow('broken');
        } finally {
            vi.restoreAllMocks();
        }
        expect(manager.getState()).toEqual(before);
    });
});
