import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppSettings, ProjectorTheme } from '../../shared/types';
import { formatDuration, formatMoney, formatNumber } from '../utils/format';
import { isOne, translate } from './translations';
import { applyAccent } from './accents';
import { SettingsContext, SettingsContextValue } from './context';
import { DEFAULT_SETTINGS } from './defaults';
import { parseSettings } from './parseSettings';

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
    // Nothing is shown until then, or the page would start in the wrong language and colour.
    const [hasAnswer, setHasAnswer] = useState(false);
    // The newest settings, also between two renders: two quick changes to the projector
    // must not undo each other. Null until they have loaded.
    const latest = useRef<AppSettings | null>(null);

    const show = useCallback((next: AppSettings) => {
        latest.current = next;
        setSettings(next);
        applyAccent(next.accentColor);
        document.documentElement.lang = next.language;
    }, []);

    useEffect(() => {
        let isMounted = true;
        window.api
            .getSettings()
            .then((raw) => {
                if (isMounted && !latest.current) show(parseSettings(raw));
            })
            .catch((e) => console.error('Failed to load settings', e))
            .finally(() => setHasAnswer(true));
        const unsubscribe = window.api.onSettingsUpdate((raw) => show(parseSettings(raw)));
        return () => {
            isMounted = false;
            unsubscribe();
        };
    }, [show]);

    const updateProjectorTheme = useCallback(
        async (patch: Partial<ProjectorTheme>) => {
            const before = latest.current;
            // The defaults on the screen would replace the operator's own design.
            if (!before) throw new Error('The settings have not been loaded');
            const projector = { ...before.projector, ...patch };
            show({ ...before, projector }); // at once: saving is slower than a slider
            try {
                await window.api.setSetting('projectorTheme', JSON.stringify(projector));
            } catch (e) {
                if (latest.current?.projector === projector) show(before);
                throw e;
            }
        },
        [show],
    );

    const value = useMemo<SettingsContextValue>(
        () => ({
            ...settings,
            t: (key, vars) => translate(settings.language, key, vars),
            tn: (n, one, other) => translate(settings.language, isOne(n, settings.language) ? one : other, { n }),
            formatMoney: (amount, currency) => formatMoney(amount, currency ?? settings.currency, settings.language),
            formatNumber: (n) => formatNumber(n, settings.language),
            formatDuration: (seconds) => formatDuration(seconds, settings.language),
            setLanguage: (language) => window.api.setSetting('language', language),
            setAccentColor: (accent) => window.api.setSetting('accentColor', accent),
            setCurrency: (currency) => window.api.setSetting('currency', currency),
            updateProjectorTheme,
        }),
        [settings, updateProjectorTheme],
    );

    return <SettingsContext.Provider value={value}>{hasAnswer && children}</SettingsContext.Provider>;
};
