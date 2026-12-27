import { describe, it, expect, vi } from 'vitest';

vi.mock('electron', () => ({
    app: { isPackaged: true, getPath: () => '/nowhere' },
    BrowserWindow: { getAllWindows: () => [], fromWebContents: (sender: unknown) => (sender === 'ours' ? {} : null) },
    dialog: {},
    ipcMain: { handle: vi.fn() },
}));

import { registerHandlers } from '../electron/ipc';
import { settingsHandlers } from '../electron/ipc/settings';
import { checkConfig, toLevels } from '../electron/ipc/tournaments';
import { ipcMain } from 'electron';
import { REQUESTS } from '../shared/ipc';
import type { CreateTournamentConfig, SettingKey } from '../shared/types';

describe('handlers', () => {
    it('exist for every request the page can make, and only answer the app page', () => {
        registerHandlers();
        const registered = new Map(vi.mocked(ipcMain.handle).mock.calls);
        expect([...registered.keys()].sort()).toEqual(Object.keys(REQUESTS).sort());
        const ask = (sender: string, parent: object | null) =>
            registered.get('getTournamentState')!({
                sender,
                senderFrame: { parent },
            } as unknown as Electron.IpcMainInvokeEvent) as unknown;
        expect(ask('ours', null)).toMatchObject({ isActive: false });
        expect(() => ask('ours', {})).toThrow('unknown page'); // a frame inside the page
        expect(() => ask('other', null)).toThrow('unknown page');
    });

    it('refuse settings the page has no business changing', () => {
        expect(() => settingsHandlers.setSetting('activeTournamentId' as SettingKey, '7')).toThrow('Invalid setting');
        expect(() => settingsHandlers.setSetting('language', 5 as unknown as string)).toThrow('Invalid setting');
    });
});

describe('creating a tournament', () => {
    const config: CreateTournamentConfig = {
        name: 'Friday Night',
        structureId: 1,
        playerIds: [1, 2],
        tableCount: 1,
        maxPlayersPerTable: 9,
        autoBalance: true,
        autoMerge: true,
        shuffleFinalTable: true,
        entryFee: 12.5,
        lastEntryLevel: 4,
        rebuy: { price: 12.5, chips: 5000, lastLevel: 4 },
        addOn: null,
        prizes: [
            { place: 1, amount: 20 },
            { place: 3, amount: 5 },
        ],
    };

    it('accepts what the form sends', () => {
        expect(() => checkConfig(config)).not.toThrow();
        expect(() => checkConfig({ ...config, entryFee: 0, prizes: [] })).not.toThrow();
    });

    it.each<[string, Partial<CreateTournamentConfig>]>([
        ['no name', { name: '  ' }],
        ['no players', { playerIds: [] }],
        ['no tables', { tableCount: 0 }],
        ['half a seat', { maxPlayersPerTable: 8.5 }],
        ['a huge table', { maxPlayersPerTable: 1e9 }],
        ['a negative fee', { entryFee: -1 }],
        ['a level that does not exist', { lastEntryLevel: 0 }],
        ['half a level', { lastEntryLevel: 1.5 }],
        ['a rebuy that pays the player', { rebuy: { price: -5, chips: 100, lastLevel: null } }],
        ['an add-on without chips', { addOn: { price: 5, chips: 0, lastLevel: null } }],
        ['a rebuy until level 0', { rebuy: { price: 5, chips: 100, lastLevel: 0 } }],
        ['a fee that is not a number', { entryFee: NaN }],
        ['a prize for place 0', { prizes: [{ place: 0, amount: 10 }] }],
        [
            'two prizes for one place',
            {
                prizes: [
                    { place: 1, amount: 10 },
                    { place: 1, amount: 5 },
                ],
            },
        ],
        ['a negative prize', { prizes: [{ place: 1, amount: -10 }] }],
    ])('refuses %s', (_what, change) => {
        expect(() => checkConfig({ ...config, ...change })).toThrow();
    });

    it('turns the minutes of a structure into seconds', () => {
        const structure = (data: string) => ({ id: 1, name: 'S', starting_chips: 1000, data });
        expect(toLevels(structure('[{"smallBlind":1,"bigBlind":2,"duration":15}]'))).toEqual([
            { smallBlind: 1, bigBlind: 2, duration: 900 },
        ]);
        expect(() => toLevels(structure('[]'))).toThrow('no levels');
        expect(() => toLevels(structure('oops'))).toThrow('cannot be read');
    });
});
