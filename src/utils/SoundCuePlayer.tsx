import { useEffect } from 'react';
import { useSettings } from '../i18n/useSettings';
import { playSound, setSound } from './sounds';

/**
 * Plays tournament sound effects. The main process sends `sound-cue` to a single
 * window (the main control window), so mounting this once at the app root is
 * enough — it never double-plays across windows.
 */
const SoundCuePlayer: React.FC = () => {
    const { sound } = useSettings();
    useEffect(() => setSound(sound), [sound]);

    useEffect(
        () =>
            window.api.onSoundCue((cue) => {
                // A missing sound must never break the app.
                playSound(cue).catch((e) => console.warn('Failed to play a sound', e));
            }),
        [],
    );

    return null;
};

export default SoundCuePlayer;
