import { createContext } from 'react';
import { AccentName, AppSettings, CurrencyCode, Language, ProjectorTheme } from '../../shared/types';
import { TranslationKey } from './translations';

export interface SettingsContextValue extends AppSettings {
    t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
    formatCurrency: (amount: number) => string;
    setLanguage: (language: Language) => Promise<void>;
    setAccentColor: (accent: AccentName) => Promise<void>;
    setCurrency: (currency: CurrencyCode) => Promise<void>;
    // Changes part of the design. It shows at once and is undone if it cannot be saved.
    updateProjectorTheme: (patch: Partial<ProjectorTheme>) => Promise<void>;
}

export const SettingsContext = createContext<SettingsContextValue | null>(null);
