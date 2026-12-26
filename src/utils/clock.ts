import type { TournamentState } from '../../shared/types';
import type { TranslationKey } from '../i18n/translations';
import { levelNumber } from './levels';

// What the clock is doing, as the control panel and the projector show it.
export type ClockPhase = 'ready' | 'running' | 'lastMinute' | 'paused' | 'break';

type ClockState = Pick<
    TournamentState,
    'isPaused' | 'elapsedTime' | 'timeLeftInLevel' | 'currentLevel' | 'levels' | 'currentLevelIndex'
>;

export function clockPhase({ isPaused, elapsedTime, timeLeftInLevel, currentLevel }: ClockState): ClockPhase {
    // A new tournament is paused as well, but nobody has to be reminded of that.
    if (isPaused) return elapsedTime === 0 ? 'ready' : 'paused';
    // After the last level the time left stays at 0 and the tournament goes on.
    if (timeLeftInLevel > 0 && timeLeftInLevel < 60) return 'lastMinute';
    return currentLevel?.isBreak ? 'break' : 'running';
}

export interface ClockColors {
    panel: string;
    text: string;
    soft: string; // the less important texts
    raised: string; // a button on the panel
    track: string; // behind the progress bar
}

// The phases that ask for attention. The others stay calm: the accent colour on the control
// panel, the operator's own design on the projector.
export const CLOCK_COLORS: Partial<Record<ClockPhase, ClockColors>> = {
    lastMinute: { panel: '#f08238', text: '#1a1d22', soft: '#2b1a0c', raised: '#f6ae80', track: '#b4561a' },
    paused: { panel: '#f3c24c', text: '#1a1d22', soft: '#332608', raised: '#f8dc97', track: '#b98a17' },
    break: { panel: '#2c68ae', text: '#ffffff', soft: '#e0ecfa', raised: '#4a7dba', track: '#1c4678' },
};

const PHASE_KEY: Record<ClockPhase, TranslationKey | null> = {
    ready: 'clock.ready',
    running: 'clock.running',
    lastMinute: 'clock.lastMinute',
    paused: 'clock.paused',
    break: null, // "Break" says it all
};

// Such as "Level 6, paused": the colours must never be the only sign.
export function clockLabel(state: ClockState, t: (key: TranslationKey, vars?: { level: string }) => string): string {
    const level = state.currentLevel?.isBreak
        ? t('projector.break')
        : `${t('projector.level')} ${levelNumber(state.levels, state.currentLevelIndex)}`;
    const key = PHASE_KEY[clockPhase(state)];
    return key ? t(key, { level }) : level;
}
