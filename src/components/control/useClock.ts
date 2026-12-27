import { useState } from 'react';
import type { TournamentState } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { CLOCK_COLORS, type ClockColors, clockPhase } from '../../utils/clock';
import { blindsToShow } from '../../utils/levels';

// While nothing asks for attention: the accent colour.
const CALM: ClockColors = {
    panel: 'var(--accent-panel)',
    text: '#ffffff',
    soft: 'var(--accent-panelSoft)',
    raised: 'var(--accent-panelRaised)',
    track: 'rgb(255 255 255 / 0.25)',
};

// What the clock of the control panel and that of a phone have in common.
export function useClock(state: TournamentState) {
    const { error, run, clearError } = useAction();
    // What the slider shows while the operator drags it. It means nothing anymore once the
    // level has changed.
    const [dragged, setDragged] = useState<{ level: number; timeLeft: number } | null>(null);

    const isRunning = !state.isPaused;
    const waiting = state.unassignedPlayers.length;
    const timeLeft = dragged?.level === state.currentLevelIndex ? dragged.timeLeft : state.timeLeftInLevel;
    const phase = clockPhase(state);
    const colors = CLOCK_COLORS[phase] ?? CALM;

    return {
        error,
        run,
        clearError,
        isRunning,
        waiting,
        // Everyone needs a seat before the clock starts, but a running clock can always be paused.
        isPlayDisabled: waiting > 0 && !isRunning,
        toggle: () => run(() => (isRunning ? window.api.pauseTimer() : window.api.startTimer())),
        duration: state.currentLevel?.duration ?? 0,
        timeLeft,
        // Null without another break, and 0 during one.
        untilBreak: state.timeUntilNextBreak ? state.timeUntilNextBreak + timeLeft - state.timeLeftInLevel : undefined,
        ...blindsToShow(state.levels, state.currentLevelIndex),
        drag: (timeLeft: number) => setDragged({ level: state.currentLevelIndex, timeLeft }),
        // Once on release, not for every step: each change is saved and shown everywhere.
        release: () => {
            if (dragged?.level === state.currentLevelIndex) {
                void run(() => window.api.setTimeLeft(dragged.timeLeft, dragged.level));
            }
            setDragged(null);
        },
        cancelDrag: () => setDragged(null),
        previousLevel: () => run(() => window.api.previousLevel(state.currentLevelIndex, state.timeLeftInLevel)),
        nextLevel: () => run(() => window.api.nextLevel(state.currentLevelIndex)),
        phase,
        style: {
            backgroundColor: colors.panel,
            color: colors.text,
            '--clock-text': colors.text,
            '--clock-soft': colors.soft,
            '--clock-raised': colors.raised,
            '--clock-track': colors.track,
        } as React.CSSProperties,
    };
}
