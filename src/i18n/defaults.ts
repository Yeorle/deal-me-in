import type { AppSettings, ProjectorTheme } from '../../shared/types';
import { accentPalettes } from './accents';

export const DEFAULT_PROJECTOR_THEME: ProjectorTheme = {
    backgroundType: 'color',
    // The clock of the slate theme. The logo of the app lies on the same colour.
    backgroundColor: accentPalettes.slate.panel,
    backgroundImage: null,
    textColor: '#ffffff',
    logoPath: null,
    textShadow: false,
    textShadowColor: '#000000',
    textShadowBlur: 8,
    textOutline: false,
    textOutlineColor: '#000000',
    textOutlineWidth: 2,
};

// Quiet, but not silent.
export const MIN_VOLUME = 5;

export const DEFAULT_SETTINGS: AppSettings = {
    language: 'en',
    accentColor: 'slate',
    currency: 'EUR',
    projector: DEFAULT_PROJECTOR_THEME,
    sound: { volume: 100, isMuted: false },
};
