import React, { useEffect, useId, useState } from 'react';
import type { PhoneRemoteState } from '../../../shared/types';
import { useAction } from '../../hooks/useAction';
import type { TranslationKey } from '../../i18n/translations';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import { inputClass } from '../../ui/inputClass';
import Modal from '../../ui/Modal';
import Notice from '../../ui/Notice';
import SectionTitle from '../../ui/SectionTitle';
import QrCode from './QrCode';

// What stops a phone is different on each system.
function firewallHelp(): TranslationKey {
    if (navigator.userAgent.includes('Windows')) return 'phones.helpWindows';
    return navigator.userAgent.includes('Mac') ? 'phones.helpMac' : 'phones.helpLinux';
}

interface PhoneDialogProps {
    remote: PhoneRemoteState | null;
    onClose: () => void;
}

// The code works while this is open. Phones that have scanned it stay connected afterwards.
const PhoneDialog: React.FC<PhoneDialogProps> = ({ remote, onClose }) => {
    const { t } = useSettings();
    const { error, run } = useAction();
    const selectId = useId();
    const [chosen, setChosen] = useState<string | null>(null);

    useEffect(() => {
        void run(() => window.api.showPhoneCode());
        return () => {
            window.api.hidePhoneCode().catch((e) => console.error('Failed to take back the code', e));
        };
    }, [run]);

    const { port = null, addresses = [], code = null, phones = [] } = remote ?? {};
    // The one that was chosen can disappear, for example with another Wi-Fi.
    const address = addresses.find((a) => a.address === chosen)?.address ?? addresses[0]?.address;
    const host = `${address}:${port}`;

    return (
        <Modal
            title={t('phones.title')}
            subtitle={t('phones.subtitle')}
            size="md"
            onEscape={onClose}
            error={error}
            footer={
                <>
                    {phones.length > 0 && (
                        <Button
                            variant="quietDanger"
                            className="mr-auto"
                            onClick={async () => {
                                if (await run(() => window.api.stopPhoneRemote())) onClose();
                            }}
                        >
                            {t('phones.stop')}
                        </Button>
                    )}
                    <Button variant="primary" onClick={onClose}>
                        {t('common.close')}
                    </Button>
                </>
            }
        >
            {port !== null && !address ? (
                <Notice>{t('phones.noNetwork')}</Notice>
            ) : (
                <div className="grid grid-cols-[15rem_minmax(0,1fr)] gap-7 pt-1">
                    <div>
                        <div className="aspect-square">
                            {code && address && (
                                <QrCode text={`http://${host}/#${code}`} label={t('phones.code', { address: host })} />
                            )}
                        </div>
                        <p className="mt-3 text-xs text-ink-muted">{t('phones.codeHint')}</p>
                        {addresses.length > 1 && (
                            <div className="mt-3">
                                <label htmlFor={selectId} className="mb-1 block text-xs font-semibold">
                                    {t('phones.network')}
                                </label>
                                <select
                                    id={selectId}
                                    className={`${inputClass} w-full`}
                                    value={address}
                                    onChange={(e) => setChosen(e.target.value)}
                                >
                                    {addresses.map(({ address, network }) => (
                                        <option key={address} value={address}>
                                            {address} ({network})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>
                    <div className="space-y-6">
                        <section>
                            <SectionTitle>{t('phones.list')}</SectionTitle>
                            {/* Also read aloud when a phone has scanned the code. */}
                            <div role="status">
                                {phones.length === 0 && <p className="text-sm text-ink-muted">{t('phones.none')}</p>}
                                <ul className="divide-y divide-line">
                                    {phones.map(({ id, name, isConnected }) => (
                                        <li key={id} className="flex min-h-14 items-center justify-between gap-3">
                                            <span>
                                                <span className="block text-sm font-semibold">{name}</span>
                                                <span className="block text-xs text-ink-muted">
                                                    {t(isConnected ? 'phones.connected' : 'phones.away')}
                                                </span>
                                            </span>
                                            <Button
                                                size="sm"
                                                variant="quietDanger"
                                                aria-label={`${t('phones.disconnect')}: ${name}`}
                                                onClick={() => run(() => window.api.disconnectPhone(id))}
                                            >
                                                {t('phones.disconnect')}
                                            </Button>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </section>
                        <section className="space-y-2 rounded-lg bg-surface-raised px-4 py-3 text-xs text-ink-soft">
                            <h3 className="font-bold text-ink">{t('phones.helpTitle')}</h3>
                            <p>{t(firewallHelp(), { port: port ?? '' })}</p>
                            <p>{t('phones.helpNetwork')}</p>
                        </section>
                    </div>
                </div>
            )}
        </Modal>
    );
};

export default PhoneDialog;
