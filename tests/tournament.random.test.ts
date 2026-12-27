import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { BrowserWindow } from 'electron';

// Plays thousands of random but repeatable operations against the engine and checks,
// after every one, the rules that must hold whatever the operator does. Hand-written
// scenarios only cover the sequences someone thought of.
//
// A failure prints the seed and the shortest list of operations that still fails.

const awake = vi.hoisted(() => ({ blockers: 0 }));
vi.mock('electron', () => ({
    BrowserWindow: class {},
    powerSaveBlocker: {
        start: () => {
            awake.blockers++;
            return 1;
        },
        stop: () => {
            awake.blockers--;
        },
    },
    app: { isPackaged: true },
}));

interface Row {
    id: number;
    name: string;
    status: string;
    state: string;
    entry_fee: number;
    currency: string;
}
interface Result {
    player_id: number;
    place: number;
    prize: number;
}
const store = vi.hoisted((): { row: Row | undefined; results: Result[] } => ({ row: undefined, results: [] }));
vi.mock('../electron/db', () => ({
    getRunningTournament: () => store.row,
    getTournamentById: () => store.row,
    createTournament: (name: string, state: object, meta: { entryFee: number; currency: string }) => {
        store.row = {
            id: 1,
            name,
            status: 'running',
            state: JSON.stringify(state),
            entry_fee: meta.entryFee,
            currency: meta.currency,
        };
        return 1;
    },
    updateTournamentState: (_id: number, state: object) => {
        store.row!.state = JSON.stringify(state);
    },
    archiveTournament: vi.fn(),
    setActiveTournament: vi.fn(),
    finalizeTournament: (_id: number, results: Result[]) => {
        store.results = results;
    },
}));

import { TournamentManager } from '../electron/tournament';
import type { Level, Player, Prize, SeatLocation, SeatMove, TournamentState } from '../shared/types';
import { bustedPlaces } from '../src/utils/place';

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
            lastEntryLevel: null,
            rebuy: { price: 20, chips: 5000, lastLevel: 1 },
            addOn: { price: 10, chips: 3000, lastLevel: null },
            currency: meta.currency,
            tableCount,
        },
        { id: meta.structureId, name: meta.structureName },
    );
}

// Enough to catch every fault tried so far in about two seconds. For a longer run:
// RANDOM_PLAYS=5000 npx vitest run tests/tournament.random.test.ts
// Several of them can share the work, each with its own RANDOM_START, such as 5000.
const SEQUENCES = Number(process.env.RANDOM_PLAYS ?? 120);
const FIRST = Number(process.env.RANDOM_START ?? 0) + 1;
const OPERATIONS = 60;

interface Setup {
    players: number;
    playersPerTable: number;
    autoBalance: boolean;
    autoMerge: boolean;
    shuffleFinalTable: boolean;
    levels: Level[];
    prizes: Prize[];
}

type Operation =
    | { do: 'enter' | 'bust' | 'unbust' | 'rebuy' | 'addOn' | 'removePurchase'; id: number }
    | { do: 'seat'; id: number; pick: number }
    | { do: 'prizes'; first: number }
    | { do: 'wait' | 'setTimeLeft'; seconds: number }
    | { do: 'randomize' | 'start' | 'pause' | 'nextLevel' | 'previousLevel' | 'undo' | 'restart' };

// mulberry32: small, seedable, good enough here.
function seededRandom(seed: number) {
    return () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function randomSetup(random: () => number): Setup {
    const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
    return {
        players: int(2, 30),
        playersPerTable: int(2, 10),
        autoBalance: random() < 0.7,
        autoMerge: random() < 0.7,
        shuffleFinalTable: random() < 0.5,
        levels: Array.from({ length: int(1, 6) }, (_, i) => ({
            smallBlind: 100 * (i + 1),
            bigBlind: 200 * (i + 1),
            duration: 60 * int(1, 5),
            isBreak: random() < 0.2,
        })),
        // Gaps are allowed: a prize for 1st and 3rd but not 2nd.
        prizes: [1, 2, 3, 4].filter(() => random() < 0.7).map((place) => ({ place, amount: 500 - 100 * place })),
    };
}

function randomOperation(random: () => number, players: number): Operation {
    const id = 1 + Math.floor(random() * players);
    const roll = random();
    if (roll < 0.3) return { do: 'bust', id };
    if (roll < 0.34) return { do: roll < 0.32 ? 'rebuy' : roll < 0.332 ? 'addOn' : 'removePurchase', id };
    if (roll < 0.43) return { do: 'unbust', id };
    if (roll < 0.47) return { do: 'undo' };
    if (roll < 0.54) return { do: 'randomize' };
    if (roll < 0.62) return { do: 'seat', id, pick: Math.floor(random() * 1000) };
    if (roll < 0.72) return { do: 'start' };
    if (roll < 0.75) return { do: 'pause' };
    if (roll < 0.86) return { do: 'wait', seconds: Math.floor(random() * 90) };
    if (roll < 0.89) return { do: 'nextLevel' };
    if (roll < 0.92) return { do: 'previousLevel' };
    if (roll < 0.94) return { do: 'setTimeLeft', seconds: Math.floor(random() * 300) };
    if (roll < 0.95) return { do: 'prizes', first: Math.floor(random() * 1000) };
    // Beyond those who are there from the start, but often enough someone who is.
    if (roll < 0.97) return { do: 'enter', id: players - 3 + Math.floor(random() * 10) };
    return { do: 'restart' };
}

// What an undo brings back, and what it leaves alone.
const withoutClock = (s: TournamentState) => ({
    ...s,
    isPaused: null,
    currentLevelIndex: null,
    currentLevel: null,
    nextLevel: null,
    timeLeftInLevel: null,
    timeUntilNextBreak: null,
    elapsedTime: null,
    // Open or not depends on the level.
    lateEntry: null,
    rebuy: null,
    addOn: null,
});
// How far into the structure the clock is.
const position = (s: TournamentState) =>
    s.levels.slice(0, s.currentLevelIndex + 1).reduce((sum, level) => sum + level.duration, 0) - s.timeLeftInLevel;

const seatedIds = (s: TournamentState) =>
    s.tables.flatMap((t) => t.seats.flatMap((seat) => (seat.player ? [seat.player.id] : [])));
const freeSeats = (s: TournamentState) =>
    s.tables.flatMap((t) =>
        t.seats.filter((seat) => !seat.player).map((seat) => ({ table: t.tableNumber, seat: seat.seatNumber })),
    );
const locationKey = (l: SeatLocation) => (l.kind === 'seat' ? `${l.tableNumber}/${l.seatNumber}` : 'unassigned');

function locations(s: TournamentState): Map<string, string> {
    const map = new Map<string, string>();
    for (const t of s.tables)
        for (const seat of t.seats) if (seat.player) map.set(seat.player.name, `${t.tableNumber}/${seat.seatNumber}`);
    for (const p of s.unassignedPlayers) map.set(p.name, 'unassigned');
    return map;
}

function play(seed: number, setup: Setup, operations: Operation[]) {
    vi.clearAllTimers();
    awake.blockers = 0;
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(seed ^ 0x55555));

    let sent: { channel: string; payload: unknown }[] = [];
    const openWindow = () =>
        ({
            on: vi.fn(),
            isDestroyed: () => false,
            webContents: { send: (channel: string, payload: unknown) => sent.push({ channel, payload }) },
        }) as unknown as BrowserWindow;

    let manager = newManager();
    initialize(
        manager,
        openWindow(),
        setup.levels,
        Array.from({ length: setup.players }, (_, i) => ({ id: i + 1, name: `P${i + 1}` })),
        setup.playersPerTable,
        'Random',
        setup.autoBalance,
        setup.autoMerge,
        setup.shuffleFinalTable,
        1000,
        setup.prizes,
        { entryFee: 10, currency: 'CHF', structureId: 1, structureName: 'S' },
    );
    const created = manager.getState();
    manager.randomizeSeating();

    // The model: who entered (and when, if late), when each player went out, and the prizes. The
    // exit of an un-busted player still counts until they are seated again: busting them before
    // that corrects a mistake and must change nothing.
    let model = {
        entered: Array.from({ length: setup.players }, (_, i) => i + 1),
        enteredAt: new Map<number, number>(),
        exits: new Map<number, { order: number; playtime: number }>(),
        out: new Set<number>(),
        prizes: setup.prizes,
        rebuys: [] as number[], // the player of each
        addOns: [] as number[],
    };
    // What every action that can be undone started from, the last one at the end.
    let undoable = [{ state: created, model: structuredClone(model) }];
    const bustOrder = () => [...model.out].sort((a, b) => model.exits.get(a)!.order - model.exits.get(b)!.order);
    const prizeFor = (place: number) => model.prizes.find((p) => p.place === place)?.amount ?? 0;

    for (const [step, operation] of operations.entries()) {
        const before = manager.getState();
        const wasPlaying =
            'id' in operation &&
            [...seatedIds(before), ...before.unassignedPlayers.map((p) => p.id)].includes(operation.id);
        sent = [];
        const start = { state: before, model: structuredClone(model) };

        switch (operation.do) {
            case 'enter': {
                const { id } = operation;
                if (id < 1) break;
                manager.enterPlayers([{ id, name: `P${id}` }]);
                if (model.entered.includes(id)) break;
                model.entered = [...model.entered, id].sort((a, b) => a - b);
                model.enteredAt = new Map(model.enteredAt).set(id, before.elapsedTime);
                break;
            }
            case 'rebuy':
                manager.buy(operation.id, 'rebuy');
                if (!model.entered.includes(operation.id)) break;
                model.rebuys.push(operation.id);
                // Really back, unlike after an un-bust.
                model.out.delete(operation.id);
                model.exits.delete(operation.id);
                break;
            case 'addOn':
                manager.buy(operation.id, 'addOn');
                if (wasPlaying && !model.addOns.includes(operation.id)) model.addOns.push(operation.id);
                break;
            case 'removePurchase': {
                manager.removePurchase(operation.id, 'rebuy');
                const last = model.rebuys.lastIndexOf(operation.id);
                if (last >= 0) model.rebuys.splice(last, 1);
                break;
            }
            case 'prizes':
                model.prizes = [{ place: 1, amount: operation.first }];
                manager.setPrizes(model.prizes);
                break;
            case 'bust':
                manager.bustPlayer(operation.id);
                if (wasPlaying) {
                    model.out.add(operation.id);
                    if (!model.exits.has(operation.id))
                        model.exits.set(operation.id, { order: step, playtime: before.elapsedTime });
                }
                break;
            case 'unbust':
                manager.unbustPlayer(operation.id);
                model.out.delete(operation.id);
                break;
            case 'seat': {
                // Also for someone who already has a seat.
                const free = freeSeats(before);
                if (free.length > 0) {
                    const target = free[operation.pick % free.length];
                    manager.seatPlayer(operation.id, target.table, target.seat);
                }
                break;
            }
            case 'randomize':
                manager.randomizeSeating();
                break;
            case 'start':
                manager.startTimer();
                break;
            case 'pause':
                manager.pauseTimer();
                break;
            case 'wait':
                vi.advanceTimersByTime(operation.seconds * 1000);
                break;
            case 'nextLevel':
                manager.goToNextLevel();
                break;
            case 'previousLevel':
                manager.goToPreviousLevel();
                break;
            case 'setTimeLeft':
                manager.setTimeLeftInLevel(operation.seconds);
                break;
            case 'undo': {
                const last = undoable.at(-1);
                expect(!!before.undo, 'whether there is something to undo').toBe(!!last);
                if (!last) break;
                manager.undo(before.undo!.id);
                undoable.pop();
                ({ model } = last);
                const now = manager.getState();
                expect(withoutClock(now), 'everything but the clock after an undo').toEqual(withoutClock(last.state));
                expect(now.elapsedTime, 'played time after an undo').toBe(before.elapsedTime);
                if (['nextLevel', 'previousLevel', 'setTime'].includes(before.undo!.action)) {
                    const played = before.elapsedTime - last.state.elapsedTime;
                    const end = position({ ...now, currentLevelIndex: now.levels.length - 1, timeLeftInLevel: 0 });
                    expect(position(now), 'clock after an undo').toBe(Math.min(end, position(last.state) + played));
                } else {
                    expect([now.currentLevelIndex, now.timeLeftInLevel], 'clock after an undo').toEqual([
                        before.currentLevelIndex,
                        before.timeLeftInLevel,
                    ]);
                }
                break;
            }
            case 'restart': {
                // The app is killed and started again: only the saved row survives.
                vi.clearAllTimers();
                awake.blockers = 0;
                manager = newManager();
                manager.addWindow(openWindow());
                manager.load();
                undoable = [];
                expect(manager.getState(), 'state after a restart').toEqual({
                    ...JSON.parse(JSON.stringify(before)),
                    isPaused: true,
                    undo: undefined,
                });
                break;
            }
        }

        const after = manager.getState();
        if (operation.do !== 'undo' && after.undo?.id !== before.undo?.id && after.undo) undoable.push(start);
        const seated = seatedIds(after);
        const waiting = after.unassignedPlayers.map((p) => p.id);
        const playing = [...seated, ...waiting];
        for (const id of seated) model.exits.delete(id);

        // Players: everyone who entered is in exactly one place.
        expect(
            [...playing, ...after.bustedPlayers.map((p) => p.id)].sort((a, b) => a - b),
            'each player in one place',
        ).toEqual(model.entered);
        expect(after.totalEntries, 'entries').toBe(model.entered.length);
        expect(after.playersRemaining, 'players remaining').toBe(playing.length);
        expect(
            after.bustedPlayers.map((p) => p.id),
            'elimination order',
        ).toEqual(bustOrder());
        if (after.tables.length > 0)
            expect(freeSeats(after).length, 'a free seat for everyone waiting').toBeGreaterThanOrEqual(waiting.length);

        // Money and chips.
        const count = (ids: number[], id: number) => ids.filter((x) => x === id).length;
        const entries = model.entered.length;
        expect(after.totalPaid, 'paid').toBe(10 * entries + 20 * model.rebuys.length + 10 * model.addOns.length);
        expect(after.totalChips, 'chips').toBe(
            1000 * entries + 5000 * model.rebuys.length + 3000 * model.addOns.length,
        );

        // Standings: every place once, with its own prize and a possible playtime.
        const standings = manager.getStandings();
        expect(
            standings.map((r) => r.place),
            'places',
        ).toEqual(standings.map((_, i) => i + 1));
        expect(
            standings.map((r) => r.prize),
            'prizes',
        ).toEqual(standings.map((r) => prizeFor(r.place)));
        expect(
            bustedPlaces(after).map(({ player, place }) => [player.id, place]),
            'places on the control panel',
        ).toEqual(standings.filter((r) => !r.isSurvivor).map((r) => [r.playerId, r.place]));
        expect(
            standings.map((r) => r.paid),
            'paid by each player',
        ).toEqual(
            standings.map((r) => 10 + 20 * count(model.rebuys, r.playerId) + 10 * count(model.addOns, r.playerId)),
        );
        const left = standings.map((r) => r.playtimeSec + (model.enteredAt.get(r.playerId) ?? 0));
        expect(left, 'nobody outlasts someone who placed higher').toEqual([...left].sort((a, b) => b - a));
        expect(left, 'playtime').toEqual(
            standings.map((r) => (r.isSurvivor ? after.elapsedTime : model.exits.get(r.playerId)!.playtime)),
        );

        const numbers = after.tables.map((t) => t.tableNumber);
        expect(new Set(numbers).size, 'table numbers').toBe(numbers.length);
        for (const table of after.tables)
            expect(
                table.seats.map((s) => s.seatNumber),
                'seat numbers',
            ).toEqual(table.seats.map((_, i) => i + 1));

        // Clock: only waiting makes time pass, to the second, also after the last level.
        const passed = operation.do === 'wait' && !before.isPaused ? operation.seconds : 0;
        expect(after.elapsedTime, 'elapsed time').toBe(before.elapsedTime + passed);
        expect(after.elapsedTime, 'elapsed time never goes back').toBeGreaterThanOrEqual(before.elapsedTime);
        expect(after.timeLeftInLevel).toBeGreaterThanOrEqual(0);
        expect(after.timeLeftInLevel).toBeLessThanOrEqual(setup.levels[after.currentLevelIndex].duration);
        expect(vi.getTimerCount(), 'running timers').toBe(after.isPaused ? 0 : 1);
        expect(awake.blockers, 'display kept awake only while running').toBe(after.isPaused ? 0 : 1);

        // Seat moves: announced, only by enabled features, and never with the clock running.
        const moves = sent.filter((m) => m.channel === 'onSeatMoves').flatMap((m) => m.payload as SeatMove[]);
        const reasons = new Set(moves.map((m) => m.reason));
        if (operation.do !== 'undo') expect(reasons.has('undo'), 'undone without an undo').toBe(false);
        if (!setup.autoMerge) expect(reasons.has('merge'), 'merge while disabled').toBe(false);
        if (!setup.autoBalance) expect(reasons.has('balance'), 'balance while disabled').toBe(false);
        if (!setup.shuffleFinalTable) expect(reasons.has('final-table'), 'final table while disabled').toBe(false);
        if (['merge', 'balance', 'final-table', 'undo'].some((r) => reasons.has(r as SeatMove['reason'])))
            expect(after.isPaused, 'paused after moving players').toBe(true);

        // Replaying the announced moves must lead to the actual seating.
        const expected = locations(before);
        if (operation.do === 'bust') expected.delete(`P${operation.id}`);
        if (
            (operation.do === 'unbust' || operation.do === 'rebuy') &&
            before.bustedPlayers.some((p) => p.id === operation.id)
        )
            expected.set(`P${operation.id}`, 'unassigned');
        if (operation.do === 'enter' && after.totalEntries > before.totalEntries)
            expected.set(`P${operation.id}`, 'unassigned');
        if (operation.do === 'undo') {
            const now = locations(after);
            for (const name of expected.keys()) if (!now.has(name)) expected.delete(name); // out again
            for (const [name, seat] of now) {
                if (expected.has(name)) continue;
                // Back in the seat they had: only announced together with others who move.
                expected.set(name, moves.length > 0 ? 'unassigned' : seat);
            }
            const lostTheirSeat = [...expected].some(([name, seat]) => seat !== 'unassigned' && now.get(name) !== seat);
            expect(moves.length > 0, 'moves announced when someone has to stand up').toBe(lostTheirSeat);
            if (moves.length === 0) for (const [name, seat] of now) expected.set(name, seat);
        }
        for (const move of moves) {
            expect(expected.get(move.playerName), `where ${move.playerName} moves from`).toBe(locationKey(move.from));
            expected.set(move.playerName, locationKey(move.to));
        }
        expect(Object.fromEntries([...locations(after)].sort()), 'seating explained by the moves').toEqual(
            Object.fromEntries([...expected].sort()),
        );

        // Tables are in order after every elimination.
        if (operation.do === 'bust' && wasPlaying && after.tables.length > 1) {
            const counts = after.tables.map((t) => t.seats.filter((s) => s.player).length);
            if (setup.autoMerge) {
                const seatsWithoutLastTable = after.tables.slice(0, -1).reduce((n, t) => n + t.seats.length, 0);
                expect(playing.length === 0 || playing.length > seatsWithoutLastTable, 'should have merged').toBe(true);
            }
            if (setup.shuffleFinalTable)
                expect(playing.length, 'should be on the final table').toBeGreaterThan(setup.playersPerTable);
            if (setup.autoBalance)
                expect(Math.max(...counts) - Math.min(...counts), 'unbalanced tables').toBeLessThanOrEqual(1);
        }

        // Windows and the saved row always have the latest state.
        const lastUpdate = sent.filter((m) => m.channel === 'onTournamentState').at(-1);
        if (lastUpdate) expect(lastUpdate.payload, 'last broadcast').toEqual(after);
        const saved = JSON.parse(store.row!.state);
        expect(
            { tables: saved.tables, left: saved.timeLeftInLevel, remaining: saved.playersRemaining },
            'saved row',
        ).toEqual({
            tables: JSON.parse(JSON.stringify(after.tables)),
            left: after.timeLeftInLevel,
            remaining: after.playersRemaining,
        });
    }

    // Finalize with the survivors in an order of the operator's choosing.
    const survivors = manager
        .getStandings()
        .filter((r) => r.isSurvivor)
        .map((r) => r.playerId)
        .reverse();
    manager.finalize(survivors);
    const results = [...store.results].sort((a, b) => a.place - b.place);
    expect(
        results.map((r) => r.player_id),
        'final order',
    ).toEqual([...survivors, ...bustOrder().reverse()]);
    expect(
        results.map((r) => r.prize),
        'final prizes',
    ).toEqual(results.map((_, i) => prizeFor(i + 1)));
    expect(manager.getState().isActive).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
}

function failure(seed: number, setup: Setup, operations: Operation[]): Error | null {
    try {
        play(seed, setup, operations);
        return null;
    } catch (e) {
        return e as Error;
    }
}

function shortest(seed: number, setup: Setup, operations: Operation[]): Operation[] {
    for (let i = operations.length - 1; i >= 0; i--) {
        const without = operations.filter((_, j) => j !== i);
        if (failure(seed, setup, without)) operations = without;
    }
    return operations;
}

describe('random play', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'], now: 1_700_000_000_000 });
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it(`keeps every rule over ${SEQUENCES} random tournaments`, () => {
        for (let seed = FIRST; seed < FIRST + SEQUENCES; seed++) {
            const random = seededRandom(seed);
            const setup = randomSetup(random);
            const operations = Array.from({ length: OPERATIONS }, () => randomOperation(random, setup.players));
            if (failure(seed, setup, operations)) {
                const minimal = shortest(seed, setup, operations);
                throw new Error(
                    `seed ${seed}: ${failure(seed, setup, minimal)?.message}\nsetup: ${JSON.stringify(setup)}\noperations: ${JSON.stringify(minimal)}`,
                );
            }
        }
    }, 600_000);
});
