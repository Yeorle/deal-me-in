import React, { useState } from 'react';
import type { TournamentState } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import ErrorBanner from '../../ui/ErrorBanner';
import { formatClock, formatDuration } from '../../utils/format';
import { levelNumber } from '../../utils/levels';

const ClockControls: React.FC<{ state: TournamentState }> = ({ state }) => {
    const { t } = useSettings();
    const { error, run, clearError } = useAction();
    // What the slider shows while the operator drags it. It means nothing anymore once the
    // level has changed.
    const [drag, setDrag] = useState<{ level: number; timeLeft: number } | null>(null);

    const isRunning = !state.isPaused;
    const waiting = state.unassignedPlayers.length;
    // Everyone needs a seat before the clock starts, but a running clock can always be paused.
    const isPlayDisabled = waiting > 0 && !isRunning;
    const duration = state.currentLevel?.duration ?? 0;
    const timeLeft = drag?.level === state.currentLevelIndex ? drag.timeLeft : state.timeLeftInLevel;

    // Once on release, not for every step: each change is saved and sent to all windows.
    const commitDrag = () => {
        if (drag?.level === state.currentLevelIndex) void run(() => window.api.setTimeLeft(drag.timeLeft));
        setDrag(null);
    };

    return (
        <>
            <h4 className="mb-4 text-micro font-medium uppercase text-ink-muted">{t('controlPanel.controls')}</h4>
            <ErrorBanner message={error} onDismiss={clearError} />
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
                <div className="flex shrink-0 items-stretch gap-2">
                    <Button
                        onClick={() => run(() => window.api.previousLevel())}
                        title={t('controlPanel.prevLevel')}
                        aria-label={t('controlPanel.prevLevel')}
                    >
                        <SkipIcon className="rotate-180" />
                    </Button>
                    <Button
                        variant={isRunning ? 'secondary' : 'primary'}
                        onClick={() => run(() => (isRunning ? window.api.pauseTimer() : window.api.startTimer()))}
                        disabled={isPlayDisabled}
                        title={isPlayDisabled ? t('controlPanel.assignSeatsFirst') : undefined}
                        className="h-11 w-36"
                    >
                        {t(isRunning ? 'controlPanel.pause' : 'controlPanel.play')}
                    </Button>
                    <Button
                        onClick={() => run(() => window.api.nextLevel())}
                        title={t('controlPanel.nextLevel')}
                        aria-label={t('controlPanel.nextLevel')}
                    >
                        <SkipIcon />
                    </Button>
                </div>

                <input
                    type="range"
                    min={0}
                    max={duration}
                    // To the right is forward in the level, so it leaves less time.
                    value={duration - timeLeft}
                    title={t('controlPanel.adjustTime')}
                    aria-label={t('controlPanel.adjustTime')}
                    aria-valuetext={formatClock(timeLeft)}
                    onChange={(e) =>
                        setDrag({ level: state.currentLevelIndex, timeLeft: duration - Number(e.target.value) })
                    }
                    onPointerUp={commitDrag}
                    onKeyUp={commitDrag}
                    onBlur={commitDrag}
                    className="w-full min-w-0 flex-1 accent-accent"
                />

                <div className="flex shrink-0 gap-8">
                    <Figure label={t('controlPanel.elapsed')} width={6}>
                        {formatDuration(state.elapsedTime)}
                    </Figure>
                    <Figure label={t('controlPanel.level')} width={3}>
                        {state.currentLevel?.isBreak
                            ? t('projector.break')
                            : `#${levelNumber(state.levels, state.currentLevelIndex)}`}
                    </Figure>
                    <Figure label={t('controlPanel.timeLeft')} width={11}>
                        {formatClock(timeLeft)}/{formatClock(duration)}
                    </Figure>
                </div>
            </div>

            {waiting > 0 && (
                <p className="mt-3 text-xs text-danger">
                    {t(waiting === 1 ? 'controlPanel.unassignedPlayer' : 'controlPanel.unassignedPlayers', {
                        n: waiting,
                    })}
                </p>
            )}
        </>
    );
};

// A fixed width (in digits), so the rest does not move every second.
const Figure: React.FC<{ label: string; width: number; children: React.ReactNode }> = ({ label, width, children }) => (
    <div>
        <div className="mb-1 text-micro uppercase text-ink-muted">{label}</div>
        <div className="text-lg font-medium leading-none tabular" style={{ minWidth: `${width}ch` }}>
            {children}
        </div>
    </div>
);

// Drawn here: the characters ⏮ and ⏭ look different on every system, some in orange.
const SkipIcon: React.FC<{ className?: string }> = ({ className = '' }) => (
    <svg aria-hidden viewBox="0 0 16 16" fill="currentColor" className={`h-4 w-4 ${className}`}>
        <path d="M2 3v10l9-5zM12 3h2v10h-2z" />
    </svg>
);

export default ClockControls;
