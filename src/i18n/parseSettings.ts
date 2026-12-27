import { AccentName, AppSettings, CurrencyCode, Language, ProjectorTheme, SoundSettings } from '../../shared/types';
import { DEFAULT_PROJECTOR_THEME, DEFAULT_SETTINGS, MIN_VOLUME } from './defaults';

const ALLOWED_LANGUAGES: Language[] = ['en', 'fr'];
const ALLOWED_ACCENTS: AccentName[] = ['slate', 'pine', 'terracotta', 'plum', 'charcoal'];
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

const isColor = (value: unknown): value is string => typeof value === 'string' && HEX_COLOR.test(value);

function parseColor(value: unknown, fallback: string): string {
    return isColor(value) ? normalizeHex(value) : fallback;
}

function parseNumber(value: unknown, fallback: number, max: number): number {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(value, max) : fallback;
}

function parseProjectorTheme(raw: string | undefined): ProjectorTheme {
    if (!raw) return DEFAULT_PROJECTOR_THEME;
    try {
        const obj = JSON.parse(raw) as Partial<ProjectorTheme>;
        // Both or none: a default text on their background could be invisible.
        const { backgroundColor, textColor } = obj;
        const hasColors = isColor(backgroundColor) && isColor(textColor);
        return {
            backgroundType: obj.backgroundType === 'image' ? 'image' : 'color',
            backgroundColor: hasColors ? normalizeHex(backgroundColor) : DEFAULT_PROJECTOR_THEME.backgroundColor,
            backgroundImage: typeof obj.backgroundImage === 'string' ? obj.backgroundImage : null,
            textColor: hasColors ? normalizeHex(textColor) : DEFAULT_PROJECTOR_THEME.textColor,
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

// Anything unclear is loud: a missed sound is worse than one too many.
function parseSound(raw: string | undefined): SoundSettings {
    try {
        const { volume, isMuted } = JSON.parse(raw ?? '{}') as Partial<SoundSettings>;
        const isValid = typeof volume === 'number' && volume >= MIN_VOLUME && volume <= 100;
        return { volume: isValid ? volume : DEFAULT_SETTINGS.sound.volume, isMuted: isMuted === true };
    } catch {
        return DEFAULT_SETTINGS.sound;
    }
}

// The settings as stored, which can also come from an old version or an imported backup.
export function parseSettings(raw: Record<string, string>): AppSettings {
    const language = ALLOWED_LANGUAGES.includes(raw.language as Language)
        ? (raw.language as Language)
        : DEFAULT_SETTINGS.language;
    // Pine replaced moss in version 1.2.
    const accent = raw.accentColor === 'moss' ? 'pine' : (raw.accentColor as AccentName);
    const accentColor = ALLOWED_ACCENTS.includes(accent) ? accent : DEFAULT_SETTINGS.accentColor;
    const currency = ALLOWED_CURRENCIES.includes(raw.currency as CurrencyCode)
        ? (raw.currency as CurrencyCode)
        : DEFAULT_SETTINGS.currency;
    const projector = parseProjectorTheme(raw.projectorTheme);
    return { language, accentColor, currency, projector, sound: parseSound(raw.sound) };
}
