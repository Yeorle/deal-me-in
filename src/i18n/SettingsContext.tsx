import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccentName, AppSettings, CurrencyCode, Language, ProjectorTheme } from '../../shared/types';
import { translate } from './translations';
import { applyAccent } from './accents';
import { SettingsContext, SettingsContextValue } from './context';
import { DEFAULT_PROJECTOR_THEME, DEFAULT_SETTINGS } from './defaults';

const ALLOWED_LANGUAGES: Language[] = ['en', 'fr'];
const ALLOWED_ACCENTS: AccentName[] = ['moss', 'slate', 'terracotta', 'plum', 'charcoal'];
const ALLOWED_CURRENCIES: CurrencyCode[] = ['EUR', 'USD', 'GBP', 'CHF'];
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

// `input type="color"` only accepts #rrggbb, and parseColor also accepts
// 3/4/6/8-digit hex. Normalize to 6-digit so an imported/hand-edited setting
// can't leave the swatch black (and React warning) instead of the real color.
function normalizeHex(value: string): string {
    const hex = value.slice(1);
    if (hex.length === 3 || hex.length === 4) {
        return `#${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`.toLowerCase();
    }
    if (hex.length === 6 || hex.length === 8) {
        return `#${hex.slice(0, 6)}`.toLowerCase();
    }
    return value;
}

function parseColor(value: unknown, fallback: string): string {
    return typeof value === 'string' && HEX_COLOR.test(value) ? normalizeHex(value) : fallback;
}

function parseNumber(value: unknown, fallback: number, max: number): number {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(value, max) : fallback;
}

function parseProjectorTheme(raw: string | undefined): ProjectorTheme {
    if (!raw) return DEFAULT_PROJECTOR_THEME;
    try {
        const obj = JSON.parse(raw) as Partial<ProjectorTheme>;
        return {
            backgroundType: obj.backgroundType === 'image' ? 'image' : 'color',
            backgroundColor: parseColor(obj.backgroundColor, DEFAULT_PROJECTOR_THEME.backgroundColor),
            backgroundImage: typeof obj.backgroundImage === 'string' ? obj.backgroundImage : null,
            textColor: parseColor(obj.textColor, DEFAULT_PROJECTOR_THEME.textColor),
            logoPath: typeof obj.logoPath === 'string' ? obj.logoPath : null,
            textShadow: typeof obj.textShadow === 'boolean' ? obj.textShadow : DEFAULT_PROJECTOR_THEME.textShadow,
            textShadowColor: parseColor(obj.textShadowColor, DEFAULT_PROJECTOR_THEME.textShadowColor),
            textShadowBlur: parseNumber(obj.textShadowBlur, DEFAULT_PROJECTOR_THEME.textShadowBlur, 100),
            textOutline: typeof obj.textOutline === 'boolean' ? obj.textOutline : DEFAULT_PROJECTOR_THEME.textOutline,
            textOutlineColor: parseColor(obj.textOutlineColor, DEFAULT_PROJECTOR_THEME.textOutlineColor),
            textOutlineWidth: parseNumber(obj.textOutlineWidth, DEFAULT_PROJECTOR_THEME.textOutlineWidth, 50),
        };
    } catch {
        return DEFAULT_PROJECTOR_THEME;
    }
}

function parseSettings(raw: Record<string, string>): AppSettings {
    const language = ALLOWED_LANGUAGES.includes(raw.language as Language)
        ? (raw.language as Language)
        : DEFAULT_SETTINGS.language;
    const accentColor = ALLOWED_ACCENTS.includes(raw.accentColor as AccentName)
        ? (raw.accentColor as AccentName)
        : DEFAULT_SETTINGS.accentColor;
    const currency = ALLOWED_CURRENCIES.includes(raw.currency as CurrencyCode)
        ? (raw.currency as CurrencyCode)
        : DEFAULT_SETTINGS.currency;
    const projector = parseProjectorTheme(raw.projectorTheme);
    return { language, accentColor, currency, projector };
}

const localeMap: Record<Language, string> = { en: 'en-US', fr: 'fr-FR' };

function buildFormatCurrency(language: Language, currency: CurrencyCode) {
    const formatter = new Intl.NumberFormat(localeMap[language], {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
        maximumFractionDigits: 0,
        minimumFractionDigits: 0,
    });
    return (amount: number) => formatter.format(amount);
}

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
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
            .catch((e) => console.error('Failed to load settings', e));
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
            formatCurrency: buildFormatCurrency(settings.language, settings.currency),
            setLanguage: (language) => window.api.setSetting('language', language),
            setAccentColor: (accent) => window.api.setSetting('accentColor', accent),
            setCurrency: (currency) => window.api.setSetting('currency', currency),
            updateProjectorTheme,
        }),
        [settings, updateProjectorTheme],
    );

    return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};
