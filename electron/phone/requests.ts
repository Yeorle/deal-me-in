import { PHONE_REQUESTS, type PhoneRequest } from '../../shared/phone';
import type { Player, TournamentState } from '../../shared/types';
import { tournamentHandlers } from '../ipc/tournaments';
import { UserError } from '../texts';
import { tournamentManager } from '../tournament';

const isId = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0;
// Only passed on to the other screens, which compare them with what they show.
const isList = (value: unknown) => Array.isArray(value);
const isKind = (value: unknown) => value === 'rebuy' || value === 'addOn';

// What each argument has to be. Unlike the app's own pages, what a phone sends came over a
// network.
const ARGUMENTS: Record<PhoneRequest, ((value: unknown) => boolean)[]> = {
    startTimer: [],
    pauseTimer: [],
    setTimeLeft: [isId],
    nextLevel: [isId],
    previousLevel: [isId],
    randomizeSeating: [],
    seatPlayer: [isId, isId, isId],
    bustPlayer: [isId],
    unbustPlayer: [isId],
    undo: [isId],
    buy: [isId, isKind, isId],
    markSeatMovesRead: [isList],
};

const isPhoneRequest = (name: unknown): name is PhoneRequest =>
    typeof name === 'string' && Object.hasOwn(PHONE_REQUESTS, name);

// Does what a phone asks for, in the tournament it had on its screen.
export function runPhoneRequest(name: unknown, args: unknown, tournamentId: unknown): void {
    if (!isPhoneRequest(name)) throw new Error('A phone may not ask for this');
    const checks = ARGUMENTS[name];
    if (!Array.isArray(args) || args.length !== checks.length || !checks.every((isValid, i) => isValid(args[i]))) {
        throw new Error(`Invalid arguments for ${name}`);
    }
    if (tournamentManager.getState().id !== tournamentId) throw new UserError('phone.otherTournament');
    (tournamentHandlers[name] as (...args: unknown[]) => void)(...(args as unknown[]));
}

function withoutPhoto(player: Player): Player {
    const copy = { ...player };
    delete copy.photo_path;
    return copy;
}

// The tournament without the paths of the photos: a phone cannot load them, and they contain the
// name of whoever uses the computer.
export function stateForPhones(state: TournamentState): TournamentState {
    return {
        ...state,
        tables: state.tables.map((table) => ({
            ...table,
            seats: table.seats.map((seat) => ({ ...seat, player: seat.player && withoutPhoto(seat.player) })),
        })),
        unassignedPlayers: state.unassignedPlayers.map(withoutPhoto),
        bustedPlayers: state.bustedPlayers.map(withoutPhoto),
    };
}

// The others are none of its business, and some contain paths as well.
export const settingsForPhones = ({ language, accentColor, currency }: Record<string, string>) =>
    Object.fromEntries(
        Object.entries({ language, accentColor, currency }).filter(([, value]) => value !== undefined),
    ) as Record<string, string>;
