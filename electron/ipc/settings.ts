import type { Handlers } from '.';
import type { SettingKey } from '../../shared/types';
import { getSettings, setSetting } from '../db';
import { deleteMedia, importMedia } from '../media';
import { phoneRemote } from '../phone';
import { applyLanguage, broadcast, getPageSettings } from '../windows';

// The settings the page may change. The database also holds some of the app's own.
const EDITABLE: Record<SettingKey, true> = {
    language: true,
    accentColor: true,
    currency: true,
    projectorTheme: true,
    sound: true,
};

// The image files a projector theme refers to.
function themeImages(themeJson: string | undefined): string[] {
    try {
        const theme = JSON.parse(themeJson ?? '{}') as { backgroundImage?: unknown; logoPath?: unknown };
        return [theme.backgroundImage, theme.logoPath].filter((p): p is string => typeof p === 'string' && p !== '');
    } catch {
        return [];
    }
}

export const settingsHandlers = {
    getSettings: getPageSettings,

    setSetting(key, value) {
        if (!(key in EDITABLE) || typeof value !== 'string') throw new Error(`Invalid setting: ${key}`);
        const previousTheme = getSettings().projectorTheme;
        setSetting(key, value);
        if (key === 'language') applyLanguage();
        if (key === 'projectorTheme') {
            // Every picked image is a new copy, so the replaced one has to go.
            const stillUsed = themeImages(value);
            for (const image of themeImages(previousTheme)) {
                if (!stillUsed.includes(image)) deleteMedia(image);
            }
        }
        const settings = getPageSettings();
        broadcast('onSettingsUpdate', settings);
        phoneRemote.send('onSettingsUpdate', settings);
    },

    importProjectorImage: (sourcePath) => importMedia(sourcePath, 'projector'),
} satisfies Partial<Handlers>;
