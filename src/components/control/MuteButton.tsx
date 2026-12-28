import React from 'react';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';

interface MuteButtonProps {
    run: (action: () => Promise<unknown>) => Promise<boolean>; // shows what went wrong
}

const MuteButton: React.FC<MuteButtonProps> = ({ run }) => {
    const { t, sound, updateSound } = useSettings();
    const { isMuted } = sound;
    return (
        <Button
            size="icon"
            className="-mr-2"
            variant={isMuted ? 'secondary' : 'quiet'}
            aria-pressed={isMuted}
            aria-label={t('controlPanel.mute')}
            title={t(isMuted ? 'controlPanel.unmute' : 'controlPanel.mute')}
            onClick={() => run(() => updateSound({ isMuted: !isMuted }))}
        >
            <svg
                aria-hidden
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="mx-auto h-5 w-5"
            >
                <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
                <path d={isMuted ? 'M15.5 9l6 6M21.5 9l-6 6' : 'M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.3a8 8 0 0 1 0 11.4'} />
            </svg>
        </Button>
    );
};

export default MuteButton;
