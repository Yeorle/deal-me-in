import React, { useEffect, useId, useRef } from 'react';
import type { TournamentState } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Digits from '../../ui/Digits';
import ErrorBanner from '../../ui/ErrorBanner';
import { clockLabel } from '../../utils/clock';
import { formatClock, formatHMS } from '../../utils/format';
import { PlayIcon, SkipIcon } from './ClockIcons';
import TimeSlider from './TimeSlider';
import { useClock } from './useClock';

const ClockPanel: React.FC<{ state: TournamentState }> = ({ state }) => {
    const { t, tn, formatDuration } = useSettings();
    const clock = useClock(state);
    const { error, run, clearError, isRunning, waiting, phase, duration, timeLeft, main, following, untilBreak } =
        clock;
    const waitingId = useId();

    // Randomize disappears once everyone has a seat. Play comes next.
    const play = useRef<HTMLButtonElement>(null);
    const hadWaiting = useRef(waiting > 0);
    useEffect(() => {
        if (hadWaiting.current && waiting === 0 && document.activeElement === document.body) play.current?.focus();
        hadWaiting.current = waiting > 0;
    }, [waiting]);
    const playLabel = t(isRunning ? 'controlPanel.pause' : 'controlPanel.play');
    const isBreak = !!state.currentLevel?.isBreak;
    const isBreakNext = !isBreak && !!state.nextLevel?.isBreak;

    return (
        <>
            <ErrorBanner message={error} onDismiss={clearError} />
            <section
                // The outline of the focus is the accent colour elsewhere, which vanishes here.
                className="mb-4 rounded-xl px-5 pb-3 pt-3.5 shadow-panel min-[1260px]:px-7 min-[1260px]:pb-4 min-[1260px]:pt-5 [&_:focus-visible]:outline-offset-[3px] [&_:focus-visible]:outline-[color:var(--clock-text)]"
                style={clock.style}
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
                            onClick={clock.toggle}
                            disabled={clock.isPlayDisabled}
                            aria-describedby={waiting > 0 ? waitingId : undefined}
                            className={`flex min-h-12 flex-1 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:bg-black/15 disabled:text-[color:var(--clock-soft)] disabled:shadow-well min-[1260px]:min-h-[60px] ${
                                phase === 'paused'
                                    ? 'bg-ink text-white shadow-raised enabled:hover:bg-ink-soft'
                                    : 'bg-surface text-ink shadow-raised enabled:hover:bg-line-soft'
                            }`}
                        >
                            <PlayIcon isRunning={isRunning} className="h-7 w-7 min-[1260px]:h-8 min-[1260px]:w-8" />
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
                    onChange={clock.drag}
                    onRelease={clock.release}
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
        <SkipIcon className={`h-[18px] w-[18px] ${iconClass}`} />
    </button>
);

export default ClockPanel;
