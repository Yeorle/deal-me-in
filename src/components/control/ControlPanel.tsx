import React, { useState } from 'react';
import { useAction } from '../../hooks/useAction';
import { useTournamentState } from '../../hooks/useTournamentState';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import ErrorBanner from '../../ui/ErrorBanner';
import LoadError from '../../ui/LoadError';
import Page from '../../ui/Page';
import TournamentCreator from '../creator/TournamentCreator';
import LiveTournament from './LiveTournament';
import OtherTournaments from './OtherTournaments';
import TournamentActions from './TournamentActions';

const ControlPanel: React.FC = () => {
    const { t } = useSettings();
    const { state, hasFailed, reload } = useTournamentState();
    const { error, run, clearError } = useAction();
    const [isCreatorOpen, setIsCreatorOpen] = useState(false);

    const title = (state?.isActive && state.name) || t('controlPanel.title');
    const newTournament = (
        <Button variant="primary" onClick={() => setIsCreatorOpen(true)}>
            {t('controlPanel.newTournament')}
        </Button>
    );

    return (
        <Page width="full">
            {/* Not the header of Page: a long name must not push the players off a small screen. */}
            <div className="mb-4 flex min-h-11 items-center justify-between gap-4">
                <h2
                    className="line-clamp-2 min-w-0 break-words text-xl font-bold leading-6 tracking-tight min-[1260px]:text-2xl min-[1260px]:leading-7"
                    title={title}
                >
                    {title}
                </h2>
                <div className="flex shrink-0 gap-2">
                    {state?.isActive && <TournamentActions key={state.id} run={run} />}
                    {/* With nothing running it is in the middle of the page instead. */}
                    {(!state || state.isActive) && newTournament}
                </div>
            </div>
            {hasFailed && <LoadError onRetry={reload} />}
            <ErrorBanner message={error} onDismiss={clearError} />
            {state && (
                <>
                    <ErrorBanner message={state.saveFailed ? t('controlPanel.saveFailed') : null} />
                    {state.isActive ? (
                        // Another tournament starts on the first tab, with nothing selected.
                        <LiveTournament key={`live-${state.id}`} state={state} />
                    ) : (
                        <div className="rounded-xl bg-surface-well px-6 py-16 text-center shadow-well">
                            <p className="text-xl font-bold tracking-tight">{t('controlPanel.noTournamentRunning')}</p>
                            <p className="mb-6 mt-1 text-sm text-ink-muted">{t('controlPanel.noTournamentSubtitle')}</p>
                            {newTournament}
                        </div>
                    )}
                    {/* The list only changes when another tournament is loaded or none is left. */}
                    <OtherTournaments key={`others-${state.id}`} currentId={state.id} />
                </>
            )}
            {isCreatorOpen && (
                <TournamentCreator
                    currentName={state?.isActive ? state.name : undefined}
                    onClose={() => setIsCreatorOpen(false)}
                />
            )}
        </Page>
    );
};

export default ControlPanel;
