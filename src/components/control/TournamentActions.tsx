import React, { useState } from 'react';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import FinalizeStandingsModal from './FinalizeStandingsModal';
import MuteButton from './MuteButton';
import ProjectorButtons from './ProjectorButtons';

interface TournamentActionsProps {
    run: (action: () => Promise<unknown>) => Promise<boolean>; // shows what went wrong
}

const TournamentActions: React.FC<TournamentActionsProps> = ({ run }) => {
    const { t } = useSettings();
    const [isFinalizeOpen, setIsFinalizeOpen] = useState(false);
    return (
        <>
            <MuteButton run={run} />
            <Button variant="quietDanger" onClick={() => setIsFinalizeOpen(true)}>
                {t('controlPanel.terminate')}
            </Button>
            <ProjectorButtons run={run} />
            {isFinalizeOpen && <FinalizeStandingsModal onClose={() => setIsFinalizeOpen(false)} />}
        </>
    );
};

export default TournamentActions;
