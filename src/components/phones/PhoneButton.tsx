import React, { useState } from 'react';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import PhoneDialog from './PhoneDialog';
import { usePhoneRemote } from './usePhoneRemote';

// Opens the dialog for controlling the tournament from a phone, and says how many do.
const PhoneButton: React.FC = () => {
    const { t } = useSettings();
    const remote = usePhoneRemote();
    const [isOpen, setIsOpen] = useState(false);
    const connected = remote?.phones.filter((phone) => phone.isConnected).length ?? 0;
    const label = connected > 0 ? `${t('phones.title')} (${t('phones.count', { n: connected })})` : t('phones.title');
    return (
        <>
            <Button
                size="icon"
                variant="quiet"
                className="relative -mr-2" // icons need no gap between them
                aria-label={label}
                title={label}
                onClick={() => setIsOpen(true)}
            >
                <svg
                    aria-hidden
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="mx-auto h-5 w-5"
                >
                    <path d="M8 2.5h8A1.5 1.5 0 0 1 17.5 4v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5zM11 18.2h2" />
                </svg>
                {connected > 0 && (
                    <span
                        aria-hidden
                        className="absolute right-0.5 top-0.5 min-w-[18px] rounded-full bg-accent px-1 text-center text-[11px] font-bold leading-[18px] text-white tabular"
                    >
                        {connected}
                    </span>
                )}
            </Button>
            {isOpen && <PhoneDialog remote={remote} onClose={() => setIsOpen(false)} />}
        </>
    );
};

export default PhoneButton;
