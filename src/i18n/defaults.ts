import type { AppSettings, ProjectorTheme } from '../../shared/types';

export const DEFAULT_PROJECTOR_THEME: ProjectorTheme = {
    backgroundType: 'color',
    backgroundColor: '#f5f5f5', // matches bg-surface-sunken
    backgroundImage: null,
    textColor: '#1a1a1a', // matches text-ink
    logoPath: null,
    textShadow: false,
    textShadowColor: '#000000',
    textShadowBlur: 8,
    textOutline: false,
    textOutlineColor: '#000000',
    textOutlineWidth: 2,
};

export const DEFAULT_SETTINGS: AppSettings = {
    language: 'en',
    accentColor: 'slate',
    currency: 'EUR',
    projector: DEFAULT_PROJECTOR_THEME,
};
