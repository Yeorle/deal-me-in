import React, { useId } from 'react';
import type { TournamentState } from '../../shared/types';
import { PlayIcon, SkipIcon } from '../components/control/ClockIcons';
import TimeSlider from '../components/control/TimeSlider';
import UndoButton from '../components/control/UndoButton';
import { useClock } from '../components/control/useClock';
import { useSettings } from '../i18n/useSettings';
import Digits from '../ui/Digits';
import ErrorBanner from '../ui/ErrorBanner';
import { clockLabel } from '../utils/clock';
import { formatClock, formatHMS } from '../utils/format';

interface PhoneClockProps {
    state: TournamentState;
    children: React.ReactNode; // messages, above the clock
}

// The whole page has the colour of the clock, to be seen from the corner of an eye.
const PhoneClock: React.FC<PhoneClockProps> = ({ state, children }) => {
    const { t, tn } = useSettings();
    const clock = useClock(state);
    const { main, following, untilBreak, waiting, isRunning, isPlayDisabled, run } = clock;
    const waitingId = useId();
    const isBreak = !!state.currentLevel?.isBreak;
    const isBreakNext = !isBreak && !!state.nextLevel?.isBreak;
    const playLabel = t(isRunning ? 'controlPanel.pause' : 'controlPanel.play');
    const skipClass =
        'flex items-center justify-center rounded-[18px] bg-[color:var(--clock-raised)] shadow-raised active:brightness-110';

    return (
        <main
            style={clock.style}
            className="flex min-h-0 flex-1 flex-col [&_:focus-visible]:outline-offset-[3px] [&_:focus-visible]:outline-[color:var(--clock-text)]"
        >
            {/* On a small phone this scrolls, but never the buttons. */}
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pt-5">
                {children}
                <ErrorBanner message={clock.error} onDismiss={clock.clearError} />
                <div className="flex items-baseline justify-between gap-3 text-sm text-[color:var(--clock-soft)]">
                    <h1 className="text-base font-bold">{clockLabel(state, t)}</h1>
                    <p>{t('manage.playersLeft', { n: state.playersRemaining, total: state.totalEntries })}</p>
                </div>

                <div
                    className="my-4 whitespace-nowrap text-center text-[length:min(8rem,22vh,calc((100vw-3rem)/(0.56*var(--length))))] font-semibold leading-none tracking-tight"
                    // The whole level counts, or the size would change when 100:00 becomes 99:59.
                    style={{ '--length': formatClock(clock.duration).length } as React.CSSProperties}
                >
                    <Digits>{formatClock(clock.timeLeft)}</Digits>
                </div>
                <TimeSlider
                    label={t('controlPanel.adjustTime')}
                    duration={clock.duration}
                    timeLeft={clock.timeLeft}
                    onChange={clock.drag}
                    onRelease={clock.release}
                />

                <div className="mt-5 grid grid-cols-[1.25fr_1fr] gap-4 text-sm text-[color:var(--clock-soft)]">
                    {main && (
                        <Blinds
                            label={t(isBreak ? 'clock.afterBreak' : 'clock.blinds')}
                            blinds={main}
                            size="text-[length:min(2.25rem,calc(50vw/(0.55*var(--length))))]"
                        />
                    )}
                    {main && (
                        <div>
                            {following ? (
                                <Blinds
                                    label={t(isBreak ? 'clock.then' : isBreakNext ? 'clock.afterBreak' : 'clock.next')}
                                    blinds={following}
                                    size="text-[length:min(1.5rem,calc(38vw/(0.55*var(--length))))]"
                                />
                            ) : (
                                <p className="font-semibold">{t('clock.lastLevel')}</p>
                            )}
                            {untilBreak !== undefined && (
                                <p className="text-balance">
                                    <Digits>{t('controlPanel.breakIn', { time: formatHMS(untilBreak) })}</Digits>
                                </p>
                            )}
                        </div>
                    )}
                </div>

                <div className="mt-auto pt-3">
                    {/* Its texts are for a light page elsewhere. */}
                    <div className="pb-2 [&>div>button]:text-[color:var(--clock-soft)]">
                        <UndoButton lastAction={state.undo} isWide />
                    </div>
                </div>
            </div>

            <div className="shrink-0 px-6 pb-5">
                {waiting > 0 && (
                    <p
                        id={waitingId}
                        className="mb-3 rounded-lg bg-surface py-2.5 text-center text-sm font-semibold text-danger"
                    >
                        {tn(waiting, 'manage.playerNeedsSeat', 'manage.playersNeedSeats')}
                    </p>
                )}
                <div className="grid h-28 grid-cols-[4.5rem_1fr_4.5rem] gap-3 [@media(max-height:560px)]:h-16">
                    <button
                        type="button"
                        aria-label={t('controlPanel.prevLevel')}
                        className={skipClass}
                        onClick={() => run(() => window.api.previousLevel(state.currentLevelIndex))}
                    >
                        <SkipIcon className="h-6 w-6 rotate-180" />
                    </button>
                    <button
                        type="button"
                        aria-label={playLabel}
                        onClick={clock.toggle}
                        disabled={isPlayDisabled}
                        aria-describedby={waiting > 0 ? waitingId : undefined}
                        className={`flex items-center justify-center rounded-[22px] disabled:bg-black/15 disabled:text-[color:var(--clock-soft)] disabled:shadow-well ${
                            clock.phase === 'paused'
                                ? 'bg-ink text-white shadow-raised active:bg-ink-soft'
                                : 'bg-surface text-ink shadow-raised active:bg-line-soft'
                        }`}
                    >
                        <PlayIcon isRunning={isRunning} className="h-14 w-14" />
                    </button>
                    <button
                        type="button"
                        aria-label={t('controlPanel.nextLevel')}
                        className={skipClass}
                        onClick={() => run(() => window.api.nextLevel(state.currentLevelIndex))}
                    >
                        <SkipIcon className="h-6 w-6" />
                    </button>
                </div>
            </div>
        </main>
    );
};

interface BlindsProps {
    label: string;
    blinds: { smallBlind: number; bigBlind: number; ante?: number };
    size: string; // can depend on --length, the number of characters
}

const Blinds: React.FC<BlindsProps> = ({ label, blinds, size }) => {
    const { t, formatNumber } = useSettings();
    const text = `${formatNumber(blinds.smallBlind)} / ${formatNumber(blinds.bigBlind)}`;
    return (
        <div className="whitespace-nowrap">
            <p className="font-semibold">{label}</p>
            <p
                className={`font-semibold leading-tight tracking-tight text-[color:var(--clock-text)] ${size}`}
                style={{ '--length': text.length } as React.CSSProperties}
            >
                {text}
            </p>
            {!!blinds.ante && <p>{t('controlPanel.ante', { amount: formatNumber(blinds.ante) })}</p>}
        </div>
    );
};

export default PhoneClock;
