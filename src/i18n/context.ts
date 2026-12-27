import { createContext } from 'react';
import { AccentName, AppSettings, CurrencyCode, Language, ProjectorTheme, SoundSettings } from '../../shared/types';
import type { ProjectorDesign } from './projectorDesign';
import { TranslationKey } from './translations';

export interface SettingsContextValue extends Omit<AppSettings, 'projector'> {
    projector: ProjectorTheme; // complete, in the colours of the app where the operator chose none
    projectorDesign: ProjectorDesign; // only what they chose
    t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
    // Picks the text for one or for several: in French, 0 counts as one.
    tn: (n: number, one: TranslationKey, other: TranslationKey) => string;
    // In the currency of the settings, unless the tournament has its own.
    formatMoney: (amount: number, currency?: string) => string;
    formatNumber: (n: number) => string;
    formatDuration: (seconds: number) => string;
    setLanguage: (language: Language) => Promise<void>;
    setAccentColor: (accent: AccentName) => Promise<void>;
    setCurrency: (currency: CurrencyCode) => Promise<void>;
    // These change a part. It counts at once and is undone if it cannot be saved.
    // Undefined takes back a choice.
    updateProjectorTheme: (patch: ProjectorDesign) => Promise<void>;
    updateSound: (patch: Partial<SoundSettings>) => Promise<void>;
}

export const SettingsContext = createContext<SettingsContextValue | null>(null);
