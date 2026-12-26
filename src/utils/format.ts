import type { Language } from '../../shared/types';

const LOCALES: Record<Language, string> = { en: 'en-US', fr: 'fr-FR' };

// Old or imported tournaments can lack a date.
export const formatEuropeanDateTime = (input: string | number | Date | null): string => {
    if (input === null) return '—';
    const d = new Date(input);
    if (isNaN(d.getTime())) return '';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}.${mm}.${yyyy} ${hh}:${min}`;
};

export const formatEuropeanTime = (input: string | number | Date): string => {
    const d = new Date(input);
    if (isNaN(d.getTime())) return '';
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${min}`;
};

export const formatNumber = (n: number, language: Language): string => n.toLocaleString(LOCALES[language]);

// Making a formatter is slow, and the projector shows a dozen amounts every second.
const formatters = new Map<string, Intl.NumberFormat>();

// Throws for a currency that does not exist, which an imported backup can contain.
function moneyFormatter(currency: string, language: Language): Intl.NumberFormat {
    const key = `${language} ${currency}`;
    const known = formatters.get(key);
    if (known) return known;
    const formatter = new Intl.NumberFormat(LOCALES[language], {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
        // €20, but €7.50
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
        trailingZeroDisplay: 'stripIfInteger',
        signDisplay: 'negative', // never "-€0"
    });
    formatters.set(key, formatter);
    return formatter;
}

export function formatMoney(amount: number, currency: string, language: Language): string {
    try {
        return moneyFormatter(currency, language).format(amount);
    } catch {
        return `${formatNumber(Math.round(amount * 100) / 100, language)} ${currency}`;
    }
}

// Such as "€", without an amount.
export function currencySymbol(currency: string, language: Language): string {
    try {
        const parts = moneyFormatter(currency, language).formatToParts(0);
        return parts.find((part) => part.type === 'currency')?.value ?? currency;
    } catch {
        return currency;
    }
}

// mm:ss clock, e.g. "07:30" (level countdowns).
export const formatClock = (totalSeconds: number): string => {
    const s = Math.max(0, Math.floor(totalSeconds || 0));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

// h:mm:ss once over an hour, else mm:ss (elapsed time, break countdowns).
export const formatHMS = (totalSeconds: number): string => {
    const s = Math.max(0, Math.floor(totalSeconds || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};

// "2h 05m" or "47m", and in French "2 h 05" or "47 min": there, m is a metre.
export const formatDuration = (totalSeconds: number, language: Language): string => {
    const s = Math.max(0, Math.floor(totalSeconds || 0));
    const hours = Math.floor(s / 3600);
    const minutes = Math.floor((s % 3600) / 60);
    const padded = String(minutes).padStart(2, '0');
    if (language === 'fr') return hours > 0 ? `${hours}\u00a0h\u00a0${padded}` : `${minutes}\u00a0min`;
    return hours > 0 ? `${hours}h ${padded}m` : `${minutes}m`;
};
