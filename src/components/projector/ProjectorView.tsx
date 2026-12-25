import React, { useEffect, useState } from 'react';
import type { ProjectorTheme } from '../../../shared/types';
import { useTournamentState } from '../../hooks/useTournamentState';
import { useSettings } from '../../i18n/useSettings';
import { DEFAULT_LOGO, mediaUrl } from '../../utils/media';
import LiveDisplay from './LiveDisplay';
import { size, UNIT } from './size';
import { backgroundOf, inkOf, textEffectsOf } from './theme';
import { useWallClock } from './useWallClock';

const ProjectorView: React.FC = () => {
    const { t, projector: theme } = useSettings();
    const { state } = useTournamentState();
    const showKeys = useRecentMouseMove();

    return (
        <div
            className="h-screen w-screen overflow-hidden"
            style={{
                ['--u' as string]: UNIT,
                ['--proj-ink' as string]: inkOf(theme, 1),
                ['--proj-ink-muted' as string]: inkOf(theme, 0.6),
                ['--proj-ink-faint' as string]: inkOf(theme, 0.38),
                background: backgroundOf(theme),
                color: theme.textColor,
                cursor: showKeys ? 'default' : 'none',
                ...textEffectsOf(theme),
            }}
        >
            {state?.isActive && <LiveDisplay state={state} theme={theme} />}
            {state && !state.isActive && <IdleDisplay theme={theme} />}
            {showKeys && (
                <div
                    className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded bg-black/75 px-4 py-2 text-sm text-white"
                    style={{ WebkitTextStroke: 0, textShadow: 'none' }}
                >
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
        <main className="flex h-full flex-col items-center justify-center" style={{ gap: size(3) }}>
            <img
                src={theme.logoPath ? mediaUrl(theme.logoPath) : DEFAULT_LOGO}
                alt=""
                className="object-contain"
                style={{ width: size(28), height: size(28) }}
            />
            <div className="font-medium leading-none tabular" style={{ fontSize: size(8) }}>
                {time}
            </div>
        </main>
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
