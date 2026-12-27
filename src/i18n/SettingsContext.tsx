import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppSettings } from '../../shared/types';
import { formatDuration, formatMoney, formatNumber } from '../utils/format';
import { isOne, translate } from './translations';
import { applyAccent } from './accents';
import { SettingsContext, SettingsContextValue } from './context';
import { DEFAULT_SETTINGS } from './defaults';
import { parseSettings } from './parseSettings';
import { resolveDesign } from './projectorDesign';

// The settings with several parts, which are stored as JSON.
const STORED_AS = { projector: 'projectorTheme', sound: 'sound' } as const;

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
    // Nothing is shown until then, or the page would start in the wrong language and colour.
    const [hasAnswer, setHasAnswer] = useState(false);
    // The newest settings, also between two renders: two quick changes of the same setting
    // must not undo each other. Null until they have loaded.
    const latest = useRef<AppSettings | null>(null);

    // How many changes of each part are being saved. Every one comes back as an update; until the
    // last has, an update can be older than what is on the screen, and a slider would jump back.
    const saving = useRef({ projector: 0, sound: 0 });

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
        const unsubscribe = window.api.onSettingsUpdate((raw) => {
            const next = parseSettings(raw);
            if (latest.current && saving.current.projector > 0) next.projector = latest.current.projector;
            if (latest.current && saving.current.sound > 0) next.sound = latest.current.sound;
            show(next);
        });
        return () => {
            isMounted = false;
            unsubscribe();
        };
    }, [show]);

    const updatePart = useCallback(
        async <K extends keyof typeof STORED_AS>(name: K, patch: Partial<AppSettings[K]>) => {
            const before = latest.current;
            // The defaults on the screen would replace what the operator chose.
            if (!before) throw new Error('The settings have not been loaded');
            const part = { ...before[name], ...patch };
            show({ ...before, [name]: part }); // at once: saving is slower than a slider
            saving.current[name]++;
            try {
                await window.api.setSetting(STORED_AS[name], JSON.stringify(part));
            } catch (e) {
                if (latest.current?.[name] === part) show({ ...latest.current, [name]: before[name] });
                throw e;
            } finally {
                saving.current[name]--;
            }
        },
        [show],
    );

    const value = useMemo<SettingsContextValue>(
        () => ({
            ...settings,
            projector: resolveDesign(settings.projector, settings.accentColor),
            projectorDesign: settings.projector,
            t: (key, vars) => translate(settings.language, key, vars),
            tn: (n, one, other) => translate(settings.language, isOne(n, settings.language) ? one : other, { n }),
            formatMoney: (amount, currency) => formatMoney(amount, currency ?? settings.currency, settings.language),
            formatNumber: (n) => formatNumber(n, settings.language),
            formatDuration: (seconds) => formatDuration(seconds, settings.language),
            setLanguage: (language) => window.api.setSetting('language', language),
            setAccentColor: (accent) => window.api.setSetting('accentColor', accent),
            setCurrency: (currency) => window.api.setSetting('currency', currency),
            updateProjectorTheme: (patch) => updatePart('projector', patch),
            updateSound: (patch) => updatePart('sound', patch),
        }),
        [settings, updatePart],
    );

    return <SettingsContext.Provider value={value}>{hasAnswer && children}</SettingsContext.Provider>;
};
