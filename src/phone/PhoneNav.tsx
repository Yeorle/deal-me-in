import React from 'react';
import { useSettings } from '../i18n/useSettings';

export type PhoneTab = 'clock' | 'players';

const ICONS: Record<PhoneTab, string> = {
    clock: 'M8 14A5.5 5.5 0 1 0 8 3a5.5 5.5 0 0 0 0 11zM8 5.8v2.8l1.8 1.4M6.3 1.2h3.4',
    players:
        'M6 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM1.5 13.5c0-2.5 2-4 4.5-4s4.5 1.5 4.5 4M10.5 2.8a2.4 2.4 0 0 1 0 4.5M12.3 9.9c1.4.6 2.2 1.9 2.2 3.6',
};

interface PhoneNavProps {
    tab: PhoneTab;
    onChange: (tab: PhoneTab) => void;
    waiting: number; // players without a seat, who stop everything
}

// At the bottom, where the thumb is.
const PhoneNav: React.FC<PhoneNavProps> = ({ tab, onChange, waiting }) => {
    const { t, tn } = useSettings();
    const labels = { clock: t('phone.clock'), players: t('nav.players') };
    return (
        <nav className="relative grid shrink-0 grid-cols-2 gap-2 bg-surface px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-8px_24px_-10px_rgb(24_27_33/0.35)]">
            {(['clock', 'players'] as const).map((name) => (
                <button
                    key={name}
                    type="button"
                    aria-current={name === tab ? 'page' : undefined}
                    onClick={() => onChange(name)}
                    className={`flex min-h-[52px] items-center justify-center gap-2.5 rounded-lg font-bold ${
                        name === tab ? 'bg-accent-100 text-accent-700' : 'text-ink-muted'
                    }`}
                >
                    <svg
                        aria-hidden
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-[22px] w-[22px]"
                    >
                        <path d={ICONS[name]} />
                    </svg>
                    {labels[name]}
                    {name === 'players' && waiting > 0 && (
                        <span className="min-w-6 rounded-full bg-danger px-1.5 text-center text-sm text-white tabular">
                            <span aria-hidden>{waiting}</span>
                            <span className="sr-only">
                                {tn(waiting, 'manage.playerNeedsSeat', 'manage.playersNeedSeats')}
                            </span>
                        </span>
                    )}
                </button>
            ))}
        </nav>
    );
};

export default PhoneNav;
