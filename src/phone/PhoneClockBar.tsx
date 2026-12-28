import React from 'react';
import type { TournamentState } from '../../shared/types';
import { PlayIcon } from '../components/control/ClockIcons';
import { useClock } from '../components/control/useClock';
import { useSettings } from '../i18n/useSettings';
import Digits from '../ui/Digits';
import ErrorBanner from '../ui/ErrorBanner';
import { clockLabel } from '../utils/clock';
import { formatClock } from '../utils/format';

// The clock while the players are on the screen: just enough to read and to stop it.
const PhoneClockBar: React.FC<{ state: TournamentState }> = ({ state }) => {
    const { t, formatNumber } = useSettings();
    const clock = useClock(state);
    const blinds = clock.main && `${formatNumber(clock.main.smallBlind)} / ${formatNumber(clock.main.bigBlind)}`;
    return (
        <header
            style={clock.style}
            className="flex shrink-0 flex-col px-4 py-2.5 [&_:focus-visible]:outline-[color:var(--clock-text)]"
        >
            <ErrorBanner message={clock.error} onDismiss={clock.clearError} />
            <div className="flex items-center justify-between gap-3">
                <span className="shrink-0 text-[30px] font-semibold leading-none tracking-tight">
                    <Digits>{formatClock(clock.timeLeft)}</Digits>
                </span>
                <span className="mr-auto min-w-0 text-sm leading-5 text-[color:var(--clock-soft)]">
                    <span className="block truncate">{clockLabel(state, t)}</span>
                    {blinds && <span className="block truncate font-semibold">{blinds}</span>}
                </span>
                <button
                    type="button"
                    aria-label={t(clock.isRunning ? 'controlPanel.pause' : 'controlPanel.play')}
                    onClick={clock.toggle}
                    disabled={clock.isPlayDisabled}
                    className={`flex h-12 w-14 shrink-0 items-center justify-center rounded-lg disabled:bg-black/15 disabled:text-[color:var(--clock-soft)] disabled:shadow-well ${
                        clock.phase === 'paused'
                            ? 'bg-ink text-white shadow-raised'
                            : 'bg-surface text-ink shadow-raised'
                    }`}
                >
                    <PlayIcon isRunning={clock.isRunning} className="h-7 w-7" />
                </button>
            </div>
        </header>
    );
};

export default PhoneClockBar;
