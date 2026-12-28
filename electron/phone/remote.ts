import http from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import type { ApiEvents } from '../../shared/ipc';
import {
    ALIVE_EVERY_MS,
    CLOSE_CODES,
    PHONE_EVENTS,
    type AppMessage,
    type PhoneEvent,
    type PhoneMessage,
} from '../../shared/phone';
import type { NetworkAddress, PhoneRemoteState, TournamentState } from '../../shared/types';
import { UserError } from '../texts';
import type { Viewer } from '../tournament/manager';
import { Channel, nameOfSecret, newSecret, readGreeting } from './channel';
import type { PageFile } from './pages';
import { settingsForPhones, stateForPhones } from './requests';

// The same every time if possible, so that a firewall has to allow it only once.
export const PORT = 4717;
const PORTS_TO_TRY = 10;

// Anyone in the network can connect, also without the code. That must not stop the phones or the
// app.
const MAX_CONNECTIONS = 200;
const MAX_CONNECTIONS_PER_ADDRESS = 20; // a browser opens six for a page
const IDLE_TIMEOUT_MS = 10_000; // for a page that nobody reads
const MAX_MESSAGE_BYTES = 256 * 1024; // from a phone: the seats of everyone, after a draw
const MAX_WAITING_BYTES = 4 * 1024 * 1024; // for a phone that does not take them
const GREETING_TIMEOUT_MS = 10_000;
const MAX_SILENCES = 5; // times ALIVE_EVERY_MS
const MAX_MESSAGES = 100; // from one phone, each ALIVE_EVERY_MS

export interface PhoneRemoteOptions {
    getState: () => TournamentState;
    getSettings: () => Record<string, string>;
    findAddresses: () => NetworkAddress[];
    readPage: (target: string) => Promise<PageFile | null>;
    runRequest: (name: unknown, args: unknown, tournamentId: unknown) => void;
    onChange: (state: PhoneRemoteState) => void;
    port?: number;
}

interface Secret {
    bytes: Buffer;
    name: string; // see nameOfSecret
}

interface Phone {
    id: number;
    name: string;
    secret: Secret;
    connections: Set<Connection>; // more than one when its browser shows the page twice
}

// What is on the screen of the computer. Whoever scans it gets a secret of their own, so that a
// photo of the code is worth nothing afterwards.
interface Code {
    secret: Secret;
    // One for each connection that used the code. The first phone to keep its own is the one that
    // is let in; the code and the others are then worth nothing.
    offered: Secret[];
}

// Lets phones in the same network control the tournament: serves them the page, and talks to
// the ones that scanned the code. Nothing listens until the operator asks for the code, and
// nothing about it is stored: after a restart every phone has to scan again.
export class PhoneRemote implements Viewer {
    private server: http.Server | null = null;
    private starting: Promise<void> | null = null;
    private sockets: WebSocketServer | null = null;
    private pulse: NodeJS.Timeout | null = null;
    private readonly connections = new Set<Connection>();

    private code: Code | null = null;
    private isCodeWanted = false; // the operator can close the dialog before it has started
    private phones: Phone[] = [];
    private lastId = 0;

    constructor(readonly options: PhoneRemoteOptions) {}

    getState(): PhoneRemoteState {
        return {
            port: this.server ? (this.server.address() as AddressInfo).port : null,
            addresses: this.server ? this.options.findAddresses() : [],
            code: this.code?.secret.bytes.toString('base64url') ?? null,
            phones: this.phones.map(({ id, name, connections }) => ({ id, name, isConnected: connections.size > 0 })),
        };
    }

    // ----- What the operator does

    async showCode() {
        this.isCodeWanted = true;
        await this.start();
        if (!this.isCodeWanted) return this.hideCode();
        this.code ??= newCode();
        this.announce();
    }

    // The code is not on the screen anymore, so it must not work anymore.
    hideCode() {
        this.isCodeWanted = false;
        this.code = null;
        if (this.phones.length === 0) this.stop();
        else this.announce();
    }

    disconnect(id: number) {
        const phone = this.phones.find((p) => p.id === id);
        if (!phone) return;
        this.phones = this.phones.filter((p) => p !== phone);
        for (const connection of phone.connections) connection.refuse();
        this.announce();
    }

    // The phones come back by themselves and get everything anew. What they had asked for and was
    // not done yet is dropped.
    restartConnections() {
        for (const connection of this.connections) connection.end();
    }

    // Disconnects every phone and leaves the network.
    stop() {
        this.isCodeWanted = false;
        this.code = null;
        this.phones = [];
        for (const connection of this.connections) connection.refuse();
        if (this.pulse) clearInterval(this.pulse);
        this.pulse = null;
        this.sockets?.close();
        this.sockets = null;
        this.server?.close();
        this.server?.closeAllConnections();
        this.server = null;
        this.announce();
    }

    private announce() {
        this.options.onChange(this.getState());
    }

    // ----- What the phones are told

    send<K extends keyof ApiEvents>(event: K, payload: ApiEvents[K]) {
        if (!Object.hasOwn(PHONE_EVENTS, event)) return;
        const ready = [...this.connections].filter((connection) => connection.phone);
        if (ready.length === 0) return; // every second of every tournament ends up here
        const text = JSON.stringify(toMessage(event as PhoneEvent, payload as ApiEvents[PhoneEvent]));
        for (const connection of ready) connection.sendText(text);
    }

    // ----- Connections

    private start() {
        if (this.server) return Promise.resolve();
        this.starting ??= this.listen().finally(() => (this.starting = null));
        return this.starting;
    }

    private async listen() {
        const answering = new WeakSet<Socket>();
        const server = http.createServer((request, response) => {
            // Browsers wait for an answer before they ask again. Thousands of requests at once
            // would fill the memory.
            const { socket } = request;
            if (answering.has(socket)) {
                socket.destroy();
                return;
            }
            answering.add(socket);
            response.on('close', () => answering.delete(socket));
            void this.serve(request, response);
        });
        server.maxConnections = MAX_CONNECTIONS;
        server.timeout = IDLE_TIMEOUT_MS; // not for the connections of phones: ws switches it off
        limitPerAddress(server);
        const first = this.options.port ?? PORT;
        for (let port = first; ; port++) {
            try {
                // In every network of the computer: the operator may choose another address, and
                // it can change during the evening.
                await listenOn(server, port);
                break;
            } catch (e) {
                console.error(`Cannot listen on port ${port}`, e);
                if (port === first + PORTS_TO_TRY - 1) throw new UserError('phone.cannotStart', {}, { cause: e });
            }
        }
        server.on('error', (e) => console.error('The connection for phones has a problem', e));

        const sockets = new WebSocketServer({
            server,
            path: '/connection',
            maxPayload: MAX_MESSAGE_BYTES,
            perMessageDeflate: false,
            // Only from the page this app serves, and not from any other the browser has open.
            verifyClient: ({ origin, req }: { origin?: string; req: http.IncomingMessage }) =>
                origin === `http://${req.headers.host}`,
        });
        sockets.on('connection', (socket) => {
            const connection = new Connection(this, socket);
            this.connections.add(connection);
            socket.on('close', () => this.forget(connection));
        });
        sockets.on('error', (e) => console.error('The connection for phones has a problem', e));
        this.server = server;
        this.sockets = sockets;
        this.pulse = setInterval(() => {
            for (const connection of this.connections) connection.checkAlive();
        }, ALIVE_EVERY_MS);
    }

    private async serve(request: http.IncomingMessage, response: http.ServerResponse) {
        try {
            const isRead = request.method === 'GET' || request.method === 'HEAD';
            const file = isRead ? await this.options.readPage(request.url ?? '/') : null;
            response.setHeader('X-Content-Type-Options', 'nosniff');
            response.setHeader('X-Frame-Options', 'DENY');
            response.setHeader('Referrer-Policy', 'no-referrer');
            response.setHeader('Cache-Control', 'no-store'); // the next version has other pages
            if (file) response.setHeader('Content-Type', file.type);
            response.writeHead(file ? 200 : 404).end(file && request.method === 'GET' ? file.body : undefined);
        } catch (e) {
            console.error('A page for a phone could not be loaded', e);
            if (!response.headersSent) response.writeHead(500);
            response.end();
        }
    }

    private forget(connection: Connection) {
        this.connections.delete(connection);
        if (connection.phone?.connections.delete(connection)) this.announce();
    }

    // The secret with this name, if a phone may use it.
    findSecret(name: string): Secret | undefined {
        const known = this.phones.map((phone) => phone.secret);
        if (this.code) known.push(this.code.secret, ...this.code.offered);
        return known.find((secret) => secret.name === name);
    }

    // A secret of its own for a phone that has just scanned the code. Undefined if it has one.
    offerSecret(secret: Secret): Secret | undefined {
        if (this.code?.secret !== secret) return undefined;
        const offered = createSecret();
        this.code.offered.push(offered);
        return offered;
    }

    // The phone has a secret of its own. If it is a new one, this is the moment the code is used
    // up: earlier, a connection lost at the wrong moment would leave the phone with nothing.
    welcome(connection: Connection, secret: Secret, device: string) {
        let phone = this.phones.find((p) => p.secret === secret);
        if (!phone) {
            if (!this.code?.offered.includes(secret)) return connection.refuse(); // someone was faster
            phone = { id: ++this.lastId, name: this.nameFor(device), secret, connections: new Set() };
            this.phones.push(phone);
            this.code = newCode();
        }
        phone.connections.add(connection);
        connection.phone = phone;
        this.announce();
    }

    // "iPhone", and the next one "iPhone 2".
    private nameFor(device: string): string {
        const isTaken = (name: string) => this.phones.some((phone) => phone.name === name);
        let name = device;
        for (let n = 2; isTaken(name); n++) name = `${device} ${n}`;
        return name;
    }
}

function createSecret(): Secret {
    const bytes = newSecret();
    return { bytes, name: nameOfSecret(bytes) };
}

const newCode = (): Code => ({ secret: createSecret(), offered: [] });

function limitPerAddress(server: http.Server) {
    const counts = new Map<string, number>();
    server.on('connection', (socket) => {
        const address = socket.remoteAddress ?? '';
        const count = (counts.get(address) ?? 0) + 1;
        if (count > MAX_CONNECTIONS_PER_ADDRESS) {
            socket.destroy();
            return;
        }
        counts.set(address, count);
        socket.on('close', () => {
            const left = counts.get(address)! - 1;
            if (left > 0) counts.set(address, left);
            else counts.delete(address);
        });
    });
}

const listenOn = (server: http.Server, port: number) =>
    new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '0.0.0.0', () => {
            server.off('error', reject);
            resolve();
        });
    });

function toMessage(event: PhoneEvent, payload: ApiEvents[PhoneEvent]): AppMessage {
    if (event === 'onTournamentState') {
        return { type: 'event', event, payload: stateForPhones(payload as TournamentState) };
    }
    if (event === 'onSettingsUpdate') {
        return { type: 'event', event, payload: settingsForPhones(payload as Record<string, string>) };
    }
    return { type: 'event', event, payload } as AppMessage;
}

// One connection. Whatever is wrong with what arrives, it ends, and the phone starts again.
class Connection {
    phone: Phone | null = null; // once it may control the tournament
    private channel: Channel | null = null;
    private secret: Secret | null = null; // that of the code, until the phone has one of its own
    private device: string | null = null; // once it has said hello
    private silences = 0;
    private messages = 0; // since the last checkAlive()
    private readonly timeout: NodeJS.Timeout;

    constructor(
        private readonly remote: PhoneRemote,
        private readonly socket: WebSocket,
    ) {
        this.timeout = setTimeout(() => {
            if (!this.phone) socket.terminate();
        }, GREETING_TIMEOUT_MS);
        socket.on('message', (data, isBinary) => {
            try {
                // What was on its way still arrives after the connection has ended.
                if (socket.readyState !== socket.OPEN) {
                    socket.terminate();
                    return;
                }
                if (!isBinary) throw new Error('Not binary');
                if (++this.messages > MAX_MESSAGES) throw new Error('Too many messages');
                this.receive(toBuffer(data));
            } catch (e) {
                console.error('A phone sent something wrong', e);
                socket.terminate();
            }
        });
        socket.on('pong', () => (this.silences = 0));
        socket.on('close', () => clearTimeout(this.timeout));
        socket.on('error', (e) => console.error('A connection to a phone has a problem', e));
    }

    private receive(data: Buffer) {
        if (!this.channel) {
            const greeting = readGreeting(data);
            if (!greeting) throw new Error('Not a greeting');
            const secret = this.remote.findSecret(greeting.secretName);
            if (!secret) return this.refuse();
            this.secret = secret;
            this.channel = new Channel(secret.bytes, greeting.phoneNonce);
            this.socket.send(this.channel.nonce);
            return;
        }
        const message = JSON.parse(this.channel.open(data)) as PhoneMessage;
        if (message.type === 'hello' && this.device === null) return this.hello(message.device);
        if (message.type === 'stored' && this.device !== null && !this.phone) {
            this.remote.welcome(this, this.secret!, this.device);
            // It was told nothing since the first answer.
            const { getState, getSettings } = this.remote.options;
            this.sendMessage(toMessage('onSettingsUpdate', getSettings()));
            this.sendMessage(toMessage('onTournamentState', getState()));
            return;
        }
        if (message.type === 'request' && this.phone && Number.isSafeInteger(message.id)) return this.answer(message);
        throw new Error('Unexpected message');
    }

    private hello(device: unknown) {
        this.device = typeof device === 'string' && /^[\w ]{1,20}$/.test(device) ? device : 'Phone';
        const offered = this.remote.offerSecret(this.secret!);
        if (offered) this.secret = offered;
        else this.remote.welcome(this, this.secret!, this.device);
        const { getState, getSettings } = this.remote.options;
        this.sendMessage({
            type: 'welcome',
            secret: offered?.bytes.toString('base64url'),
            state: stateForPhones(getState()),
            settings: settingsForPhones(getSettings()),
        });
    }

    private answer({ id, name, args, tournament }: PhoneMessage & { type: 'request' }) {
        try {
            this.remote.options.runRequest(name, args, tournament);
            this.sendMessage({ type: 'answer', id });
        } catch (e) {
            if (!(e instanceof UserError)) console.error('A phone asked for something that failed', e);
            this.sendMessage({ type: 'answer', id, error: e instanceof UserError ? e.message : '' });
        }
    }

    private sendMessage(message: AppMessage) {
        this.sendText(JSON.stringify(message));
    }

    sendText(text: string) {
        if (!this.channel || this.socket.readyState !== this.socket.OPEN) return;
        if (this.socket.bufferedAmount > MAX_WAITING_BYTES) return this.socket.terminate();
        this.socket.send(this.channel.seal(text));
    }

    // A phone that is switched off or out of reach does not say goodbye.
    checkAlive() {
        if (++this.silences > MAX_SILENCES) return this.socket.terminate();
        this.messages = 0;
        this.socket.ping();
        if (this.device !== null) this.sendMessage({ type: 'alive' });
    }

    end() {
        this.socket.terminate();
    }

    // This phone may not control the tournament, or not anymore.
    refuse() {
        this.phone = null;
        this.channel = null;
        this.socket.close(CLOSE_CODES.unknownSecret);
    }
}

const toBuffer = (data: RawData): Buffer =>
    Array.isArray(data) ? Buffer.concat(data) : Buffer.isBuffer(data) ? data : Buffer.from(data);
