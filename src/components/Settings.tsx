import React from 'react';
import type { AccentName, CurrencyCode, Language } from '../../shared/types';
import { useAction } from '../hooks/useAction';
import { accentPalettes } from '../i18n/accents';
import { useSettings } from '../i18n/useSettings';
import Card from '../ui/Card';
import Choice from '../ui/Choice';
import ErrorBanner from '../ui/ErrorBanner';
import Page from '../ui/Page';
import BackupCard from './BackupCard';

const Settings: React.FC = () => {
    const { t, language, accentColor, currency, setLanguage, setAccentColor, setCurrency } = useSettings();
    const { error, run, clearError } = useAction();

    const languages: { value: Language; label: string }[] = [
        { value: 'en', label: t('settings.languageEnglish') },
        { value: 'fr', label: t('settings.languageFrench') },
    ];
    const accents: { value: AccentName; label: string }[] = [
        { value: 'moss', label: t('settings.accentMoss') },
        { value: 'slate', label: t('settings.accentSlate') },
        { value: 'terracotta', label: t('settings.accentTerracotta') },
        { value: 'plum', label: t('settings.accentPlum') },
        { value: 'charcoal', label: t('settings.accentCharcoal') },
    ];
    const currencies: { value: CurrencyCode; label: string }[] = [
        { value: 'EUR', label: t('settings.currencyEUR') },
        { value: 'USD', label: t('settings.currencyUSD') },
        { value: 'GBP', label: t('settings.currencyGBP') },
        { value: 'CHF', label: t('settings.currencyCHF') },
    ];

    return (
        <Page title={t('settings.title')} width="narrow">
            <ErrorBanner message={error} onDismiss={clearError} />
            <Card title={t('settings.language')} description={t('settings.languageDesc')}>
                <Choice
                    label={t('settings.language')}
                    options={languages}
                    value={language}
                    onChange={(value) => void run(() => setLanguage(value))}
                />
            </Card>
            <Card title={t('settings.accentColor')} description={t('settings.accentColorDesc')}>
                <Choice
                    label={t('settings.accentColor')}
                    options={accents.map((a) => ({ ...a, color: accentPalettes[a.value][500] }))}
                    value={accentColor}
                    onChange={(value) => void run(() => setAccentColor(value))}
                />
            </Card>
            <Card title={t('settings.currency')} description={t('settings.currencyDesc')}>
                <Choice
                    label={t('settings.currency')}
                    options={currencies}
                    value={currency}
                    onChange={(value) => void run(() => setCurrency(value))}
                />
            </Card>
            <BackupCard />
        </Page>
    );
};

export default Settings;
