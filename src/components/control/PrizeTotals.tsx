import React from 'react';
import type { Prize, TournamentState } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Totals from '../creator/Totals';

// What the players paid, next to what they can win.
const PrizeTotals: React.FC<{ state: TournamentState; prizes: Prize[] }> = ({ state, prizes }) => {
    const { t, formatMoney } = useSettings();
    const total = prizes.reduce((sum, prize) => sum + prize.amount, 0);
    const left = Math.round((state.totalPaid - total) * 100) / 100;
    const money = (amount: number) => formatMoney(amount, state.currency);
    return (
        <Totals
            className=""
            rows={[
                { label: t('prizes.paidIn'), value: money(state.totalPaid) },
                { label: t('creator.prizesTotal'), value: money(total) },
                left < 0
                    ? { label: t('prizes.missing'), value: money(-left), isTooHigh: true }
                    : { label: t('prizes.left'), value: money(left) },
            ]}
        />
    );
};

export default PrizeTotals;
