import React from 'react';
import { useSettings } from '../i18n/useSettings';
import { formatCurrencyWith } from '../utils/format';

// What a player won or lost. The colours do not follow the accent colour, which can be
// reddish.
const Earnings: React.FC<{ amount: number; currency: string }> = ({ amount, currency }) => {
    const { language } = useSettings();
    const color = amount > 0 ? 'text-success' : amount < 0 ? 'text-danger' : 'text-ink-muted';
    return (
        <span className={`font-medium tabular ${color}`}>
            {amount > 0 && '+'}
            {formatCurrencyWith(amount, currency, language)}
        </span>
    );
};

export default Earnings;
