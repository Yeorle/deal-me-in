import React, { useEffect, useState } from 'react';
import type { TournamentState } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import Choice from '../../ui/Choice';
import ErrorBanner from '../../ui/ErrorBanner';
import ClockControls from './ClockControls';
import FinalizeStandingsModal from './FinalizeStandingsModal';
import LevelsTable from './LevelsTable';
import PrizesTable from './PrizesTable';
import SeatingPanel from './SeatingPanel';

type Tab = 'players' | 'structure' | 'prizes';

const LiveTournament: React.FC<{ state: TournamentState }> = ({ state }) => {
    const { t } = useSettings();
    const [tab, setTab] = useState<Tab>('players');
    const [isFinalizeOpen, setIsFinalizeOpen] = useState(false);
    const isProjectorOpen = useIsProjectorOpen();
    const { error, run, clearError } = useAction();
    const level = state.currentLevel;

    return (
        <section className="rounded border border-line bg-surface p-6">
            <ErrorBanner message={error} onDismiss={clearError} />
            <div className="mb-6 flex items-start justify-between gap-4">
                <div className="min-w-0">
                    <h3 className="truncate text-lg font-semibold tracking-tight" title={state.name}>
                        {state.name}
                    </h3>
                    <p className="mt-1 text-sm text-ink-soft tabular">
                        {level?.isBreak ? (
                            t('projector.break')
                        ) : (
                            <>
                                {level?.smallBlind} / {level?.bigBlind}
                                {!!level?.ante && (
                                    <span className="ml-3 text-xs text-ink-muted">
                                        {t('controlPanel.ant')}: {level.ante}
                                    </span>
                                )}
                            </>
                        )}
                    </p>
                </div>
                <div className="flex shrink-0 gap-2">
                    <Button
                        onClick={() =>
                            run(() => (isProjectorOpen ? window.api.closeProjector() : window.api.openProjector()))
                        }
                    >
                        {t(isProjectorOpen ? 'controlPanel.closeProjector' : 'controlPanel.projector')}
                    </Button>
                    <Button variant="danger" onClick={() => setIsFinalizeOpen(true)}>
                        {t('controlPanel.terminate')}
                    </Button>
                </div>
            </div>

            <div className="mb-6 border-t border-line pt-5">
                <ClockControls state={state} />
            </div>

            <div className="border-t border-line pt-5">
                <div className="mb-5">
                    <Choice<Tab>
                        label={t('controlPanel.views')}
                        options={[
                            { value: 'players', label: t('controlPanel.menuPlayers') },
                            { value: 'structure', label: t('controlPanel.menuStructure') },
                            { value: 'prizes', label: t('controlPanel.menuPrizes') },
                        ]}
                        value={tab}
                        onChange={setTab}
                    />
                </div>
                {tab === 'players' && <SeatingPanel state={state} />}
                {tab === 'structure' && <LevelsTable levels={state.levels} currentIndex={state.currentLevelIndex} />}
                {tab === 'prizes' && <PrizesTable prizes={state.prizes} currency={state.currency} />}
            </div>

            {isFinalizeOpen && <FinalizeStandingsModal onClose={() => setIsFinalizeOpen(false)} />}
        </section>
    );
};

// The projector window can also be closed on its own.
function useIsProjectorOpen(): boolean {
    const [isOpen, setIsOpen] = useState(false);
    useEffect(() => {
        window.api
            .isProjectorOpen()
            .then(setIsOpen)
            .catch((e) => console.error('Failed to query the projector', e));
        return window.api.onProjectorOpen(setIsOpen);
    }, []);
    return isOpen;
}

export default LiveTournament;
