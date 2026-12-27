import { describe, it, expect } from 'vitest';
import {
    addPrize,
    toPrizeRows,
    toPrizes,
    countSeats,
    countTables,
    findProblem as findTournamentProblem,
    newForm,
    toConfig,
    type TournamentForm,
} from '../src/components/creator/tournamentForm';
import { followSuggestion } from '../src/components/creator/offersForm';
import {
    addBreak,
    addLevel,
    EMPTY_FORM,
    findProblem as findStructureProblem,
    isSameStructure,
    moveLevel,
    summarize,
    toForm,
    toStructure,
    type EditorLevel,
} from '../src/components/structure/structureForm';
import { parseAmount } from '../src/utils/amount';

describe('parseAmount', () => {
    it.each([
        ['20', 20],
        ['7.50', 7.5],
        ['7,50', 7.5],
        ['7,', 7], // still typing
        ['0', 0],
        [' 1 250 ', 1250],
        ["1'250.50", 1250.5],
        ['1’250', 1250],
        ['', null],
        ['  ', null],
    ])('reads %j as %j', (text, amount) => expect(parseAmount(text)).toBe(amount));

    // "1,000" could mean one or a thousand, so ask instead of guessing.
    it.each(['1,000', '1.000', '-5', '1e3', 'abc', '5 €', '1.2.3', '.', ',5', 'Infinity'])('refuses %j', (text) =>
        expect(parseAmount(text)).toBeNaN(),
    );
});

describe('the form for a new tournament', () => {
    const players = Array.from({ length: 10 }, (_, i) => i + 1);
    const form = (patch: Partial<TournamentForm> = {}): TournamentForm => ({
        ...newForm([4, 5], players),
        name: ' Friday ',
        ...patch,
    });

    it('starts with everyone selected and enough tables', () => {
        expect(countTables(form())).toBe(2);
        expect(countSeats(form())).toBe(18);
        expect(findTournamentProblem(form())).toBeNull();
        expect(toConfig(form())).toEqual({
            name: 'Friday',
            structureId: 4,
            playerIds: players,
            tableCount: 2,
            maxPlayersPerTable: 9,
            autoBalance: true,
            autoMerge: true,
            shuffleFinalTable: true,
            entryFee: 0,
            lastEntryLevel: null,
            rebuy: null,
            addOn: null,
            prizes: [],
        });
    });

    it('follows the number of players until a number of tables is entered', () => {
        expect(countTables(form({ playersPerTable: 3 }))).toBe(4);
        expect(countTables(form({ playersPerTable: 3, tableCount: 6 }))).toBe(6);
        expect(countTables(form({ playersPerTable: null }))).toBe(1);
    });

    it.each<[string, Partial<TournamentForm>]>([
        ['creator.nameMissing', { name: '  ' }],
        ['creator.pleaseSelectStructure', { structureId: null }],
        ['creator.invalidTableSize', { playersPerTable: null }],
        ['creator.invalidTableSize', { playersPerTable: 8.5 }],
        ['creator.invalidTableSize', { playersPerTable: 11 }],
        ['creator.invalidTableSize', { playersPerTable: -9, tableCount: -2 }],
        ['creator.invalidTableCount', { tableCount: 0 }],
        ['creator.invalidTableCount', { tableCount: 1.5 }],
        ['creator.pleaseSelectPlayers', { playerIds: [] }],
        ['creator.notEnoughSeats', { tableCount: 1 }],
        ['creator.invalidAmount', { entryFee: NaN }],
        ['creator.invalidLevel', { lastEntryLevel: 0 }],
        ['creator.invalidLevel', { rebuy: { price: 10, chips: 100, lastLevel: 1.5 } }],
        ['creator.invalidChips', { rebuy: { price: 10, chips: null, lastLevel: null } }],
        ['creator.priceMissing', { rebuy: { price: null, chips: 100, lastLevel: null } }],
        ['creator.invalidChips', { addOn: { price: 10, chips: 0, lastLevel: null } }],
        ['creator.invalidAmount', { addOn: { price: NaN, chips: 100, lastLevel: null } }],
        ['creator.invalidAmount', { prizes: [{ key: 0, amount: NaN }] }],
    ])('explains %s', (problem, patch) => expect(findTournamentProblem(form(patch))).toBe(problem));

    it('keeps the places of prizes when one in between is empty', () => {
        const amounts = [500, null, 200.5, 0];
        const { prizes, entryFee } = toConfig(
            form({ entryFee: 7.5, prizes: amounts.map((amount, key) => ({ key, amount })) }),
        );
        expect(entryFee).toBe(7.5);
        expect(prizes).toEqual([
            { place: 1, amount: 500 },
            { place: 3, amount: 200.5 },
        ]);
    });

    it('shows the prizes of a tournament as they were entered', () => {
        const prizes = [
            { place: 1, amount: 500 },
            { place: 3, amount: 200.5 },
        ];
        expect(toPrizeRows(prizes).map((row) => row.amount)).toEqual([500, null, 200.5]);
        expect(toPrizes(toPrizeRows(prizes))).toEqual(prizes);
        expect(toPrizeRows([])).toEqual([{ key: 0, amount: null }]);
    });

    it('lets a rebuy follow the entry fee and the chips until they are changed', () => {
        const suggestion = (price: number | null, chips: number) => ({ price, chips, lastLevel: null });
        const offers = { lastEntryLevel: null, rebuy: suggestion(null, 100), addOn: suggestion(5, 100) };
        const after = followSuggestion(offers, suggestion(null, 100), suggestion(20, 250));
        expect(after.rebuy).toEqual(suggestion(20, 250));
        expect(after.addOn).toEqual(suggestion(5, 250));
    });

    it('takes over rebuys and add-ons, also free ones', () => {
        const rebuy = { price: 20, chips: 5000, lastLevel: 4 };
        const config = toConfig(form({ rebuy, addOn: { price: 0, chips: 2000, lastLevel: null } }));
        expect(config).toMatchObject({ rebuy, addOn: { price: 0, chips: 2000, lastLevel: null } });
    });

    it('gives every new prize row a key of its own', () => {
        const rows = addPrize(addPrize(newForm([], []).prizes));
        const afterRemoval = addPrize(rows.filter((_, i) => i !== 1));
        expect(new Set(afterRemoval.map((r) => r.key)).size).toBe(3);
    });
});

describe('the form for a structure', () => {
    const withLevels = (levels: EditorLevel[]) => ({ ...EMPTY_FORM, name: 'Turbo', levels });
    const change = (levels: EditorLevel[], i: number, patch: Partial<EditorLevel>) =>
        withLevels(levels.map((level, j) => (i === j ? { ...level, ...patch } : level)));

    it('continues after a break with the last level, not with the break', () => {
        const levels = addLevel(addBreak(addLevel([]).map((level) => ({ ...level, duration: 20, ante: 5 }))));
        expect(levels).toMatchObject([
            { smallBlind: 25, bigBlind: 50, ante: 5, duration: 20, isBreak: false },
            { smallBlind: 0, bigBlind: 0, ante: 0, duration: 15, isBreak: true },
            { smallBlind: 50, bigBlind: 100, ante: 5, duration: 20, isBreak: false },
        ]);
        expect(findStructureProblem(withLevels(levels))).toBeNull();
    });

    it('moves levels and stays within the list', () => {
        const levels = addBreak(addLevel(addLevel([])));
        const [a, b, c] = levels;
        expect(moveLevel(levels, 0, 1)).toEqual([b, a, c]);
        expect(moveLevel(levels, 2, 0)).toEqual([c, a, b]);
        expect(moveLevel(levels, 0, -1)).toBe(levels);
        expect(moveLevel(levels, 2, 3)).toBe(levels);
    });

    it('is the same after saving and loading, whatever the keys are', () => {
        const form = withLevels(addBreak(addLevel([])));
        const loaded = toForm({ id: 1, ...toStructure(form) });
        expect(isSameStructure(form, loaded)).toBe(true);
        expect(isSameStructure(form, { ...form, startingChips: null })).toBe(false);
        expect(toStructure(form).data).not.toContain('key');
    });

    it('reads levels from early versions, which have no ante', () => {
        const data = '[{"smallBlind":10,"bigBlind":20,"duration":15}]';
        const { levels } = toForm({ id: 1, name: 'Old', starting_chips: 1000, data });
        expect(levels[0]).toMatchObject({ ante: 0, isBreak: false });
        expect(() => toForm({ id: 1, name: 'Bad', starting_chips: 1000, data: 'null' })).toThrow();
    });

    it('explains what must be corrected, counting levels as the players do', () => {
        const levels = addLevel(addBreak(addLevel([]))); // level 1, break, level 2
        const problem = (i: number, patch: Partial<EditorLevel>) => findStructureProblem(change(levels, i, patch));
        expect(problem(2, { bigBlind: 20 })).toEqual({ key: 'editor.validationBlinds', n: 2 });
        expect(problem(2, { smallBlind: null })).toEqual({ key: 'editor.validationBlinds', n: 2 });
        expect(problem(0, { ante: -1 })).toEqual({ key: 'editor.validationAnte', n: 1 });
        expect(problem(0, { ante: 2.5 })).toEqual({ key: 'editor.validationAnte', n: 1 });
        expect(problem(0, { duration: 0 })).toEqual({ key: 'editor.validationDuration', n: 1 });
        expect(problem(1, { duration: null })).toEqual({ key: 'editor.validationBreak' });
        expect(findStructureProblem(withLevels(addBreak([])))).toEqual({ key: 'editor.validationNoLevels' });
        expect(findStructureProblem({ ...withLevels(levels), name: ' ' })).toEqual({ key: 'editor.validationName' });
        expect(findStructureProblem({ ...withLevels(levels), startingChips: 10.5 })).toEqual({
            key: 'editor.validationStartingChips',
        });
    });

    it('is summed up for the list, breaks included in the duration only', () => {
        const withData = (data: string) => summarize({ id: 1, name: 'A', starting_chips: 100, data });
        const { data } = toStructure(withLevels(addLevel(addBreak(addLevel([])))));
        expect(withData(data)).toMatchObject({
            levels: 2,
            minutes: 45,
            first: { smallBlind: 25, bigBlind: 50 },
            last: { smallBlind: 50, bigBlind: 100 },
        });
        expect(withData('[]')).toMatchObject({ levels: 0, minutes: 0, first: undefined });
        expect(withData('{oops')).toBeNull();
    });
});
