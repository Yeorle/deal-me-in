import React, { useEffect, useState } from 'react';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import FinalizeStandingsModal from './FinalizeStandingsModal';
import MuteButton from './MuteButton';

interface TournamentActionsProps {
    run: (action: () => Promise<unknown>) => Promise<boolean>; // shows what went wrong
}

const TournamentActions: React.FC<TournamentActionsProps> = ({ run }) => {
    const { t } = useSettings();
    const [isFinalizeOpen, setIsFinalizeOpen] = useState(false);
    const isProjectorOpen = useIsProjectorOpen();
    return (
        <>
            <MuteButton run={run} />
            <Button variant="quietDanger" onClick={() => setIsFinalizeOpen(true)}>
                {t('controlPanel.terminate')}
            </Button>
            <Button
                onClick={() => run(() => (isProjectorOpen ? window.api.closeProjector() : window.api.openProjector()))}
            >
                {t(isProjectorOpen ? 'controlPanel.closeProjector' : 'controlPanel.openProjector')}
            </Button>
            {isFinalizeOpen && <FinalizeStandingsModal onClose={() => setIsFinalizeOpen(false)} />}
        </>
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

export default TournamentActions;
