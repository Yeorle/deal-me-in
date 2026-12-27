import type { AppSettings } from '../../shared/types';

// Quiet, but not silent.
export const MIN_VOLUME = 5;

export const DEFAULT_SETTINGS: AppSettings = {
    language: 'en',
    accentColor: 'slate',
    currency: 'EUR',
    projector: {},
    sound: { volume: 100, isMuted: false },
};
