import React, { useEffect, useState } from 'react';
import { Level, Player, Prize, Table, TournamentState } from '../../shared/types';
import TournamentCreator from './TournamentCreator';
import ManagePlayersPanel from './ManagePlayersPanel';
import FinalizeStandingsModal from './FinalizeStandingsModal';
import ErrorBanner from './ErrorBanner';
import { useAction } from '../hooks/useAction';
import { formatEuropeanDateTime, formatDuration, formatClock, formatCurrencyWith } from '../utils/format';
import { placeLabel } from '../utils/place';
import { levelNumber } from '../utils/levels';
import { useSettings } from '../i18n/useSettings';

interface TimerState {
    id?: number;
    remainingTime: number;
    levelDuration: number;
    level: number;
    smallBlind: number;
    bigBlind: number;
    ante: number;
    isBreak: boolean;
    isRunning: boolean;
    isActive: boolean;
    name?: string;
    tables?: Table[];
    unassignedPlayers?: Player[];
    bustedPlayers?: Player[];
    levels?: Level[];
    currentLevelIndex: number;
    elapsedTime: number;
    prizes?: Prize[];
    currency?: string;
    saveFailed: boolean;
}

type ActiveMenu = 'players' | 'structure' | 'prizes';

const ControlPanel: React.FC = () => {
    const { t } = useSettings();
    const [timerState, setTimerState] = useState<TimerState>({
        remainingTime: 0,
        levelDuration: 0,
        level: 1,
        smallBlind: 0,
        bigBlind: 0,
        ante: 0,
        isBreak: false,
        isRunning: false,
        isActive: false,
        name: '',
        currentLevelIndex: 0,
        elapsedTime: 0,
        saveFailed: false,
    });
    const { error: actionError, run, clearError } = useAction();
    const [loadFailed, setLoadFailed] = useState(false);
    const [isStateLoaded, setIsStateLoaded] = useState(false);
    const [isCreatorOpen, setIsCreatorOpen] = useState(false);
    const [runningTournaments, setRunningTournaments] = useState<{ id: number; name: string; start_date: string }[]>(
        [],
    );

    const [isProjectorOpen, setIsProjectorOpen] = useState(false);
    const [isFinalizeOpen, setIsFinalizeOpen] = useState(false);
    const [activeMenu, setActiveMenu] = useState<ActiveMenu>('players');
    // While the user drags the time slider we show the local value and suppress
    // the live broadcast so the thumb doesn't fight the incoming timer-update.
    const [dragTime, setDragTime] = useState<number | null>(null);

    useEffect(() => {
        // Track whether a broadcast already arrived: the initial fetch (an
        // invoke round-trip) can resolve AFTER a newer broadcast and briefly
        // revert the UI to an older snapshot.
        let receivedBroadcast = false;
        // When the level rolls over mid-drag the old drag scale is invalid —
        // drop the local drag value so the thumb re-syncs with the new level.
        let lastLevelIndex: number | null = null;

        const handleStateUpdate = (state: TournamentState) => {
            receivedBroadcast = true;
            const levelChanged = lastLevelIndex !== null && lastLevelIndex !== state.currentLevelIndex;
            lastLevelIndex = state.currentLevelIndex;
            if (levelChanged) setDragTime(null);
            setIsStateLoaded(true);
            setLoadFailed(false);
            setTimerState({
                id: state.id,
                remainingTime: state.timeLeftInLevel,
                levelDuration: state.currentLevel?.duration || 0,
                level: levelNumber(state.levels, state.currentLevelIndex),
                smallBlind: state.currentLevel?.smallBlind || 0,
                bigBlind: state.currentLevel?.bigBlind || 0,
                ante: state.currentLevel?.ante || 0,
                isBreak: !!state.currentLevel?.isBreak,
                isRunning: !state.isPaused,
                isActive: state.isActive,
                name: state.name,
                tables: state.tables,
                unassignedPlayers: state.unassignedPlayers,
                bustedPlayers: state.bustedPlayers,
                levels: state.levels,
                currentLevelIndex: state.currentLevelIndex,
                elapsedTime: state.elapsedTime,
                prizes: state.prizes,
                currency: state.currency,
                saveFailed: state.saveFailed,
            });
        };

        window.api
            .getTournamentState()
            .then((s) => {
                if (!receivedBroadcast) handleStateUpdate(s);
            })
            .catch((e) => {
                // The panel would otherwise claim that no tournament is running.
                console.error('Failed to load tournament state', e);
                if (!receivedBroadcast) setLoadFailed(true);
            });

        const removeListener = window.ipcRenderer.on('timer-update', handleStateUpdate);

        return () => {
            removeListener();
        };
    }, []);

    useEffect(() => {
        window.api
            .isProjectorOpen()
            .then(setIsProjectorOpen)
            .catch((e) => console.error('Failed to query the projector', e));
        return window.api.onProjectorOpen(setIsProjectorOpen);
    }, []);

    const loadRunningTournaments = async () => {
        try {
            const running = await window.api.getRunningTournaments();
            setRunningTournaments(running);
        } catch (e) {
            console.error('Failed to load running tournaments', e);
        }
    };

    // The running-tournament list only changes on create/switch/finalize, so
    // refresh it when the active tournament id changes — not on every one of
    // the ~1/sec timer-update broadcasts (each refresh is an IPC round-trip +
    // SQLite query).
    useEffect(() => {
        void loadRunningTournaments();
    }, [timerState.id, timerState.isActive]);

    const handlePlayPause = () => {
        if (timerState.isRunning) window.ipcRenderer.send('pause-timer');
        else window.ipcRenderer.send('start-timer');
    };

    const handleToggleProjector = () => {
        void run(() => (isProjectorOpen ? window.api.closeProjector() : window.api.openProjector()));
    };

    const sliderValue = dragTime ?? timerState.remainingTime;

    const commitDrag = () => {
        if (dragTime !== null) {
            window.api.setTimeLeft(dragTime);
            setDragTime(null);
        }
    };

    const handleCreateTournament = async (config: Parameters<typeof window.api.createTournament>[0]) => {
        await window.api.createTournament(config);
    };

    const handleSwitchTournament = (id: number) => {
        void run(() => window.api.switchTournament(id));
    };

    const hasUnassigned = !!timerState.unassignedPlayers && timerState.unassignedPlayers.length > 0;
    // Unassigned players block *starting* the clock, but you must still be able to
    // pause a clock that is already running (e.g. after un-busting mid-level).
    const playDisabled = hasUnassigned && !timerState.isRunning;

    const menus: { key: ActiveMenu; label: string }[] = [
        { key: 'players', label: t('controlPanel.menuPlayers') },
        { key: 'structure', label: t('controlPanel.menuStructure') },
        { key: 'prizes', label: t('controlPanel.menuPrizes') },
    ];

    return (
        <div className="px-10 py-10 w-full">
            <div className="flex justify-between items-center mb-10">
                <h2 className="text-xl font-semibold tracking-tight">{t('controlPanel.title')}</h2>
                <button
                    onClick={() => setIsCreatorOpen(true)}
                    className="bg-accent text-white px-4 py-2 rounded text-sm font-medium hover:bg-accent-600 transition-colors"
                >
                    {t('controlPanel.newTournament')}
                </button>
            </div>

            <ErrorBanner message={timerState.saveFailed ? t('controlPanel.saveFailed') : null} />
            <ErrorBanner message={loadFailed ? t('controlPanel.loadFailed') : null} />
            <ErrorBanner message={actionError} onDismiss={clearError} />

            <section>
                {timerState.isActive ? (
                    <div className="bg-surface border border-line rounded p-6">
                        {/* Header: name + window actions */}
                        <div className="flex items-start justify-between gap-4 mb-6">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <h3 className="text-lg font-semibold text-ink truncate tracking-tight">
                                        {timerState.name || t('controlPanel.title')}
                                    </h3>
                                    {timerState.isRunning && (
                                        <span className="inline-flex h-1.5 w-1.5 rounded-full bg-accent shrink-0" />
                                    )}
                                </div>
                                <div className="text-sm text-ink-soft tabular mt-1">
                                    {timerState.isBreak ? (
                                        <span className="text-xs uppercase tracking-wider">{t('projector.break')}</span>
                                    ) : (
                                        <>
                                            {timerState.smallBlind} <span className="text-ink-faint">/</span>{' '}
                                            {timerState.bigBlind}
                                            {timerState.ante > 0 && (
                                                <span className="text-xs text-ink-muted ml-3">
                                                    {t('controlPanel.ant')}: {timerState.ante}
                                                </span>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>
                            <div className="flex gap-2 shrink-0">
                                <button
                                    onClick={handleToggleProjector}
                                    className="bg-surface border border-line text-ink px-4 py-2 rounded text-sm font-medium hover:bg-surface-sunken transition-colors"
                                >
                                    {t(isProjectorOpen ? 'controlPanel.closeProjector' : 'controlPanel.projector')}
                                </button>
                                <button
                                    onClick={() => setIsFinalizeOpen(true)}
                                    className="bg-surface border border-line text-danger px-4 py-2 rounded text-sm font-medium hover:bg-danger-soft transition-colors"
                                >
                                    {t('controlPanel.terminate')}
                                </button>
                            </div>
                        </div>

                        {/* Controls */}
                        <section className="border-t border-line pt-5 mb-6">
                            <h4 className="text-micro font-medium uppercase text-ink-muted mb-4">
                                {t('controlPanel.controls')}
                            </h4>
                            <div className="flex flex-col lg:flex-row lg:items-center gap-6">
                                <div className="flex items-stretch gap-2 shrink-0">
                                    <button
                                        onClick={() => window.api.previousLevel()}
                                        title={t('controlPanel.prevLevel')}
                                        aria-label={t('controlPanel.prevLevel')}
                                        className="px-4 py-3 rounded text-sm font-medium bg-surface border border-line text-ink hover:bg-surface-sunken transition-colors"
                                    >
                                        ⏮
                                    </button>
                                    <button
                                        onClick={handlePlayPause}
                                        disabled={playDisabled}
                                        title={playDisabled ? t('controlPanel.assignSeatsFirst') : ''}
                                        className={`w-32 py-3 rounded text-sm font-medium transition-colors ${
                                            playDisabled
                                                ? 'bg-line text-ink-faint cursor-not-allowed'
                                                : timerState.isRunning
                                                  ? 'bg-surface border border-line text-ink hover:bg-surface-sunken'
                                                  : 'bg-accent text-white hover:bg-accent-600'
                                        }`}
                                    >
                                        {timerState.isRunning ? t('controlPanel.pause') : t('controlPanel.play')}
                                    </button>
                                    <button
                                        onClick={() => window.api.nextLevel()}
                                        title={t('controlPanel.nextLevel')}
                                        aria-label={t('controlPanel.nextLevel')}
                                        className="px-4 py-3 rounded text-sm font-medium bg-surface border border-line text-ink hover:bg-surface-sunken transition-colors"
                                    >
                                        ⏭
                                    </button>
                                </div>

                                <div className="flex-1 min-w-0">
                                    <input
                                        type="range"
                                        min={0}
                                        max={timerState.levelDuration || 0}
                                        // Slider tracks elapsed progress (left→right = forward in
                                        // the level), so dragging right reduces the remaining time.
                                        value={(timerState.levelDuration || 0) - sliderValue}
                                        title={t('controlPanel.adjustTime')}
                                        aria-label={t('controlPanel.adjustTime')}
                                        // The IPC send (full save + broadcast in the main
                                        // process) happens once on release, not on every
                                        // pointer-move tick.
                                        onChange={(e) => {
                                            const remaining = (timerState.levelDuration || 0) - Number(e.target.value);
                                            setDragTime(remaining);
                                        }}
                                        onPointerUp={commitDrag}
                                        onKeyUp={commitDrag}
                                        onBlur={commitDrag}
                                        className="w-full accent-accent"
                                    />
                                </div>

                                <div className="flex gap-8 shrink-0">
                                    <Stat
                                        label={t('controlPanel.elapsed')}
                                        value={formatDuration(timerState.elapsedTime)}
                                        widthCh={6}
                                    />
                                    <Stat
                                        label={t('controlPanel.level')}
                                        value={timerState.isBreak ? t('projector.break') : `#${timerState.level}`}
                                        widthCh={3}
                                    />
                                    <Stat
                                        label={t('controlPanel.timeLeft')}
                                        value={`${formatClock(sliderValue)}/${formatClock(timerState.levelDuration)}`}
                                        widthCh={11}
                                    />
                                </div>
                            </div>

                            {hasUnassigned && (
                                <div className="text-xs text-danger mt-3">
                                    {t(
                                        timerState.unassignedPlayers!.length === 1
                                            ? 'controlPanel.unassignedPlayer'
                                            : 'controlPanel.unassignedPlayers',
                                        { n: timerState.unassignedPlayers!.length },
                                    )}
                                </div>
                            )}
                        </section>

                        {/* Menus */}
                        <section className="border-t border-line pt-5">
                            <div className="flex gap-2 mb-5">
                                {menus.map((m) => (
                                    <button
                                        key={m.key}
                                        onClick={() => setActiveMenu(m.key)}
                                        className={`px-4 py-2 rounded text-sm font-medium transition-colors ${
                                            activeMenu === m.key
                                                ? 'bg-accent text-white'
                                                : 'bg-surface border border-line text-ink hover:bg-surface-sunken'
                                        }`}
                                    >
                                        {m.label}
                                    </button>
                                ))}
                            </div>

                            {activeMenu === 'players' && (
                                <ManagePlayersPanel
                                    tables={timerState.tables || []}
                                    unassignedPlayers={timerState.unassignedPlayers || []}
                                    bustedPlayers={timerState.bustedPlayers || []}
                                />
                            )}
                            {activeMenu === 'structure' && (
                                <StructureView
                                    levels={timerState.levels || []}
                                    currentLevelIndex={timerState.currentLevelIndex}
                                />
                            )}
                            {activeMenu === 'prizes' && (
                                <PrizesView prizes={timerState.prizes || []} currency={timerState.currency} />
                            )}
                        </section>
                    </div>
                ) : (
                    isStateLoaded && (
                        <div className="border border-line rounded bg-surface text-center py-16 text-ink-muted">
                            <p className="text-sm">{t('controlPanel.noTournamentRunning')}</p>
                            <p className="text-xs mt-1 text-ink-faint">{t('controlPanel.noTournamentSubtitle')}</p>
                        </div>
                    )
                )}

                {/* Until the state has loaded, the live tournament itself would appear in
                    this list, and switching to it would needlessly pause its clock. */}
                {isStateLoaded && runningTournaments.filter((rt) => rt.id !== timerState.id).length > 0 && (
                    <div className="mt-4 bg-surface border border-line rounded overflow-hidden">
                        <div className="px-5 py-3 border-b border-line text-micro uppercase text-ink-muted">
                            {t('controlPanel.otherRunning')}
                        </div>
                        <ul className="divide-y divide-line">
                            {runningTournaments
                                .filter((rt) => rt.id !== timerState.id)
                                .map((rt) => (
                                    <li
                                        key={rt.id}
                                        className="flex items-center justify-between px-5 py-3 hover:bg-surface-sunken transition-colors"
                                    >
                                        <div className="min-w-0">
                                            <div className="text-sm text-ink font-medium truncate">{rt.name}</div>
                                            <div className="text-xs text-ink-muted tabular">
                                                {t('controlPanel.startedAt', {
                                                    date: formatEuropeanDateTime(rt.start_date),
                                                })}
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => handleSwitchTournament(rt.id)}
                                            className="bg-surface border border-line text-ink px-3 py-1.5 rounded text-xs font-medium hover:bg-surface-raised transition-colors"
                                        >
                                            {t('controlPanel.switchTo')}
                                        </button>
                                    </li>
                                ))}
                        </ul>
                    </div>
                )}
            </section>

            {isCreatorOpen && (
                <TournamentCreator onClose={() => setIsCreatorOpen(false)} onSave={handleCreateTournament} />
            )}

            <FinalizeStandingsModal
                isOpen={isFinalizeOpen}
                onClose={() => setIsFinalizeOpen(false)}
                onFinalized={() => {
                    setIsFinalizeOpen(false);
                    void loadRunningTournaments();
                }}
            />
        </div>
    );
};

const Stat: React.FC<{ label: string; value: string; widthCh?: number }> = ({ label, value, widthCh }) => (
    <div>
        <div className="text-micro uppercase text-ink-muted mb-1">{label}</div>
        {/* Reserve a fixed width (in ch) so per-second digit changes don't ripple the layout. */}
        <div
            className="text-lg font-medium text-ink tabular leading-none"
            style={widthCh ? { minWidth: `${widthCh}ch` } : undefined}
        >
            {value}
        </div>
    </div>
);

const StructureView: React.FC<{ levels: Level[]; currentLevelIndex: number }> = ({ levels, currentLevelIndex }) => {
    const { t } = useSettings();
    return (
        <div className="border border-line rounded overflow-hidden">
            <table className="w-full text-left text-sm">
                <thead className="bg-surface-raised border-b border-line">
                    <tr className="text-micro uppercase text-ink-muted">
                        <th className="px-3 py-2.5 font-medium w-12 text-center">{t('editor.colNumber')}</th>
                        <th className="px-3 py-2.5 font-medium">{t('editor.colBlinds')}</th>
                        <th className="px-3 py-2.5 font-medium w-24">{t('editor.colAnte')}</th>
                        <th className="px-3 py-2.5 font-medium w-28">{t('editor.colDuration')}</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-line">
                    {levels.map((lvl, idx) => {
                        const isCurrent = idx === currentLevelIndex;
                        return (
                            <tr
                                key={idx}
                                className={isCurrent ? 'bg-accent text-white' : lvl.isBreak ? 'bg-surface-raised' : ''}
                            >
                                <td
                                    className={`px-3 py-2.5 text-center tabular ${isCurrent ? 'text-white' : 'text-ink-muted'}`}
                                >
                                    {lvl.isBreak ? '' : levelNumber(levels, idx)}
                                </td>
                                <td className="px-3 py-2.5">
                                    {lvl.isBreak ? (
                                        <span
                                            className={`text-xs uppercase tracking-wider ${isCurrent ? 'text-white/90' : 'text-ink-muted'}`}
                                        >
                                            {t('editor.breakTime')}
                                        </span>
                                    ) : (
                                        <span className={`tabular ${isCurrent ? 'text-white' : 'text-ink'}`}>
                                            {lvl.smallBlind}{' '}
                                            <span className={isCurrent ? 'text-white/60' : 'text-ink-faint'}>/</span>{' '}
                                            {lvl.bigBlind}
                                        </span>
                                    )}
                                </td>
                                <td className={`px-3 py-2.5 tabular ${isCurrent ? 'text-white' : 'text-ink-soft'}`}>
                                    {lvl.isBreak ? '—' : lvl.ante || 0}
                                </td>
                                <td className={`px-3 py-2.5 tabular ${isCurrent ? 'text-white' : 'text-ink-soft'}`}>
                                    {Math.round((lvl.duration || 0) / 60)} {t('editor.minutesShort')}
                                </td>
                            </tr>
                        );
                    })}
                    {levels.length === 0 && (
                        <tr>
                            <td colSpan={4} className="py-10 text-center text-sm text-ink-muted">
                                {t('editor.startByAdding')}
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
};

const PrizesView: React.FC<{ prizes: Prize[]; currency?: string }> = ({ prizes, currency }) => {
    const { t, language, currency: settingsCurrency } = useSettings();

    const sorted = [...prizes].filter((p) => p.amount > 0).sort((a, b) => a.place - b.place);
    const total = sorted.reduce((sum, p) => sum + p.amount, 0);

    if (sorted.length === 0) {
        return (
            <div className="border border-line rounded bg-surface-raised text-center py-12 text-sm text-ink-muted">
                {t('controlPanel.noPrizes')}
            </div>
        );
    }

    // The tournament's currency snapshot wins over the current setting —
    // changing Settings mid-tournament must not relabel its prize pool.
    const money = (n: number) => formatCurrencyWith(n, currency ?? settingsCurrency, language);

    return (
        <div className="border border-line rounded overflow-hidden">
            <ul className="divide-y divide-line">
                {sorted.map((prize) => (
                    <li key={prize.place} className="flex items-center justify-between px-5 py-3">
                        <span className="text-sm text-ink-muted">{placeLabel(prize.place, t)}</span>
                        <span className="text-sm text-ink font-medium tabular">{money(prize.amount)}</span>
                    </li>
                ))}
            </ul>
            <div className="flex items-center justify-between px-5 py-3 border-t border-line bg-surface-raised">
                <span className="text-micro uppercase text-ink-muted">{t('creator.total')}</span>
                <span className="text-sm text-ink font-medium tabular">{money(total)}</span>
            </div>
        </div>
    );
};

export default ControlPanel;
