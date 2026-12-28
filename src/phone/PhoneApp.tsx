import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { useTournamentState } from '../hooks/useTournamentState';
import { useSettings } from '../i18n/useSettings';
import Button from '../ui/Button';
import ErrorBanner from '../ui/ErrorBanner';
import type { Connection } from './connection';
import PhoneClock from './PhoneClock';
import PhoneMessage from './PhoneMessage';

const PhoneApp: React.FC<{ connection: Connection }> = ({ connection }) => {
    const { t } = useSettings();
    const status = useSyncExternalStore(connection.subscribe, () => connection.status);
    const isUnsure = useSyncExternalStore(connection.subscribe, () => connection.isUnsure);

    if (status === 'refused') {
        return (
            <PhoneMessage title={t('phone.scanTitle')} text={t('phone.scanText')}>
                <Button onClick={() => connection.retryNow()}>{t('common.retry')}</Button>
            </PhoneMessage>
        );
    }
    // Nothing of the tournament: the time and the seats could be wrong by now.
    if (status === 'connecting') return <NotConnected />;
    return (
        <Remote>
            <ErrorBanner message={isUnsure ? t('phone.unsure') : null} onDismiss={() => connection.forgetUnsure()} />
        </Remote>
    );
};

// After unlocking the phone this takes a moment, which is nothing to worry about.
const PATIENCE_MS = 2000;

const NotConnected: React.FC = () => {
    const { t } = useSettings();
    const [isLong, setIsLong] = useState(false);
    useEffect(() => {
        const timer = setTimeout(() => setIsLong(true), PATIENCE_MS);
        return () => clearTimeout(timer);
    }, []);

    if (!isLong) return <PhoneMessage title={t('phone.connecting')} />;
    return (
        <PhoneMessage title={t('phone.lostTitle')} text={t('phone.lostText')}>
            <p role="status" className="font-semibold">
                {t('phone.retrying')}
            </p>
            <p className="rounded-xl bg-surface px-4 py-3.5 text-left text-sm text-ink-muted shadow-card">
                {t('phone.lostHelp')}
            </p>
        </PhoneMessage>
    );
};

// `children` are messages about the connection.
const Remote: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { t } = useSettings();
    const { state } = useTournamentState();
    if (!state) return null; // it is there already
    if (!state.isActive) {
        return <PhoneMessage title={t('controlPanel.noTournamentRunning')} text={t('phone.noTournamentText')} />;
    }
    return (
        <div className="flex h-dvh touch-manipulation flex-col font-sans text-base text-ink">
            <PhoneClock key={state.id} state={state}>
                {children}
                <ErrorBanner message={state.saveFailed ? t('controlPanel.saveFailed') : null} />
            </PhoneClock>
        </div>
    );
};

export default PhoneApp;
