import React, { useEffect, useId, useRef, useState } from 'react';
import type { TournamentState } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useSettings } from '../../i18n/useSettings';
import Digits from '../../ui/Digits';
import ErrorBanner from '../../ui/ErrorBanner';
import { CLOCK_COLORS, type ClockColors, clockLabel, clockPhase } from '../../utils/clock';
import { formatClock, formatHMS } from '../../utils/format';
import { blindsToShow } from '../../utils/levels';
import TimeSlider from './TimeSlider';

// While nothing asks for attention: the accent colour.
const CALM: ClockColors = {
    panel: 'var(--accent-panel)',
    text: '#ffffff',
    soft: 'var(--accent-panelSoft)',
    raised: 'var(--accent-panelRaised)',
    track: 'rgb(255 255 255 / 0.25)',
};

const ClockPanel: React.FC<{ state: TournamentState }> = ({ state }) => {
    const { t, tn, formatDuration } = useSettings();
    const { error, run, clearError } = useAction();
    const waitingId = useId();
    // What the slider shows while the operator drags it. It means nothing anymore once the
    // level has changed.
    const [drag, setDrag] = useState<{ level: number; timeLeft: number } | null>(null);

    const isRunning = !state.isPaused;
    const waiting = state.unassignedPlayers.length;
    // Randomize disappears once everyone has a seat. Play comes next.
    const play = useRef<HTMLButtonElement>(null);
    const hadWaiting = useRef(waiting > 0);
    useEffect(() => {
        if (hadWaiting.current && waiting === 0 && document.activeElement === document.body) play.current?.focus();
        hadWaiting.current = waiting > 0;
    }, [waiting]);
    // Everyone needs a seat before the clock starts, but a running clock can always be paused.
    const isPlayDisabled = waiting > 0 && !isRunning;
    const playLabel = t(isRunning ? 'controlPanel.pause' : 'controlPanel.play');
    const duration = state.currentLevel?.duration ?? 0;
    const timeLeft = drag?.level === state.currentLevelIndex ? drag.timeLeft : state.timeLeftInLevel;
    const isBreak = !!state.currentLevel?.isBreak;
    const isBreakNext = !isBreak && !!state.nextLevel?.isBreak;
    const { main, following } = blindsToShow(state.levels, state.currentLevelIndex);
    // Null without another break, and 0 during one.
    const untilBreak = state.timeUntilNextBreak
        ? state.timeUntilNextBreak + timeLeft - state.timeLeftInLevel
        : undefined;

    // Once on release, not for every step: each change is saved and sent to all windows.
    const commitDrag = () => {
        if (drag?.level === state.currentLevelIndex) void run(() => window.api.setTimeLeft(drag.timeLeft));
        setDrag(null);
    };

    const phase = clockPhase(state);
    const colors = CLOCK_COLORS[phase] ?? CALM;
    const style = {
        backgroundColor: colors.panel,
        color: colors.text,
        '--clock-text': colors.text,
        '--clock-soft': colors.soft,
        '--clock-raised': colors.raised,
        '--clock-track': colors.track,
    } as React.CSSProperties;

    return (
        <>
            <ErrorBanner message={error} onDismiss={clearError} />
            <section
                // The outline of the focus is the accent colour elsewhere, which vanishes here.
                className="mb-4 rounded-xl px-5 pb-3 pt-3.5 shadow-panel min-[1260px]:px-7 min-[1260px]:pb-4 min-[1260px]:pt-5 [&_:focus-visible]:outline-offset-[3px] [&_:focus-visible]:outline-[color:var(--clock-text)]"
                style={style}
            >
                <div className="flex items-baseline justify-between gap-4 text-[color:var(--clock-soft)]">
                    <h3 className="text-sm font-bold min-[1260px]:text-base">{clockLabel(state, t)}</h3>
                    <div className="flex items-center gap-4 text-xs min-[1260px]:text-sm">
                        <span>{t('controlPanel.elapsed', { time: formatDuration(state.elapsedTime) })}</span>
                        {/* Above the buttons, so that they stay under the mouse when it appears. */}
                        {waiting > 0 && (
                            <span
                                id={waitingId}
                                className="-my-1 w-52 rounded bg-surface py-1 text-center text-xs font-semibold text-danger min-[1260px]:w-[216px]"
                            >
                                {tn(waiting, 'manage.playerNeedsSeat', 'manage.playersNeedSeats')}
                            </span>
                        )}
                    </div>
                </div>

                {/* One row if there is room. Otherwise the blinds go below the time and the buttons.
                    Nothing here may move when the time, the level or the state changes: the
                    operator has the mouse on the button. */}
                <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 min-[1260px]:grid min-[1260px]:min-h-[118px] min-[1260px]:grid-cols-[272px_minmax(0,1.35fr)_minmax(0,1fr)_216px]">
                    <div
                        className="whitespace-nowrap text-[64px] font-semibold leading-none tracking-tight min-[1260px]:text-[length:min(88px,430px/var(--length))]"
                        // The whole level counts, or the size would change when 100:00 becomes 99:59.
                        style={{ '--length': formatClock(duration).length } as React.CSSProperties}
                    >
                        <Digits>{formatClock(timeLeft)}</Digits>
                    </div>

                    <div className="order-last grid min-h-[84px] basis-full grid-cols-[1.35fr_1fr] gap-x-5 min-[1260px]:contents">
                        {main && (
                            <Blinds
                                label={t(isBreak ? 'clock.afterBreak' : 'clock.blinds')}
                                blinds={main}
                                size="text-[length:min(34px,560px/var(--length))] min-[1260px]:text-[length:min(46px,420px/var(--length))]"
                            />
                        )}
                        {main && following && (
                            <Blinds
                                label={t(isBreak ? 'clock.then' : isBreakNext ? 'clock.afterBreak' : 'clock.next')}
                                blinds={following}
                                size="text-[length:min(22px,380px/var(--length))] min-[1260px]:text-[length:min(26px,312px/var(--length))]"
                                untilBreak={untilBreak}
                            />
                        )}
                        {main && !following && (
                            <div className="self-center">
                                <p className="text-lg font-semibold">{t('clock.lastLevel')}</p>
                                <UntilBreak seconds={untilBreak} />
                            </div>
                        )}
                    </div>

                    <div className="flex w-52 shrink-0 gap-2 min-[1260px]:w-[216px]">
                        <SkipButton
                            label={t('controlPanel.prevLevel')}
                            onClick={() => run(() => window.api.previousLevel(state.currentLevelIndex))}
                            iconClass="rotate-180"
                        />
                        <button
                            ref={play}
                            type="button"
                            title={playLabel}
                            aria-label={playLabel}
                            onClick={() => run(() => (isRunning ? window.api.pauseTimer() : window.api.startTimer()))}
                            disabled={isPlayDisabled}
                            aria-describedby={waiting > 0 ? waitingId : undefined}
                            className={`flex min-h-12 flex-1 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:bg-black/15 disabled:text-[color:var(--clock-soft)] disabled:shadow-well min-[1260px]:min-h-[60px] ${
                                phase === 'paused'
                                    ? 'bg-ink text-white shadow-raised enabled:hover:bg-ink-soft'
                                    : 'bg-surface text-ink shadow-raised enabled:hover:bg-line-soft'
                            }`}
                        >
                            <PlayIcon isRunning={isRunning} />
                        </button>
                        <SkipButton
                            label={t('controlPanel.nextLevel')}
                            onClick={() => run(() => window.api.nextLevel(state.currentLevelIndex))}
                        />
                    </div>
                </div>

                <TimeSlider
                    label={t('controlPanel.adjustTime')}
                    duration={duration}
                    timeLeft={timeLeft}
                    onChange={(timeLeft) => setDrag({ level: state.currentLevelIndex, timeLeft })}
                    onRelease={commitDrag}
                />
            </section>
        </>
    );
};

interface BlindsProps {
    label: string;
    blinds: { smallBlind: number; bigBlind: number; ante?: number };
    size: string; // can depend on --length, the number of characters
    untilBreak?: number;
}

const Blinds: React.FC<BlindsProps> = ({ label, blinds, size, untilBreak }) => {
    const { t, formatNumber } = useSettings();
    const text = `${formatNumber(blinds.smallBlind)} / ${formatNumber(blinds.bigBlind)}`;
    return (
        <div className="whitespace-nowrap text-xs text-[color:var(--clock-soft)] min-[1260px]:text-sm">
            <p className="font-semibold">{label}</p>
            <p
                className={`font-semibold leading-tight tracking-tight text-[color:var(--clock-text)] ${size}`}
                style={{ '--length': text.length } as React.CSSProperties}
            >
                {text}
            </p>
            {!!blinds.ante && <p>{t('controlPanel.ante', { amount: formatNumber(blinds.ante) })}</p>}
            <UntilBreak seconds={untilBreak} />
        </div>
    );
};

const UntilBreak: React.FC<{ seconds?: number }> = ({ seconds }) => {
    const { t } = useSettings();
    if (seconds === undefined) return null;
    return (
        <p>
            <Digits>{t('controlPanel.breakIn', { time: formatHMS(seconds) })}</Digits>
        </p>
    );
};

// What the button does next, as on every player.
const PlayIcon: React.FC<{ isRunning: boolean }> = ({ isRunning }) => (
    <svg aria-hidden viewBox="0 0 16 16" fill="currentColor" className="h-7 w-7 min-[1260px]:h-8 min-[1260px]:w-8">
        <path d={isRunning ? 'M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z' : 'M4.5 2v12l9.5-6z'} />
    </svg>
);

// The icon is drawn here: the characters ⏮ and ⏭ look different on every system, some in orange.
const SkipButton: React.FC<{ label: string; onClick: () => void; iconClass?: string }> = ({
    label,
    onClick,
    iconClass = '',
}) => (
    <button
        type="button"
        title={label}
        aria-label={label}
        onClick={onClick}
        className="flex w-12 shrink-0 items-center justify-center rounded-lg bg-[color:var(--clock-raised)] shadow-raised hover:brightness-110"
    >
        <svg aria-hidden viewBox="0 0 16 16" fill="currentColor" className={`h-[18px] w-[18px] ${iconClass}`}>
            <path d="M2 3v10l9-5zM12 3h2v10h-2z" />
        </svg>
    </button>
);

export default ClockPanel;
