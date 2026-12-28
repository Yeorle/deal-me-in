import React, { useEffect, useState, useSyncExternalStore } from 'react';
import SeatMovePopup from '../components/control/SeatMovePopup';
import { useTournamentState } from '../hooks/useTournamentState';
import { useSettings } from '../i18n/useSettings';
import Button from '../ui/Button';
import ErrorBanner from '../ui/ErrorBanner';
import type { Connection } from './connection';
import PhoneClock from './PhoneClock';
import PhoneClockBar from './PhoneClockBar';
import PhoneMessage from './PhoneMessage';
import PhoneNav, { type PhoneTab } from './PhoneNav';
import PhonePlayers from './PhonePlayers';

const PhoneApp: React.FC<{ connection: Connection }> = ({ connection }) => {
    const [tab, setTab] = useState<PhoneTab>('clock'); // kept while the connection is lost
    const { t } = useSettings();
    const status = useSyncExternalStore(connection.subscribe, () => connection.status);
    const isUnsure = useSyncExternalStore(connection.subscribe, () => connection.isUnsure);

    if (status === 'refused') {
        return (
            <PhoneMessage title={t('phone.scanTitle')} text={t('phone.scanText')}>
                {connection.canRetry && <Button onClick={() => connection.retryNow()}>{t('common.retry')}</Button>}
            </PhoneMessage>
        );
    }
    // Nothing of the tournament: the time and the seats could be wrong by now.
    if (status === 'connecting') return <NotConnected />;
    return (
        <Remote tab={tab} onTabChange={setTab}>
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

interface RemoteProps {
    tab: PhoneTab;
    onTabChange: (tab: PhoneTab) => void;
    children: React.ReactNode; // messages about the connection
}

const Remote: React.FC<RemoteProps> = ({ tab, onTabChange, children }) => {
    const { t } = useSettings();
    const { state } = useTournamentState();
    if (!state) return null; // it is there already
    if (!state.isActive) {
        return <PhoneMessage title={t('controlPanel.noTournamentRunning')} text={t('phone.noTournamentText')} />;
    }
    const messages = (
        <>
            {children}
            <ErrorBanner message={state.saveFailed ? t('controlPanel.saveFailed') : null} />
        </>
    );
    return (
        // Another tournament starts with nothing selected and no old message.
        <div key={state.id} className="flex h-dvh touch-manipulation flex-col font-sans text-base text-ink">
            {tab === 'clock' ? (
                <PhoneClock state={state}>{messages}</PhoneClock>
            ) : (
                <>
                    <PhoneClockBar state={state} />
                    <PhonePlayers state={state}>{messages}</PhonePlayers>
                </>
            )}
            <PhoneNav tab={tab} onChange={onTabChange} waiting={state.unassignedPlayers.length} />
            <SeatMovePopup />
        </div>
    );
};

export default PhoneApp;
