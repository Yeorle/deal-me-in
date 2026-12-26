import React from 'react';
import { useSettings } from '../i18n/useSettings';

interface EarningsProps {
    amount: number;
    currency?: string;
    // On a dark panel, where red and green cannot be read. The sign says the same.
    isPlain?: boolean;
}

// What a player won or lost. The colours do not follow the accent colour, which can be
// reddish.
const Earnings: React.FC<EarningsProps> = ({ amount, currency, isPlain }) => {
    const { formatMoney } = useSettings();
    const cents = Math.round(amount * 100); // 0.1 + 0.2 - 0.3 is not a profit
    const color = isPlain ? '' : cents > 0 ? 'text-success' : cents < 0 ? 'text-danger' : 'text-ink-muted';
    return (
        <span className={`whitespace-nowrap font-medium tabular ${color}`}>
            {cents > 0 && '+'}
            {formatMoney(cents / 100, currency)}
        </span>
    );
};

export default Earnings;
