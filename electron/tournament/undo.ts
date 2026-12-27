import type { UndoAction } from '../../shared/types';
import { survivors, type Tournament } from './state';

// Enough for a whole night. A copy is about as large as the saved state: a few kilobytes.
const MAX_ENTRIES = 200;

// They change the clock and nothing else, and everything else leaves the clock alone.
const CLOCK_ACTIONS: UndoAction[] = ['nextLevel', 'previousLevel', 'setTime'];
export const isClockAction = (action: UndoAction) => CLOCK_ACTIONS.includes(action);

interface Entry {
    id: number;
    action: UndoAction;
    playerIds: number[]; // whom it was about
    before: Tournament;
}

// What the operator did since the tournament was opened, with a copy of the tournament from
// before each action. Every action that changes something must be in here: undoing an earlier
// one would silently take back a change that is missing.
//
// It lives in memory only. After a restart there is nothing to undo.
export class UndoHistory {
    private entries: Entry[] = [];
    private lastId = 0;

    add(action: UndoAction, playerIds: number[], before: Tournament) {
        this.entries = [...this.entries, { id: ++this.lastId, action, playerIds, before }].slice(-MAX_ENTRIES);
    }

    get last(): Entry | undefined {
        return this.entries.at(-1);
    }

    // Undefined unless it is still the last one: a double click must not undo two actions.
    take(id: number): Entry | undefined {
        return this.last?.id === id ? this.entries.pop() : undefined;
    }

    clear() {
        this.entries = [];
    }

    // A change that is not undone, such as a new name, has to be made in the copies as well.
    get copies(): Tournament[] {
        return this.entries.map((entry) => entry.before);
    }
}

// The copy, but with the time as it is now: the clock did not stop for the mistake.
export const withClockOf = (copy: Tournament, now: Tournament): Tournament => ({
    ...copy,
    currentLevelIndex: now.currentLevelIndex,
    timeLeftInLevel: now.timeLeftInLevel,
    elapsedTime: now.elapsedTime,
});

export const everyone = (t: Tournament) => [...survivors(t), ...t.bustedPlayers];
