import React, { useEffect, useRef, useState } from 'react';
import type { TournamentState } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import { useTournamentState } from '../../hooks/useTournamentState';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import ErrorBanner from '../../ui/ErrorBanner';
import LoadError from '../../ui/LoadError';
import Page from '../../ui/Page';
import PhoneButton from '../phones/PhoneButton';
import TournamentCreator from '../creator/TournamentCreator';
import LiveTournament from './LiveTournament';
import OtherTournaments from './OtherTournaments';
import TournamentActions from './TournamentActions';

const ControlPanel: React.FC = () => {
    const { state, hasFailed, reload } = useTournamentState();
    // Another tournament starts on the first tab, with nothing selected and no old message.
    return <Panel key={state?.isActive ? state.id : 'none'} state={state} hasFailed={hasFailed} reload={reload} />;
};

interface PanelProps {
    state: TournamentState | null;
    hasFailed: boolean;
    reload: () => void;
}

const Panel: React.FC<PanelProps> = ({ state, hasFailed, reload }) => {
    const { t } = useSettings();
    const { error, run, clearError } = useAction();
    const [isCreatorOpen, setIsCreatorOpen] = useState(false);

    // Whatever opened, ended or switched the tournament is gone, and with it the focus.
    const heading = useRef<HTMLHeadingElement>(null);
    useEffect(() => {
        if (document.activeElement === document.body) heading.current?.focus();
    }, []);

    const title = (state?.isActive && state.name) || t('controlPanel.title');
    const newTournament = (
        // The next thing to do with nothing open, and rarely needed during a tournament.
        <Button variant={state && !state.isActive ? 'primary' : 'secondary'} onClick={() => setIsCreatorOpen(true)}>
            {t('controlPanel.newTournament')}
        </Button>
    );

    return (
        <Page width="full">
            {/* Not the header of Page: a long name must not push the players off a small screen. */}
            <div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-x-2 gap-y-2">
                <h2
                    ref={heading}
                    tabIndex={-1}
                    className="line-clamp-2 min-w-20 flex-1 [outline-style:none] break-words text-xl font-bold leading-6 tracking-tight min-[1260px]:text-2xl min-[1260px]:leading-7"
                    title={title}
                >
                    {title}
                </h2>
                <div className="flex flex-wrap gap-2">
                    {state && <PhoneButton />}
                    {state?.isActive && <TournamentActions run={run} />}
                    {/* With nothing running it is in the middle of the page instead. */}
                    {(!state || state.isActive) && newTournament}
                </div>
            </div>
            {hasFailed && <LoadError onRetry={reload} />}
            <ErrorBanner message={error} onDismiss={clearError} />
            {state && (
                <>
                    <ErrorBanner message={state.saveFailed ? t('controlPanel.saveFailed') : null} />
                    {/* The list only changes when another tournament is loaded or none is left. With
                        nothing loaded it comes first, since a night may go on there. */}
                    {state.isActive ? (
                        <>
                            <LiveTournament state={state} />
                            <OtherTournaments currentId={state.id} />
                        </>
                    ) : (
                        <div>
                            <OtherTournaments isNothingOpen />
                            <div className="mt-8 rounded-xl bg-surface-well px-6 py-16 text-center shadow-well first:mt-0">
                                <p className="text-xl font-bold tracking-tight">
                                    {t('controlPanel.noTournamentRunning')}
                                </p>
                                <p className="mb-6 mt-1 text-sm text-ink-muted">
                                    {t('controlPanel.noTournamentSubtitle')}
                                </p>
                                {newTournament}
                            </div>
                        </div>
                    )}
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
