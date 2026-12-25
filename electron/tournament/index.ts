import { TournamentManager } from './manager';

export { TournamentManager };
export { shuffle } from './seating';
export { MAX_PLAYERS_PER_TABLE } from './state';

// The app has exactly one.
export const tournamentManager = new TournamentManager();
