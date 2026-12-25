import React, { useState } from 'react';
import { useTournamentState } from '../../hooks/useTournamentState';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import ErrorBanner from '../../ui/ErrorBanner';
import LoadError from '../../ui/LoadError';
import Page from '../../ui/Page';
import TournamentCreator from '../creator/TournamentCreator';
import LiveTournament from './LiveTournament';
import OtherTournaments from './OtherTournaments';

const ControlPanel: React.FC = () => {
    const { t } = useSettings();
    const { state, hasFailed, reload } = useTournamentState();
    const [isCreatorOpen, setIsCreatorOpen] = useState(false);

    return (
        <Page
            title={t('controlPanel.title')}
            width="full"
            actions={
                <Button variant="primary" onClick={() => setIsCreatorOpen(true)}>
                    {t('controlPanel.newTournament')}
                </Button>
            }
        >
            {hasFailed && <LoadError onRetry={reload} />}
            {state && (
                <>
                    <ErrorBanner message={state.saveFailed ? t('controlPanel.saveFailed') : null} />
                    {state.isActive ? (
                        // Another tournament starts on the first tab, with nothing selected.
                        <LiveTournament key={`live-${state.id}`} state={state} />
                    ) : (
                        <div className="rounded border border-line bg-surface py-16 text-center text-ink-muted">
                            <p className="text-sm">{t('controlPanel.noTournamentRunning')}</p>
                            <p className="mt-1 text-xs">{t('controlPanel.noTournamentSubtitle')}</p>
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
