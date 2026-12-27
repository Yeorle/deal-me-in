import type { SoundCue, SoundSettings } from '../../shared/types';
import breakStart from '../assets/sounds/break-start.mp3';
import eliminate from '../assets/sounds/eliminate.mp3';
import levelStart from '../assets/sounds/level-start.mp3';
import levelWarning from '../assets/sounds/level-warning.mp3';
import { DEFAULT_SETTINGS } from '../i18n/defaults';

const FILES: Record<SoundCue, string> = {
    'level-warning': levelWarning,
    'level-start': levelStart,
    'break-start': breakStart,
    eliminate,
};

// One for each file, so that it is loaded once.
const players = new Map<SoundCue, HTMLAudioElement>();
let settings = DEFAULT_SETTINGS.sound;

const applySettings = (player: HTMLAudioElement) => {
    player.volume = settings.volume / 100;
    player.muted = settings.isMuted;
};

// Counts at once, also for a sound that is playing.
export function setSound(next: SoundSettings) {
    settings = next;
    players.forEach(applySettings);
}

// Rejects if the sound cannot be played.
export function playSound(cue: SoundCue): Promise<void> {
    let player = players.get(cue);
    if (!player) {
        player = new Audio(FILES[cue]);
        applySettings(player);
        players.set(cue, player);
    }
    player.currentTime = 0;
    return player.play();
}
