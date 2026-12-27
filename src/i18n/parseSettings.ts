import { AccentName, AppSettings, CurrencyCode, Language, SoundSettings } from '../../shared/types';
import { DEFAULT_SETTINGS, MIN_VOLUME } from './defaults';
import { parseDesign } from './projectorDesign';

const ALLOWED_LANGUAGES: Language[] = ['en', 'fr'];
const ALLOWED_ACCENTS: AccentName[] = ['slate', 'pine', 'terracotta', 'plum', 'charcoal'];
const ALLOWED_CURRENCIES: CurrencyCode[] = ['EUR', 'USD', 'GBP', 'CHF'];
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
    return {
        language,
        accentColor,
        currency,
        projector: parseDesign(raw.projectorTheme),
        sound: parseSound(raw.sound),
    };
}
