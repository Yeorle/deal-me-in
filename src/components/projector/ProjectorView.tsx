import React, { useEffect, useState } from 'react';
import type { ProjectorTheme } from '../../../shared/types';
import { useProjectorView } from '../../hooks/useProjectorView';
import { useTournamentState } from '../../hooks/useTournamentState';
import { useSettings } from '../../i18n/useSettings';
import LiveDisplay from './LiveDisplay';
import Logo from './Logo';
import ProjectorScreen from './ProjectorScreen';
import SeatsDisplay from './SeatsDisplay';
import { size } from './size';
import { useWallClock } from './useWallClock';

const ProjectorView: React.FC = () => {
    const { t, projector: theme } = useSettings();
    const { state } = useTournamentState();
    const view = useProjectorView();
    const showKeys = useRecentMouseMove();

    return (
        <div className="h-screen w-screen" style={{ cursor: showKeys ? 'default' : 'none' }}>
            <ProjectorScreen theme={theme}>
                {state?.isActive &&
                    (view === 'seats' ? (
                        <SeatsDisplay state={state} theme={theme} />
                    ) : (
                        <LiveDisplay state={state} theme={theme} />
                    ))}
                {state && !state.isActive && <IdleDisplay theme={theme} />}
            </ProjectorScreen>
            {showKeys && (
                <div className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded bg-black/75 px-4 py-2 text-sm text-white">
                    {t('projector.keysHint', { key: navigator.platform.startsWith('Mac') ? '⌃⌘F' : 'F11' })}
                </div>
            )}
        </div>
    );
};

// Before the first tournament and after the last: no clock at zero, no blinds of 0 / 0.
const IdleDisplay: React.FC<{ theme: ProjectorTheme }> = ({ theme }) => {
    const time = useWallClock();
    return (
        <div className="flex h-full flex-col items-center justify-center" style={{ gap: size(3) }}>
            <Logo theme={theme} height={26} />
            <div className="leading-none tracking-tight" style={{ fontSize: size(9) }}>
                {time}
            </div>
        </div>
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
