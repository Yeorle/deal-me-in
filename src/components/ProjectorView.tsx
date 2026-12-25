import React, { useEffect, useState } from 'react';
import { TournamentState, Level, Prize } from '../../shared/types';
import { formatEuropeanTime, formatHMS, formatCurrencyWith } from '../utils/format';
import { placeLabel } from '../utils/place';
import { mediaUrl } from '../utils/media';
import { levelNumber, nextBlinds } from '../utils/levels';
import { contrastRatio } from '../utils/contrast';
import { accentPalettes } from '../i18n/accents';
import logo from '../assets/logo.png';
import { useSettings } from '../i18n/useSettings';

interface TimerState {
    remainingTime: number;
    level: number;
    smallBlind: number;
    bigBlind: number;
    ante: number;
    isBreak: boolean;
    isRunning: boolean;
    isActive?: boolean;
    name?: string;
    nextLevel?: Level;
    nextBlinds?: Level;
    playersRemaining: number;
    totalEntries: number;
    startingChips: number;
    timeUntilNextBreak: number | null;
    elapsedTime: number;
    prizes: Prize[];
    currency?: string;
}

// Sizes follow the window: `u` is 1% of its width, or less on a very wide screen
// where the height is the limit.
const u = (n: number) => ({ fontSize: `calc(var(--u) * ${n})` });

// More rows than this would be too small to read across a room.
const MAX_PRIZE_ROWS = 10;

const ProjectorView: React.FC = () => {
    const { t, language, currency: settingsCurrency, projector, accentColor } = useSettings();
    const showKeys = useRecentMouseMove();
    const [timerState, setTimerState] = useState<TimerState>({
        remainingTime: 0,
        level: 1,
        smallBlind: 0,
        bigBlind: 0,
        ante: 0,
        isBreak: false,
        isRunning: false,
        name: '',
        playersRemaining: 0,
        totalEntries: 0,
        startingChips: 0,
        timeUntilNextBreak: null,
        elapsedTime: 0,
        prizes: [],
    });
    const [currentTime, setCurrentTime] = useState<string>(formatEuropeanTime(new Date()));

    useEffect(() => {
        // The initial fetch can resolve after a newer broadcast — ignore it then.
        let receivedBroadcast = false;
        const handleStateUpdate = (state: TournamentState) => {
            receivedBroadcast = true;
            setTimerState({
                remainingTime: state.timeLeftInLevel || 0,
                level: levelNumber(state.levels ?? [], state.currentLevelIndex || 0),
                smallBlind: state.currentLevel?.smallBlind || 0,
                bigBlind: state.currentLevel?.bigBlind || 0,
                ante: state.currentLevel?.ante || 0,
                isBreak: !!state.currentLevel?.isBreak,
                isRunning: !state.isPaused,
                isActive: state.isActive,
                name: state.name || '',
                nextLevel: state.nextLevel,
                nextBlinds: nextBlinds(state.levels ?? [], state.currentLevelIndex || 0),
                playersRemaining: state.playersRemaining || 0,
                totalEntries: state.totalEntries || 0,
                startingChips: state.startingChips || 0,
                timeUntilNextBreak: state.timeUntilNextBreak ?? null,
                elapsedTime: state.elapsedTime ?? 0,
                prizes: state.prizes ?? [],
                currency: state.currency,
            });
        };

        window.api
            .getTournamentState()
            .then((s) => {
                if (!receivedBroadcast) handleStateUpdate(s);
            })
            .catch((e) => {
                // A failed initial fetch must not leave an unhandled rejection (and
                // the projector permanently blank) — same treatment as ControlPanel.
                console.error('Failed to load tournament state', e);
            });

        const removeListener = window.ipcRenderer.on('timer-update', handleStateUpdate);

        const clockInterval = setInterval(() => {
            setCurrentTime(formatEuropeanTime(new Date()));
        }, 1000);

        return () => {
            removeListener();
            clearInterval(clockInterval);
        };
    }, []);

    // Clamp: the engine never sends negatives, but a bad future value must not
    // render as "-1:45" (negative % 60 keeps the sign).
    const total = Math.max(0, Math.floor(timerState.remainingTime || 0));
    const mins = Math.floor(total / 60)
        .toString()
        .padStart(2, '0');
    const secs = (total % 60).toString().padStart(2, '0');

    const isCountdown = timerState.remainingTime < 60 && timerState.isRunning;
    // The accent colour draws attention to the last minute, but only where it can be
    // read. Over an image that is unknown, so keep the text colour the operator chose.
    const accent = accentPalettes[accentColor][500];
    const isAccentReadable =
        projector.backgroundType === 'color' && contrastRatio(accent, projector.backgroundColor) >= 3;
    const timerColor = isCountdown && isAccentReadable ? 'text-accent' : 'text-[color:var(--proj-ink)]';

    const averageStack =
        timerState.playersRemaining > 0 && timerState.startingChips > 0
            ? Math.round((timerState.totalEntries * timerState.startingChips) / timerState.playersRemaining)
            : 0;

    const next = timerState.nextBlinds;
    const isBreakNext = !!timerState.nextLevel?.isBreak;

    const breakLabel = (() => {
        const remaining = timerState.timeUntilNextBreak;
        if (remaining === null) return '—';
        if (remaining === 0) return t('projector.onBreak');
        return formatHMS(remaining);
    })();

    // Match the control panel: a sparse/restored prize snapshot with a 0
    // amount must not render "3rd: €0" on the projector.
    const sortedPrizes = [...timerState.prizes].filter((p) => p.amount > 0).sort((a, b) => a.place - b.place);

    const hiddenPrizes = Math.max(0, sortedPrizes.length - MAX_PRIZE_ROWS);
    const prizeRows = Math.min(sortedPrizes.length, MAX_PRIZE_ROWS) + (hiddenPrizes > 0 ? 1 : 0);

    const background =
        projector.backgroundType === 'image' && projector.backgroundImage
            ? `center / cover no-repeat url("${mediaUrl(projector.backgroundImage)}")`
            : projector.backgroundColor;

    // Shadow inherits, but -webkit-text-stroke width does not, so apply both to
    // every text node under the root via a scoped style block.
    const textEffects: string[] = [];
    if (projector.textShadow) {
        textEffects.push(`text-shadow: 0 0 ${projector.textShadowBlur}px ${projector.textShadowColor};`);
    }
    if (projector.textOutline) {
        textEffects.push(`-webkit-text-stroke: ${projector.textOutlineWidth}px ${projector.textOutlineColor};`);
        textEffects.push('paint-order: stroke fill;');
    }
    const textEffectCss = textEffects.join(' ');

    return (
        <>
            {textEffectCss && <style>{`.projector-root, .projector-root * { ${textEffectCss} }`}</style>}
            <div
                className="projector-root h-screen w-screen grid overflow-hidden"
                style={{
                    gridTemplateColumns: '20% 60% 20%',
                    // Without this the row grows with the prize list and pushes the rest off-screen.
                    gridTemplateRows: 'minmax(0, 1fr)',
                    cursor: showKeys ? 'default' : 'none',
                    ['--u' as string]: 'min(1vw, 1.78vh)',
                    background,
                    color: projector.textColor,
                    // muted/faint variants via color-mix so the existing visual hierarchy is preserved
                    ['--proj-ink' as string]: projector.textColor,
                    ['--proj-ink-muted' as string]: `color-mix(in srgb, ${projector.textColor} 60%, transparent)`,
                    ['--proj-ink-faint' as string]: `color-mix(in srgb, ${projector.textColor} 38%, transparent)`,
                }}
            >
                {/* Left column */}
                <aside className="min-h-0 flex flex-col items-center justify-around py-[calc(var(--u)*1.5)] px-[calc(var(--u)*1.2)] text-center">
                    {/* Logo */}
                    <div
                        className="aspect-square min-h-0 flex items-center justify-center"
                        style={{ width: 'calc(var(--u) * 16)' }}
                    >
                        <img
                            src={projector.logoPath ? mediaUrl(projector.logoPath) : logo}
                            alt="Logo"
                            className="w-full h-full object-contain"
                        />
                    </div>

                    {/* Wall clock */}
                    <div className="flex flex-col items-center">
                        <div
                            className="text-[color:var(--proj-ink-muted)] uppercase tracking-[0.25em] mb-[calc(var(--u)*0.4)]"
                            style={u(1.5)}
                        >
                            {t('projector.time')}
                        </div>
                        <div className="tabular text-[color:var(--proj-ink)] leading-none" style={u(4)}>
                            {currentTime}
                        </div>
                    </div>

                    {/* Total elapsed time */}
                    <div className="flex flex-col items-center">
                        <div
                            className="text-[color:var(--proj-ink-muted)] uppercase tracking-[0.25em] mb-[calc(var(--u)*0.4)]"
                            style={u(1.5)}
                        >
                            {t('projector.totalTime')}
                        </div>
                        <div className="tabular text-[color:var(--proj-ink)] leading-none" style={u(4)}>
                            {formatHMS(timerState.elapsedTime)}
                        </div>
                    </div>

                    {/* Time until break */}
                    <div className="flex flex-col items-center">
                        <div
                            className="text-[color:var(--proj-ink-muted)] uppercase tracking-[0.25em] mb-[calc(var(--u)*0.4)]"
                            style={u(1.5)}
                        >
                            {t('projector.nextBreak')}
                        </div>
                        <div className="tabular text-[color:var(--proj-ink)] leading-none" style={u(4)}>
                            {breakLabel}
                        </div>
                    </div>
                </aside>

                {/* Center column */}
                <main
                    className="min-h-0 flex flex-col items-center py-[calc(var(--u)*1.5)] px-[calc(var(--u)*1.2)] border-x"
                    // Themed faint ink — the fixed palette `border-ink-faint` would
                    // clash with a custom dark projector theme.
                    style={{ borderColor: 'var(--proj-ink-faint)' }}
                >
                    {/* Tournament name */}
                    {timerState.name && (
                        <div
                            className="shrink-0 w-full text-center text-[color:var(--proj-ink)] leading-tight tracking-tight font-medium line-clamp-2 break-words"
                            style={u(timerState.name.length > 30 ? 2.2 : 3.5)}
                        >
                            {timerState.name}
                        </div>
                    )}

                    <div className="flex-1 min-h-0 flex flex-col items-center justify-center">
                        {/* Current level label (or break banner) */}
                        <div
                            className="text-[color:var(--proj-ink-muted)] uppercase tracking-[0.25em] mb-[calc(var(--u)*0.6)]"
                            style={u(3)}
                        >
                            {timerState.isBreak ? t('projector.break') : `${t('projector.level')} ${timerState.level}`}
                        </div>

                        {/* Countdown timer */}
                        <div
                            className={`grid items-baseline leading-none mb-[calc(var(--u)*1.2)] tracking-tight font-medium tabular ${timerColor} ${isCountdown ? 'countdown-pulse' : ''}`}
                            style={{ ...u(14), gridTemplateColumns: '1fr auto 1fr' }}
                        >
                            <span className="text-right">{mins}</span>
                            <span className="px-[0.05em]">:</span>
                            <span className="text-left">{secs}</span>
                        </div>

                        {/* Current blinds — hidden during a break ("0 / 0" means nothing) */}
                        {!timerState.isBreak && (
                            <>
                                <div className="flex justify-center items-start gap-[calc(var(--u)*3)]">
                                    <div className="flex flex-col items-center">
                                        <div
                                            className="text-[color:var(--proj-ink-muted)] uppercase tracking-[0.25em] mb-[calc(var(--u)*0.5)]"
                                            style={u(2)}
                                        >
                                            {t('projector.smallBlind')}
                                        </div>
                                        <div className="tabular text-[color:var(--proj-ink)] leading-none" style={u(5)}>
                                            {timerState.smallBlind}
                                        </div>
                                    </div>
                                    <div className="flex flex-col items-center">
                                        <div
                                            className="text-[color:var(--proj-ink-muted)] uppercase tracking-[0.25em] mb-[calc(var(--u)*0.5)]"
                                            style={u(2)}
                                        >
                                            {t('projector.bigBlind')}
                                        </div>
                                        <div className="tabular text-[color:var(--proj-ink)] leading-none" style={u(5)}>
                                            {timerState.bigBlind}
                                        </div>
                                    </div>
                                </div>
                                {timerState.ante > 0 && (
                                    <div
                                        className="text-[color:var(--proj-ink-muted)] mt-[calc(var(--u)*0.4)] tabular"
                                        style={u(2)}
                                    >
                                        {t('projector.ante')}: {timerState.ante}
                                    </div>
                                )}
                            </>
                        )}

                        {/* Next blinds */}
                        {isBreakNext && next && (
                            <div
                                className="text-[color:var(--proj-ink-muted)] uppercase tracking-[0.25em] mt-[calc(var(--u)*1.2)] -mb-[calc(var(--u)*0.8)]"
                                style={u(1.5)}
                            >
                                {t('projector.breakNext')}
                            </div>
                        )}
                        <div className="flex justify-center items-start gap-[calc(var(--u)*3)] mt-[calc(var(--u)*1.2)]">
                            <div className="flex flex-col items-center">
                                <div
                                    className="text-[color:var(--proj-ink-muted)] uppercase tracking-[0.25em] mb-[calc(var(--u)*0.4)]"
                                    style={u(1.25)}
                                >
                                    {t('projector.nextSb')}
                                </div>
                                <div className="tabular text-[color:var(--proj-ink-muted)] leading-none" style={u(3)}>
                                    {next ? next.smallBlind : '—'}
                                </div>
                            </div>
                            <div className="flex flex-col items-center">
                                <div
                                    className="text-[color:var(--proj-ink-muted)] uppercase tracking-[0.25em] mb-[calc(var(--u)*0.4)]"
                                    style={u(1.25)}
                                >
                                    {t('projector.nextBb')}
                                </div>
                                <div className="tabular text-[color:var(--proj-ink-muted)] leading-none" style={u(3)}>
                                    {next ? next.bigBlind : '—'}
                                </div>
                            </div>
                        </div>
                        {next && next.ante && next.ante > 0 ? (
                            <div
                                className="text-[color:var(--proj-ink-muted)] mt-[calc(var(--u)*0.3)] tabular"
                                style={u(1.25)}
                            >
                                {t('projector.nextAnte')}: {next.ante}
                            </div>
                        ) : null}
                    </div>
                </main>

                {/* Right column */}
                <aside
                    className="min-h-0 grid py-[calc(var(--u)*1.5)] px-[calc(var(--u)*1.2)] text-center"
                    style={{ gridTemplateRows: 'minmax(0, 1fr) minmax(0, 1fr)' }}
                >
                    {/* Prize distribution */}
                    <div
                        className="flex flex-col items-center justify-center border-b min-h-0 overflow-hidden"
                        style={{ borderColor: 'var(--proj-ink-faint)' }}
                    >
                        <div
                            className="text-[color:var(--proj-ink-muted)] uppercase tracking-[0.25em] mb-[calc(var(--u)*0.8)]"
                            style={u(1.5)}
                        >
                            {t('projector.prizeDistribution')}
                        </div>
                        {sortedPrizes.length > 0 ? (
                            // The rows share the height that is left under the heading.
                            <div
                                className="flex flex-col items-stretch w-full"
                                style={{
                                    maxWidth: 'calc(var(--u) * 14)',
                                    fontSize: `min(calc(var(--u) * 2.25), ${(20 / prizeRows).toFixed(2)}vh)`,
                                    rowGap: '0.3em',
                                }}
                            >
                                {sortedPrizes.slice(0, MAX_PRIZE_ROWS).map((prize) => (
                                    <div
                                        key={prize.place}
                                        className="flex items-baseline justify-between gap-3 leading-tight"
                                    >
                                        <span className="text-[0.8em] text-[color:var(--proj-ink-muted)] tabular">
                                            {placeLabel(prize.place, t)}
                                        </span>
                                        <span className="tabular text-[color:var(--proj-ink)]">
                                            {formatCurrencyWith(
                                                prize.amount,
                                                timerState.currency ?? settingsCurrency,
                                                language,
                                            )}
                                        </span>
                                    </div>
                                ))}
                                {hiddenPrizes > 0 && (
                                    <div className="text-[0.8em] leading-tight text-[color:var(--proj-ink-muted)]">
                                        {t('projector.morePrizes', { n: hiddenPrizes })}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="text-[color:var(--proj-ink-faint)] tabular" style={u(2)}>
                                —
                            </div>
                        )}
                    </div>

                    {/* Players + average stack */}
                    <div className="flex flex-col items-center justify-around pt-[calc(var(--u)*1)]">
                        {/* Players remaining */}
                        <div className="flex flex-col items-center">
                            <div
                                className="text-[color:var(--proj-ink-muted)] uppercase tracking-[0.25em] mb-[calc(var(--u)*0.4)]"
                                style={u(1.5)}
                            >
                                {t('projector.players')}
                            </div>
                            <div className="tabular text-[color:var(--proj-ink)] leading-none" style={u(4)}>
                                {timerState.playersRemaining}{' '}
                                <span className="text-[color:var(--proj-ink-faint)]">/</span> {timerState.totalEntries}
                            </div>
                        </div>

                        {/* Average stack */}
                        <div className="flex flex-col items-center">
                            <div
                                className="text-[color:var(--proj-ink-muted)] uppercase tracking-[0.25em] mb-[calc(var(--u)*0.4)]"
                                style={u(1.5)}
                            >
                                {t('projector.avgStack')}
                            </div>
                            <div className="tabular text-[color:var(--proj-ink)] leading-none" style={u(4)}>
                                {averageStack > 0
                                    ? averageStack.toLocaleString(language === 'fr' ? 'fr-FR' : 'en-US')
                                    : '—'}
                            </div>
                        </div>
                    </div>
                </aside>
                {showKeys && (
                    <div
                        className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded bg-black/75 px-4 py-2 text-sm text-white"
                        style={{ WebkitTextStroke: 0, textShadow: 'none' }}
                    >
                        {t('projector.keysHint', { key: navigator.platform.startsWith('Mac') ? '⌃⌘F' : 'F11' })}
                    </div>
                )}
            </div>
        </>
    );
};

// True for a few seconds after the mouse moves: someone is at the screen.
function useRecentMouseMove(): boolean {
    const [isRecent, setIsRecent] = useState(false);
    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        const onMove = () => {
            setIsRecent(true);
            clearTimeout(timeout);
            timeout = setTimeout(() => setIsRecent(false), 4000);
        };
        window.addEventListener('mousemove', onMove);
        return () => {
            window.removeEventListener('mousemove', onMove);
            clearTimeout(timeout);
        };
    }, []);
    return isRecent;
}

export default ProjectorView;
