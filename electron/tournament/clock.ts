import type { SoundCue } from '../../shared/types';
import type { Tournament } from './state';

// The clock ticks four times a second. A silence this long means the computer slept
// without telling us, not that the app was busy.
const SLEEP_GAP_MS = 60_000;

const WARNING_SECONDS = 5;

export interface Tick {
    changed: boolean; // the displayed time is different
    cue?: SoundCue;
}

// Turns real time into the tournament's time. It measures instead of counting ticks, so
// a late tick never loses time.
export class Clock {
    // The current stretch of running time: when it started, and what the tournament's
    // clock showed at that moment. Null while paused.
    private segment: { startMs: number; timeLeft: number; elapsed: number } | null = null;
    private lastTickMs = 0;

    // `now` returns milliseconds that only move forward. Date.now() would not do: when
    // the system clock is corrected, the tournament would jump with it.
    constructor(private readonly now: () => number) {}

    get isRunning(): boolean {
        return this.segment !== null;
    }

    // Returns false when there is no level to run.
    start(t: Tournament): boolean {
        if (!t.levels[t.currentLevelIndex]) return false;
        this.lastTickMs = this.now();
        this.segment = { startMs: this.lastTickMs, timeLeft: t.timeLeftInLevel, elapsed: t.elapsedTime };
        return true;
    }

    stop(t: Tournament, at: number = this.now()) {
        if (!this.segment) return;
        const seconds = Math.floor((at - this.segment.startMs) / 1000);
        t.elapsedTime = this.segment.elapsed + seconds;
        t.timeLeftInLevel = Math.max(0, this.segment.timeLeft - seconds);
        this.segment = null;
    }

    // The computer is going to sleep: nobody is playing. Depending on the system this is
    // only noticed after waking up, so go by when the clock was last seen running.
    stopForSleep(t: Tournament) {
        const now = this.now();
        this.stop(t, now - this.lastTickMs > 2_000 ? this.lastTickMs : now);
    }

    // Brings the elapsed time up to date between ticks, for example to record how long an
    // eliminated player played.
    sync(t: Tournament) {
        if (!this.segment) return;
        t.elapsedTime = this.segment.elapsed + Math.floor((this.now() - this.segment.startMs) / 1000);
    }

    tick(t: Tournament): Tick {
        if (!this.segment) return { changed: false };

        const now = this.now();
        if (now - this.lastTickMs > SLEEP_GAP_MS) {
            this.stopForSleep(t);
            return { changed: true };
        }
        this.lastTickMs = now;

        const seconds = Math.floor((now - this.segment.startMs) / 1000);
        const before = t.timeLeftInLevel;
        const elapsedBefore = t.elapsedTime;
        t.elapsedTime = this.segment.elapsed + seconds;
        let timeLeft = this.segment.timeLeft - seconds;

        // Go through every level that has ended; a late tick can cross several. The next
        // one starts exactly when the previous one ended.
        let level = t.levels[t.currentLevelIndex];
        let hasNewLevel = false;
        while (timeLeft <= 0) {
            const next = t.levels[t.currentLevelIndex + 1];
            if (!next) {
                // Play goes on with the last blinds, and so does the time everyone has played.
                timeLeft = 0;
                break;
            }
            t.currentLevelIndex++;
            level = next;
            hasNewLevel = true;
            this.segment = {
                startMs: this.segment.startMs + this.segment.timeLeft * 1000,
                elapsed: this.segment.elapsed + this.segment.timeLeft,
                timeLeft: next.duration,
            };
            timeLeft += next.duration;
        }
        t.timeLeftInLevel = timeLeft;

        if (hasNewLevel) return { changed: true, cue: level?.isBreak ? 'break-start' : 'level-start' };
        // A late tick can skip the exact second, so check for crossing it.
        const isWarning = before > WARNING_SECONDS && timeLeft <= WARNING_SECONDS;
        return {
            changed: timeLeft !== before || t.elapsedTime !== elapsedBefore,
            cue: isWarning ? 'level-warning' : undefined,
        };
    }

    // The operator moves the time left within the level.
    setTimeLeft(t: Tournament, seconds: number): boolean {
        const level = t.levels[t.currentLevelIndex];
        if (!level || !Number.isFinite(seconds)) return false;
        this.jump(t, t.currentLevelIndex, Math.round(Math.max(0, Math.min(seconds, level.duration))));
        return true;
    }

    nextLevel(t: Tournament): boolean {
        const next = t.levels[t.currentLevelIndex + 1];
        if (!next) return false;
        this.jump(t, t.currentLevelIndex + 1, next.duration);
        return true;
    }

    // Like a media player: more than 10 seconds into a level it starts that level again,
    // otherwise it goes to the previous one.
    previousLevel(t: Tournament): boolean {
        const level = t.levels[t.currentLevelIndex];
        if (!level) return false;
        const previous = t.levels[t.currentLevelIndex - 1];
        if (previous && level.duration - t.timeLeftInLevel <= 10) {
            this.jump(t, t.currentLevelIndex - 1, previous.duration);
        } else {
            this.jump(t, t.currentLevelIndex, level.duration);
        }
        return true;
    }

    // As if the operator had never moved the clock: back to where it was then, and on from
    // there by the time that was played since.
    undoJump(t: Tournament, before: Pick<Tournament, 'currentLevelIndex' | 'timeLeftInLevel' | 'elapsedTime'>) {
        this.sync(t);
        const played = t.elapsedTime - before.elapsedTime;
        let levelIndex = before.currentLevelIndex;
        let timeLeft = before.timeLeftInLevel - played;
        while (played > 0 && timeLeft <= 0) {
            const next = t.levels[levelIndex + 1];
            if (!next) break;
            levelIndex++;
            timeLeft += next.duration;
        }
        this.jump(t, levelIndex, Math.max(0, timeLeft));
    }

    private jump(t: Tournament, levelIndex: number, timeLeft: number) {
        this.sync(t);
        t.currentLevelIndex = levelIndex;
        t.timeLeftInLevel = timeLeft;
        if (this.segment) {
            this.lastTickMs = this.now();
            this.segment = { startMs: this.lastTickMs, timeLeft, elapsed: t.elapsedTime };
        }
    }
}

export function timeUntilNextBreak(t: Tournament): number | null {
    if (t.levels[t.currentLevelIndex]?.isBreak) return 0;
    let total = t.timeLeftInLevel;
    for (const level of t.levels.slice(t.currentLevelIndex + 1)) {
        if (level.isBreak) return total;
        total += level.duration;
    }
    return null;
}
