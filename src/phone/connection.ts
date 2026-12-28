import type { Api, ApiEvents } from '../../shared/ipc';
import {
    ALIVE_EVERY_MS,
    CLOSE_CODES,
    PHONE_REQUESTS,
    type AppMessage,
    type PhoneEvent,
    type PhoneMessage,
    type PhoneRequest,
} from '../../shared/phone';
import type { TournamentState } from '../../shared/types';
import { Channel, readSecret } from './channel';

// Keeps the phone connected to the app, and offers what the app's own pages have in
// `window.api`, as far as a phone may use it. So their components work here as well.

// 'refused': the app does not know this phone, which has to scan the code.
export type ConnectionStatus = 'connecting' | 'connected' | 'refused';

const STORAGE_KEY = 'deal-me-in-secret';
const RETRY_MS = 1000;
const CONNECT_TIMEOUT_MS = 5000;
const MAX_SILENCE_MS = 3 * ALIVE_EVERY_MS;

interface PendingRequest {
    resolve: () => void;
    reject: (reason: Error) => void;
}

// What a phone has of `window.api`.
export type PhoneApi = Pick<Api, PhoneRequest | PhoneEvent | 'getTournamentState' | 'getSettings'>;

export class Connection {
    status: ConnectionStatus = 'connecting';
    // A request was on its way when the connection was lost: nobody knows whether it was done.
    isUnsure = false;

    private secrets: string[]; // the ones to try, best first
    private socket: WebSocket | null = null;
    private lastHeard = 0;
    private retry: ReturnType<typeof setTimeout> | undefined;

    private state: TournamentState | null = null;
    private settings: Record<string, string>;
    private readonly pending = new Map<number, PendingRequest>();
    private lastId = 0;
    private readonly listeners = new Set<() => void>();
    private readonly subscribers: { [K in PhoneEvent]: Set<(payload: ApiEvents[K]) => void> } = {
        onTournamentState: new Set(),
        onSeatMoves: new Set(),
        onSeatMovesRead: new Set(),
        onSettingsUpdate: new Set(),
    };

    constructor() {
        // The app says later which language it uses.
        this.settings = { language: navigator.language.startsWith('fr') ? 'fr' : 'en' };
        this.secrets = this.findSecrets();
    }

    start() {
        this.connect();
        setInterval(() => this.checkSilence(MAX_SILENCE_MS), 1000);
        // While the phone is locked nothing runs here, and the connection often dies in silence.
        const wakeUp = () => {
            if (document.visibilityState === 'hidden') return;
            if (this.socket) this.checkSilence(1.5 * ALIVE_EVERY_MS);
            else this.connect();
        };
        document.addEventListener('visibilitychange', wakeUp);
        window.addEventListener('pageshow', wakeUp);
        window.addEventListener('online', wakeUp);
        // The same page was opened with a new code.
        window.addEventListener('hashchange', () => {
            if (this.status === 'connected') return this.clearAddress();
            this.secrets = this.findSecrets();
            this.drop();
            this.connect();
        });
    }

    // For useSyncExternalStore.
    readonly subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    };

    // The one this phone has already comes first: with a new code it would be in the list twice.
    // If the app does not know it anymore, the code is next.
    private findSecrets(): string[] {
        return [readStorage() ?? '', location.hash.slice(1)].filter((secret) => readSecret(secret));
    }

    get canRetry() {
        return this.findSecrets().length > 0;
    }

    retryNow() {
        this.secrets = this.findSecrets();
        this.connect();
    }

    forgetUnsure() {
        this.isUnsure = false;
        this.tellListeners();
    }

    private setStatus(status: ConnectionStatus) {
        if (status === this.status) return;
        this.status = status;
        this.tellListeners();
    }

    private tellListeners() {
        for (const listener of this.listeners) listener();
    }

    // ----- Connecting

    private connect() {
        clearTimeout(this.retry);
        if (this.socket) return;
        const [text] = this.secrets;
        const secret = text === undefined ? null : readSecret(text);
        if (!secret) return this.setStatus('refused');
        this.setStatus('connecting');

        const channel = new Channel(secret);
        const socket = new WebSocket(`ws://${location.host}/connection`);
        socket.binaryType = 'arraybuffer';
        this.socket = socket;
        this.lastHeard = Date.now();
        const send = (message: PhoneMessage) => socket.send(channel.seal(JSON.stringify(message)));

        socket.onopen = () => socket.send(channel.greeting());
        socket.onmessage = ({ data }) => {
            if (this.socket !== socket) return;
            try {
                const bytes = new Uint8Array(data as ArrayBuffer);
                if (channel.isReady) {
                    this.receive(JSON.parse(channel.open(bytes)) as AppMessage, send);
                } else {
                    channel.start(bytes);
                    send({ type: 'hello', device: deviceName() });
                }
                this.lastHeard = Date.now();
            } catch (e) {
                console.error('The computer sent something wrong', e);
                this.lose();
            }
        };
        socket.onclose = ({ code }) => {
            if (this.socket !== socket) return;
            this.drop();
            if (code !== CLOSE_CODES.unknownSecret) return this.lose();
            // An old link still works on a phone that was let in before.
            this.secrets.shift();
            this.connect();
        };
        this.send = send;
    }

    private send: (message: PhoneMessage) => void = () => {};

    // Ends the connection without waiting for the other side, which may be gone.
    private drop() {
        const { socket } = this;
        this.socket = null;
        socket?.close();
        for (const { reject } of this.pending.values()) reject(new Error('The connection was lost'));
        if (this.pending.size > 0) this.isUnsure = true;
        this.pending.clear();
    }

    private lose() {
        this.drop();
        this.setStatus('connecting');
        clearTimeout(this.retry);
        this.retry = setTimeout(() => this.connect(), RETRY_MS);
    }

    private checkSilence(limit: number) {
        if (!this.socket) return;
        const silence = Date.now() - this.lastHeard;
        if (silence <= (this.status === 'connected' ? limit : CONNECT_TIMEOUT_MS)) return;
        this.drop();
        this.connect(); // which says that the connection is gone
    }

    // ----- Messages

    private receive(message: AppMessage, send: (message: PhoneMessage) => void) {
        if (message.type === 'welcome') {
            if (message.secret) {
                this.secrets = [message.secret];
                writeStorage(message.secret);
                send({ type: 'stored' });
            }
            // The code is used up, and must not stay in the address or the history.
            this.clearAddress();
            this.publish('onSettingsUpdate', (this.settings = message.settings));
            this.publish('onTournamentState', (this.state = message.state));
            return this.setStatus('connected');
        }
        if (message.type === 'event') {
            if (message.event === 'onTournamentState') this.state = message.payload;
            if (message.event === 'onSettingsUpdate') this.settings = message.payload;
            return this.publish(message.event, message.payload);
        }
        if (message.type === 'answer') {
            const request = this.pending.get(message.id);
            this.pending.delete(message.id);
            if (message.error === undefined) request?.resolve();
            // As Electron passes on an error, see src/hooks/useAction.ts.
            else request?.reject(new Error(message.error ? `UserError: ${message.error}` : 'The app failed'));
        }
    }

    private clearAddress() {
        if (location.hash) history.replaceState(null, '', location.pathname);
    }

    private publish<K extends PhoneEvent>(event: K, payload: ApiEvents[K]) {
        for (const subscriber of this.subscribers[event]) subscriber(payload);
    }

    // ----- For the pages

    get api(): PhoneApi {
        const subscribeTo =
            <K extends PhoneEvent>(event: K) =>
            (callback: (payload: ApiEvents[K]) => void) => {
                this.subscribers[event].add(callback);
                return () => {
                    this.subscribers[event].delete(callback);
                };
            };
        const request =
            (name: PhoneRequest) =>
            (...args: unknown[]) =>
                new Promise<void>((resolve, reject) => {
                    if (this.status !== 'connected') throw new Error('Not connected');
                    const id = ++this.lastId;
                    this.pending.set(id, { resolve, reject });
                    this.send({ type: 'request', id, name, args, tournament: this.state?.id });
                });
        const requests = Object.fromEntries(
            Object.keys(PHONE_REQUESTS).map((name) => [name, request(name as PhoneRequest)]),
        ) as Pick<Api, PhoneRequest>;
        return {
            ...requests,
            getTournamentState: () =>
                this.state ? Promise.resolve(this.state) : Promise.reject(new Error('Not connected')),
            getSettings: () => Promise.resolve(this.settings),
            onTournamentState: subscribeTo('onTournamentState'),
            onSeatMoves: subscribeTo('onSeatMoves'),
            onSeatMovesRead: subscribeTo('onSeatMovesRead'),
            onSettingsUpdate: subscribeTo('onSettingsUpdate'),
        };
    }
}

// What the operator sees in the list of phones.
function deviceName(): string {
    const [name] = /iPhone|iPad|Android/.exec(navigator.userAgent) ?? ['Phone'];
    return name;
}

// A browser can refuse to store anything. Then the phone stays connected until the page reloads.
function readStorage(): string | null {
    try {
        return localStorage.getItem(STORAGE_KEY);
    } catch {
        return null;
    }
}

function writeStorage(secret: string) {
    try {
        localStorage.setItem(STORAGE_KEY, secret);
    } catch (e) {
        console.error('The connection cannot be remembered', e);
    }
}
