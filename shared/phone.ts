import type { ApiEvents, ApiRequests } from './ipc';
import type { TournamentState } from './types';

// What a phone and the app say to each other, for controlling the tournament from the phone.
// docs/ARCHITECTURE.md describes the connection.

// The only requests a phone can make. The arguments are checked in electron/phone/requests.ts.
export const PHONE_REQUESTS = {
    startTimer: true,
    pauseTimer: true,
    setTimeLeft: true,
    nextLevel: true,
    previousLevel: true,
    randomizeSeating: true,
    seatPlayer: true,
    bustPlayer: true,
    unbustPlayer: true,
    undo: true,
    buy: true,
    markSeatMovesRead: true,
} satisfies Partial<Record<keyof ApiRequests, true>>;
export type PhoneRequest = keyof typeof PHONE_REQUESTS;

// The only events it is told about.
export const PHONE_EVENTS = {
    onTournamentState: true,
    onSeatMoves: true,
    onSeatMovesRead: true,
    onSettingsUpdate: true,
} satisfies Partial<Record<keyof ApiEvents, true>>;
export type PhoneEvent = keyof typeof PHONE_EVENTS;

export type PhoneMessage =
    // The first one. `device` is what to call the phone, such as "iPhone".
    | { type: 'hello'; device: string }
    // It has kept the secret of its own, so the code it scanned is used up.
    | { type: 'stored' }
    // `tournament` is the one on its screen: the computer may have opened another one.
    | { type: 'request'; id: number; name: PhoneRequest; args: unknown[]; tournament: number | undefined };

export type AppMessage =
    // The answer to hello. After a code was scanned it brings the secret this phone uses from
    // now on, in base64url.
    | { type: 'welcome'; secret?: string; state: TournamentState; settings: Record<string, string> }
    | { [K in PhoneEvent]: { type: 'event'; event: K; payload: ApiEvents[K] } }[PhoneEvent]
    // Without `error` it worked. An empty one means that nobody can explain it.
    | { type: 'answer'; id: number; error?: string }
    // Sent all the time: a phone that hears nothing knows that it has lost the connection.
    | { type: 'alive' };

export const ALIVE_EVERY_MS = 2000;

// ----- Encryption. Both sides start from a secret that only they know: it was in the code on
// the screen, or came over a connection that was encrypted already. Everything is in bytes.
//
//   phone → app   name of the secret, phone nonce        (not encrypted)
//   app → phone   app nonce                              (not encrypted)
//   then only messages, each AES-256-GCM. Each direction has a key of its own, made from the
//   secret and both nonces, and the number of the message as its nonce. So a message that was
//   changed, left out, repeated, or taken from another connection cannot be decrypted.

export const SECRET_LENGTH = 32;
export const SECRET_NAME_LENGTH = 8;
export const NONCE_LENGTH = 16;
export const KEY_LABELS = {
    name: 'deal-me-in secret name',
    toApp: 'deal-me-in phone to app',
    toPhone: 'deal-me-in app to phone',
} as const;

// Why the app closed a connection.
export const CLOSE_CODES = {
    unknownSecret: 4001, // not scanned, disconnected by the operator, or the app was restarted
} as const;
