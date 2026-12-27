import React, { useId } from 'react';
import type { AccentName, CurrencyCode, Language } from '../../shared/types';
import { useAction } from '../hooks/useAction';
import { accentPalettes } from '../i18n/accents';
import { MIN_VOLUME } from '../i18n/defaults';
import { useSettings } from '../i18n/useSettings';
import Button from '../ui/Button';
import Card from '../ui/Card';
import Choice from '../ui/Choice';
import ErrorBanner from '../ui/ErrorBanner';
import Page from '../ui/Page';
import Toggle from '../ui/Toggle';
import { playSound } from '../utils/sounds';
import BackupCard from './BackupCard';

const Settings: React.FC = () => {
    const { t, language, accentColor, currency, sound, setLanguage, setAccentColor, setCurrency, updateSound } =
        useSettings();
    const volumeId = useId();
    const { error, run, clearError } = useAction();

    const languages: { value: Language; label: string }[] = [
        { value: 'en', label: t('settings.languageEnglish') },
        { value: 'fr', label: t('settings.languageFrench') },
    ];
    const accents: { value: AccentName; label: string }[] = [
        { value: 'slate', label: t('settings.accentSlate') },
        { value: 'pine', label: t('settings.accentPine') },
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
            <Card
                title={t('settings.sound')}
                description={t('settings.soundDesc')}
                control={
                    <Toggle
                        label={t('settings.sound')}
                        checked={!sound.isMuted}
                        onChange={(isOn) => void run(() => updateSound({ isMuted: !isOn }))}
                    />
                }
            >
                {!sound.isMuted && (
                    <div className="flex flex-wrap items-end gap-6">
                        <div className="min-w-[12rem] flex-1">
                            <label htmlFor={volumeId} className="mb-1.5 block text-xs text-ink-muted">
                                {t('settings.soundVolume', { n: sound.volume })}
                            </label>
                            <input
                                id={volumeId}
                                type="range"
                                min={MIN_VOLUME}
                                max={100}
                                step={5}
                                value={sound.volume}
                                onChange={(e) => void run(() => updateSound({ volume: Number(e.target.value) }))}
                                className="w-full cursor-pointer accent-accent"
                            />
                        </div>
                        <Button onClick={() => void run(() => playSound('level-start'))}>
                            {t('settings.soundTest')}
                        </Button>
                    </div>
                )}
            </Card>
            <BackupCard />
        </Page>
    );
};

export default Settings;
