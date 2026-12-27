import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';

vi.mock('electron', () => ({
    app: { isPackaged: true, getPath: () => '/nowhere' },
    BrowserWindow: { getAllWindows: () => [] },
    powerSaveBlocker: { start: vi.fn(() => 1), stop: vi.fn() },
}));
vi.mock('../electron/db', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../electron/db')>()),
    getRunningTournament: vi.fn(() => undefined),
    createTournament: vi.fn(() => 7),
    updateTournamentState: vi.fn(),
    setActiveTournament: vi.fn(),
}));

import { Channel as AppChannel, nameOfSecret, newSecret, readGreeting } from '../electron/phone/channel';
import { findAddresses } from '../electron/phone/addresses';
import { readBuiltPage } from '../electron/phone/pages';
import { PhoneRemote, type PhoneRemoteOptions } from '../electron/phone/remote';
import { runPhoneRequest, settingsForPhones, stateForPhones } from '../electron/phone/requests';
import { tournamentManager } from '../electron/tournament';
import { UserError } from '../electron/texts';
import { CLOSE_CODES, type AppMessage, type PhoneMessage } from '../shared/phone';
import type { PhoneRemoteState } from '../shared/types';
import { Channel as PhoneChannel, readSecret } from '../src/phone/channel';

const PLAYERS = Array.from({ length: 5 }, (_, i) => ({
    id: i + 1,
    name: `Player ${i + 1}`,
    photo_path: `/home/someone/photos/${i + 1}.webp`,
}));

function startTournament() {
    tournamentManager.initialize(
        {
            name: 'Friday',
            levels: [1, 2, 3].map((n) => ({ smallBlind: n, bigBlind: 2 * n, duration: 600 })),
            players: PLAYERS,
            playersPerTable: 9,
            tableCount: 1,
            autoBalance: true,
            autoMerge: true,
            shuffleFinalTable: true,
            startingChips: 1000,
            prizes: [],
            entryFee: 10,
            lastEntryLevel: null,
            rebuy: { price: 10, chips: 1000, lastLevel: null },
            addOn: null,
            currency: 'EUR',
        },
        { id: 1, name: 'S' },
    );
    tournamentManager.randomizeSeating();
}

describe('the encrypted connection', () => {
    function connect(phoneSecret = newSecret(), appSecret = phoneSecret) {
        const phone = new PhoneChannel(new Uint8Array(phoneSecret));
        const { phoneNonce, secretName } = readGreeting(Buffer.from(phone.greeting()))!;
        const app = new AppChannel(appSecret, phoneNonce);
        phone.start(app.nonce);
        return { phone, app, secretName };
    }

    it('brings messages both ways, whatever is in them', () => {
        const secret = newSecret();
        const { phone, app, secretName } = connect(secret);
        expect(secretName).toBe(nameOfSecret(secret));
        for (const text of ['', 'Zoé 🃏', 'x'.repeat(100_000)]) {
            expect(app.open(Buffer.from(phone.seal(text)))).toBe(text);
            expect(phone.open(app.seal(text))).toBe(text);
        }
    });

    it('says nothing readable, and nothing twice', () => {
        const { app } = connect();
        const [first, second] = [app.seal('Player 1'), app.seal('Player 1')];
        expect(first.toString('latin1')).not.toContain('Player');
        expect(first.equals(second)).toBe(false);
    });

    it('refuses another secret', () => {
        const { phone, app } = connect(newSecret(), newSecret());
        expect(() => app.open(Buffer.from(phone.seal('pause')))).toThrow();
        expect(() => phone.open(app.seal('state'))).toThrow();
    });

    it('refuses what was changed, repeated, left out, sent back or cut off', () => {
        const attempts: ((c: ReturnType<typeof connect>) => unknown)[] = [
            ({ phone, app }) => {
                const message = Buffer.from(phone.seal('pause'));
                message[0] ^= 1;
                return app.open(message);
            },
            ({ phone, app }) => {
                const message = Buffer.from(phone.seal('rebuy'));
                expect(app.open(message)).toBe('rebuy');
                return app.open(message);
            },
            ({ phone, app }) => {
                phone.seal('never arrives');
                return app.open(Buffer.from(phone.seal('second')));
            },
            ({ app }) => app.open(app.seal('from the app')),
            ({ phone, app }) => app.open(Buffer.from(phone.seal('pause')).subarray(0, 10)),
            ({ phone, app }) => app.open(Buffer.from(phone.seal('pause')).subarray(0, -1)),
        ];
        for (const attempt of attempts) expect(() => attempt(connect())).toThrow();
    });

    it('refuses what was recorded in an earlier connection with the same secret', () => {
        const secret = newSecret();
        const recorded = Buffer.from(connect(secret).phone.seal('rebuy'));
        expect(() => connect(secret).app.open(recorded)).toThrow();
    });

    it('reads a secret from an address, and nothing else', () => {
        const secret = newSecret();
        expect(Buffer.from(readSecret(secret.toString('base64url'))!).equals(secret)).toBe(true);
        for (const wrong of ['', 'abc', '%%%', secret.toString('base64url') + 'AAAA']) {
            expect(readSecret(wrong)).toBeNull();
        }
        expect(readGreeting(Buffer.alloc(23))).toBeNull();
        expect(readGreeting(Buffer.alloc(25))).toBeNull();
    });
});

describe('the addresses of the computer', () => {
    const ipv4 = (address: string, internal = false) =>
        ({ family: 'IPv4', address, internal }) as os.NetworkInterfaceInfo;

    it('puts the one a phone can reach first', () => {
        const found = findAddresses({
            lo: [ipv4('127.0.0.1', true)],
            tailscale0: [ipv4('100.67.1.2')],
            docker0: [ipv4('172.17.0.1')],
            'vEthernet (Default Switch)': [ipv4('172.20.0.1')],
            enp2s0: [ipv4('192.168.1.128'), { family: 'IPv6', address: 'fe80::1' } as os.NetworkInterfaceInfo],
            wlan1: [ipv4('169.254.3.4')],
            eth1: [ipv4('81.2.3.4')],
        });
        expect(found.map(({ address }) => address)).toEqual([
            '192.168.1.128',
            '81.2.3.4',
            '172.17.0.1',
            '172.20.0.1',
            '100.67.1.2',
        ]);
        expect(found[0]).toEqual({ address: '192.168.1.128', network: 'enp2s0' });
    });

    it('knows the usual names of real networks', () => {
        const real = ['Wi-Fi', 'WLAN', 'Ethernet', 'Ethernet 2', 'en0', 'eth0', 'wlp3s0', 'Drahtlosnetzwerkverbindung'];
        for (const name of real) {
            const found = findAddresses({ utun3: [ipv4('10.8.0.2')], [name]: [ipv4('10.0.0.5')] });
            expect(found[0].network).toBe(name);
        }
    });

    it('is empty without a network', () => {
        expect(findAddresses({ lo: [ipv4('127.0.0.1', true)], gone: undefined })).toEqual([]);
    });
});

describe('what a phone may ask for', () => {
    beforeEach(startTournament);

    it('is done in the tournament it saw', () => {
        runPhoneRequest('bustPlayer', [2], 7);
        expect(tournamentManager.getState().bustedPlayers.map((p) => p.id)).toEqual([2]);
        runPhoneRequest('buy', [2, 'rebuy', 0], 7);
        expect(tournamentManager.getState().purchases).toHaveLength(1);
        expect(() => runPhoneRequest('bustPlayer', [3], 8)).toThrow(UserError);
        expect(() => runPhoneRequest('bustPlayer', [3], undefined)).toThrow(UserError);
        expect(tournamentManager.getState().bustedPlayers).toEqual([]);
    });

    it.each<[string, unknown, unknown]>([
        ['ends the tournament', 'stopTournament', []],
        ['exports the data', 'exportData', []],
        ['reads the players', 'getPlayers', []],
        ['uses a name every object has', 'constructor', []],
        ['uses no name', undefined, []],
        ['leaves out an argument', 'bustPlayer', []],
        ['adds an argument', 'startTimer', [1]],
        ['sends a text for a number', 'bustPlayer', ['2']],
        ['sends no list', 'bustPlayer', 2],
        ['sends half a second', 'setTimeLeft', [1.5]],
        ['sends less than nothing', 'setTimeLeft', [-1]],
        ['sends no number', 'setTimeLeft', [null]],
        ['buys something else', 'buy', [2, 'beer', 0]],
        ['does not say how many there were', 'buy', [2, 'rebuy']],
        ['has read something else than moves', 'markSeatMovesRead', ['all']],
        ['has read moves that are none', 'markSeatMovesRead', [[{ playerName: 'A', from: [[[]]], to: null }]]],
    ])('is refused if it %s', (_what, name, args) => {
        const before = tournamentManager.getState();
        expect(() => runPhoneRequest(name, args, 7)).toThrow();
        expect(tournamentManager.getState()).toEqual(before);
    });

    it('does not give a seat to two people', () => {
        const { tables } = tournamentManager.getState();
        const seat = tables[0].seats.find((s) => s.player)!;
        const other = tables[0].seats.find((s) => s.player && s !== seat)!.player!;
        const give = (id: number) => runPhoneRequest('seatPlayer', [id, 1, seat.seatNumber], 7);
        expect(() => give(other.id)).toThrow('Someone else');
        expect(() => give(seat.player!.id)).not.toThrow(); // two people wanted the same
        expect(tournamentManager.getState().tables).toEqual(tables);
    });

    it('includes that the seat changes were announced', () => {
        const send = vi.fn();
        tournamentManager.addViewer({ send });
        const from = { kind: 'unassigned' };
        const moves = [
            { playerName: 'A', from, to: { kind: 'seat', tableNumber: 1, seatNumber: 2 }, reason: 'random' },
        ];
        runPhoneRequest('markSeatMovesRead', [moves], 7);
        expect(send).toHaveBeenCalledExactlyOnceWith('onSeatMovesRead', moves);
    });

    it('gets no paths and no other settings', () => {
        tournamentManager.bustPlayer(1);
        tournamentManager.unbustPlayer(1);
        tournamentManager.bustPlayer(2);
        const state = tournamentManager.getState();
        expect(JSON.stringify(state)).toContain('/home/someone');
        const sent = stateForPhones(state);
        expect(JSON.stringify(sent)).not.toContain('photo');
        expect(sent.unassignedPlayers).toEqual([{ id: 1, name: 'Player 1' }]);
        expect(sent.tables[0].seats).toHaveLength(9);
        expect(
            settingsForPhones({ language: 'fr', currency: 'CHF', projectorTheme: '{"logoPath":"/home/someone/x"}' }),
        ).toEqual({ language: 'fr', currency: 'CHF' });
    });
});

describe('the pages for a phone', () => {
    let folder: string;
    beforeEach(() => {
        folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dmi-pages-'));
        fs.mkdirSync(path.join(folder, 'dist', 'assets'), { recursive: true });
        for (const name of ['dist/phone.html', 'dist/index.html', 'dist/assets/phone-1.js', 'secret.html']) {
            fs.writeFileSync(path.join(folder, name), name);
        }
    });
    afterEach(() => fs.rmSync(folder, { recursive: true }));
    const read = async (target: string) => (await readBuiltPage(path.join(folder, 'dist'), target))?.body.toString();

    it('are the only files it gets', async () => {
        expect(await read('/')).toBe('dist/phone.html');
        expect(await read('/?utm=1')).toBe('dist/phone.html');
        expect(await read('/assets/phone-1.js')).toBe('dist/assets/phone-1.js');
        for (const target of [
            '/index.html',
            '/../secret.html',
            '/assets/../../secret.html',
            '/assets/..%2f..%2fsecret.html',
            '/assets/..',
            '/assets/',
            '//assets/phone-1.js',
            '/assets/missing.js',
            '',
        ]) {
            expect(await read(target), target).toBeUndefined();
        }
    });

    it('are in memory once, however many ask', async () => {
        const all = await Promise.all(
            Array.from({ length: 5 }, () => readBuiltPage(path.join(folder, 'dist'), '/assets/phone-1.js')),
        );
        expect(new Set(all.map((file) => file!.body)).size).toBe(1);
    });
});

describe('phones', () => {
    let remote: PhoneRemote;
    let state: PhoneRemoteState;
    const runRequest = vi.fn<PhoneRemoteOptions['runRequest']>();
    const open = new Set<WebSocket>();

    beforeEach(async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        startTournament();
        runRequest.mockReset();
        remote = new PhoneRemote({
            getState: () => tournamentManager.getState(),
            getSettings: () => ({ language: 'fr', projectorTheme: '{}' }),
            findAddresses: () => [{ address: '127.0.0.1', network: 'lo' }],
            readPage: (target) =>
                Promise.resolve(target === '/' ? { type: 'text/html', body: Buffer.from('hi') } : null),
            runRequest,
            onChange: (next) => (state = next),
            port: 47_170 + Number(process.env.VITEST_POOL_ID ?? 0) * 20,
        });
        await remote.showCode();
    });
    afterEach(() => {
        for (const socket of open) socket.terminate();
        open.clear();
        remote.stop();
        vi.restoreAllMocks();
    });

    function openSocket(origin = `http://127.0.0.1:${state.port}`) {
        const socket = new WebSocket(`ws://127.0.0.1:${state.port}/connection`, { origin });
        open.add(socket);
        return socket;
    }

    // As the page on the phone does it.
    function connect(secret: string) {
        const socket = openSocket();
        const channel = new PhoneChannel(readSecret(secret)!);
        const messages: AppMessage[] = [];
        let closeCode: number | undefined;
        socket.on('open', () => socket.send(channel.greeting()));
        socket.on('close', (code) => (closeCode = code));
        const send = (message: PhoneMessage) => socket.send(channel.seal(JSON.stringify(message)));
        socket.on('message', (data: Buffer) => {
            if (channel.isReady) {
                messages.push(JSON.parse(channel.open(data)) as AppMessage);
                return;
            }
            channel.start(data);
            send({ type: 'hello', device: 'iPhone' });
        });
        const find = <T extends AppMessage['type']>(type: T) =>
            vi.waitFor(() => {
                const found = messages.find((m) => m.type === type);
                if (!found) throw new Error(`No ${type}`);
                return found as AppMessage & { type: T };
            });
        const closed = () =>
            vi.waitFor(() => (closeCode === undefined ? Promise.reject(new Error('open')) : closeCode));
        return { socket, channel, messages, send, find, closed };
    }

    async function pair() {
        const before = state.phones.length;
        const phone = connect(state.code!);
        const { secret } = await phone.find('welcome');
        phone.send({ type: 'stored' });
        await vi.waitFor(() => expect(state.phones).toHaveLength(before + 1));
        await vi.waitFor(() => expect(phone.messages.filter((m) => m.type === 'event')).toHaveLength(2));
        return { ...phone, secret: secret! };
    }

    it('are served the page and nothing else', async () => {
        const url = `http://127.0.0.1:${state.port}`;
        const page = await fetch(url);
        expect(await page.text()).toBe('hi');
        expect(page.headers.get('cache-control')).toBe('no-store');
        expect((await fetch(`${url}/other`)).status).toBe(404);
        expect((await fetch(url, { method: 'POST' })).status).toBe(404);
    });

    it('control the tournament after scanning the code, which then is used up', async () => {
        const { code } = state;
        const phone = await pair();
        const welcome = await phone.find('welcome');
        expect(welcome.state.name).toBe('Friday');
        expect(JSON.stringify(welcome)).not.toContain('photo');
        expect(welcome.settings).toEqual({ language: 'fr' });
        expect(state.phones).toEqual([{ id: 1, name: 'iPhone', isConnected: true }]);
        expect(state.code).not.toBe(code);

        phone.send({ type: 'request', id: 5, name: 'bustPlayer', args: [2], tournament: 7 });
        expect(await phone.find('answer')).toEqual({ type: 'answer', id: 5 });
        expect(runRequest).toHaveBeenCalledExactlyOnceWith('bustPlayer', [2], 7);

        const late = connect(code!);
        expect(await late.closed()).toBe(CLOSE_CODES.unknownSecret);
    });

    it('may do nothing before they have kept their own secret', async () => {
        const phone = connect(state.code!);
        await phone.find('welcome');
        phone.send({ type: 'request', id: 1, name: 'pauseTimer', args: [], tournament: 7 });
        await phone.closed();
        expect(runRequest).not.toHaveBeenCalled();
        expect(state.phones).toEqual([]);
    });

    it('let in only the first of two that scan the same code', async () => {
        const { code } = state;
        const [first, second] = [connect(code!), connect(code!)];
        const secrets = [(await first.find('welcome')).secret, (await second.find('welcome')).secret];
        expect(secrets[0]).not.toBe(secrets[1]);
        first.send({ type: 'stored' });
        await vi.waitFor(() => expect(state.phones).toHaveLength(1));
        second.send({ type: 'stored' });
        expect(await second.closed()).toBe(CLOSE_CODES.unknownSecret);
        const again = connect(secrets[1]!);
        expect(await again.closed()).toBe(CLOSE_CODES.unknownSecret);
        expect(state.phones).toHaveLength(1);
    });

    it('come back by themselves with their own secret', async () => {
        const phone = await pair();
        phone.socket.terminate();
        await vi.waitFor(() => expect(state.phones[0].isConnected).toBe(false));
        remote.hideCode(); // stays on for the phone
        const again = connect(phone.secret);
        expect((await again.find('welcome')).secret).toBeUndefined();
        await vi.waitFor(() => expect(state.phones).toEqual([{ id: 1, name: 'iPhone', isConnected: true }]));
    });

    it('come back even if the connection was lost while they scanned', async () => {
        const lost = connect(state.code!);
        const { secret } = await lost.find('welcome');
        lost.socket.terminate();
        connect(secret!);
        await vi.waitFor(() => expect(state.phones).toHaveLength(1));
    });

    it('are told what happens, and only what concerns them', async () => {
        const phone = await pair();
        remote.send('onTournamentState', tournamentManager.getState());
        remote.send('onSoundCue', 'eliminate');
        remote.send('onSettingsUpdate', { language: 'en', projectorTheme: 'x' });
        await vi.waitFor(() =>
            expect(phone.messages.filter((m) => m.type === 'event').slice(2)).toMatchObject([
                { event: 'onTournamentState', payload: { name: 'Friday' } },
                { event: 'onSettingsUpdate', payload: { language: 'en' } },
            ]),
        );
        expect(JSON.stringify(phone.messages)).not.toMatch(/photo|projectorTheme/);
    });

    it('learn what happened while they scanned the code', async () => {
        const phone = connect(state.code!);
        await phone.find('welcome');
        tournamentManager.bustPlayer(3);
        remote.send('onTournamentState', tournamentManager.getState()); // it may not hear this yet
        phone.send({ type: 'stored' });
        await vi.waitFor(() =>
            expect(phone.messages.filter((m) => m.type === 'event').at(-1)).toMatchObject({
                payload: { bustedPlayers: [{ id: 3 }] },
            }),
        );
    });

    it('start again when the data was replaced, and what they had asked for is dropped', async () => {
        const phone = await pair();
        phone.send({ type: 'request', id: 1, name: 'pauseTimer', args: [], tournament: 7 });
        remote.restartConnections();
        await phone.closed();
        expect(runRequest).not.toHaveBeenCalled();
        const again = connect(phone.secret);
        await again.find('welcome');
        await vi.waitFor(() => expect(state.phones).toEqual([{ id: 1, name: 'iPhone', isConnected: true }]));
    });

    it('hear why something was not done, if anyone can explain it', async () => {
        const phone = await pair();
        runRequest.mockImplementationOnce(() => {
            throw new UserError('phone.otherTournament');
        });
        phone.send({ type: 'request', id: 1, name: 'pauseTimer', args: [], tournament: 7 });
        expect((await phone.find('answer')).error).toContain('another tournament');
        phone.messages.length = 0;
        runRequest.mockImplementationOnce(() => {
            throw new Error('/home/someone/secret');
        });
        phone.send({ type: 'request', id: 2, name: 'pauseTimer', args: [], tournament: 7 });
        expect(await phone.find('answer')).toEqual({ type: 'answer', id: 2, error: '' });
    });

    it('are gone once the operator disconnects them', async () => {
        const phone = await pair();
        remote.disconnect(1);
        expect(state.phones).toEqual([]);
        expect(await phone.closed()).toBe(CLOSE_CODES.unknownSecret);
        expect(await connect(phone.secret).closed()).toBe(CLOSE_CODES.unknownSecret);
    });

    it('get names that tell them apart', async () => {
        await pair();
        await pair();
        expect(state.phones.map(({ name }) => name)).toEqual(['iPhone', 'iPhone 2']);
    });

    it.each<[string, (socket: WebSocket) => void]>([
        ['a text', (socket) => socket.send('hello')],
        ['something else than a greeting', (socket) => socket.send(Buffer.alloc(30))],
        ['too much', (socket) => socket.send(Buffer.alloc(10_000))],
        ['an unknown secret', (socket) => socket.send(Buffer.alloc(24))],
    ])('are cut off when they send %s', async (_what, misbehave) => {
        const good = await pair();
        const socket = openSocket();
        const isClosed = new Promise((resolve) => socket.on('close', resolve));
        socket.on('open', () => misbehave(socket));
        await isClosed;
        good.send({ type: 'request', id: 1, name: 'pauseTimer', args: [], tournament: 7 });
        await good.find('answer');
    });

    it('are cut off when they send too much at once', async () => {
        const phone = await pair();
        for (let id = 1; id <= 500; id++) {
            phone.send({ type: 'request', id, name: 'setTimeLeft', args: [id], tournament: 7 });
        }
        await phone.closed();
        expect(runRequest.mock.calls.length).toBeLessThan(150);
    });

    it('get one answer when they are refused, whatever they go on sending', async () => {
        const find = vi.spyOn(remote, 'findSecret');
        const socket = openSocket();
        const isClosed = new Promise((resolve) => socket.on('close', resolve));
        socket.on('open', () => {
            for (let i = 0; i < 50; i++) socket.send(Buffer.alloc(24, i));
        });
        await isClosed;
        expect(find).toHaveBeenCalledOnce();
    });

    it('connect from the page of the app only', async () => {
        for (const origin of ['http://evil.example', `https://127.0.0.1:${state.port}`, '']) {
            const socket = openSocket(origin);
            await expect(new Promise((_, reject) => socket.on('error', reject))).rejects.toThrow('401');
        }
    });

    it('get one page after the other, and nobody gets thousands at once', async () => {
        const read = vi.spyOn(remote.options, 'readPage');
        const socket = net.connect({ port: state.port!, host: '127.0.0.1' });
        const isClosed = new Promise((resolve) => socket.on('close', resolve).on('error', () => {}));
        socket.write('GET / HTTP/1.1\r\nHost: a\r\n\r\n'.repeat(1000));
        await isClosed;
        expect(read.mock.calls.length).toBeLessThan(3);
    });

    it('still connect while one device takes all the connections it can get', async () => {
        const greedy = Array.from({ length: 60 }, () => net.connect({ port: state.port!, host: '127.0.0.1' }));
        let refused = 0;
        for (const socket of greedy) socket.on('error', () => {}).on('close', () => refused++);
        await vi.waitFor(() => expect(refused).toBe(40));
        // Another device: every address of 127.0.0.0/8 is this computer, except on a Mac.
        if (process.platform !== 'darwin') {
            const other = net.connect({ port: state.port!, host: '127.0.0.1', localAddress: '127.0.0.2' });
            other.write('GET / HTTP/1.0\r\n\r\n');
            const answer = await new Promise((resolve) => other.on('data', (data) => resolve(data.toString())));
            expect(answer).toContain('200 OK');
        }
        for (const socket of greedy) socket.destroy();
    });

    it('cannot connect before the operator asks for the code, or after they turned it off', async () => {
        const { port, code } = state;
        await pair();
        remote.stop();
        expect(state).toEqual({ port: null, addresses: [], code: null, phones: [] });
        await expect(fetch(`http://127.0.0.1:${port}`)).rejects.toThrow();
        await remote.showCode();
        expect(state.code).not.toBe(code);
        remote.hideCode(); // nobody scanned it
        expect(state.port).toBeNull();
    });

    it('is off if the dialog closes before it has started', async () => {
        remote.stop();
        const starting = remote.showCode();
        remote.hideCode();
        await starting;
        expect(state).toMatchObject({ port: null, code: null });
    });

    it('get another port if something else uses the usual one', async () => {
        const { options } = remote;
        const second = new PhoneRemote({ ...options, onChange: () => {} });
        await second.showCode();
        expect(second.getState().port).toBe(state.port! + 1);
        second.stop();
    });
});
