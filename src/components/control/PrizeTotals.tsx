import React from 'react';
import type { Prize, Purchase, PurchaseKind, TournamentState } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Totals from '../creator/Totals';

// What the players paid, next to what they can win.
const PrizeTotals: React.FC<{
    state: TournamentState;
    prizes: Prize[];
    hasDetails?: boolean; // with a line for each thing they paid for
}> = ({ state, prizes, hasDetails }) => {
    const { t, tn, formatMoney } = useSettings();
    const total = prizes.reduce((sum, prize) => sum + prize.amount, 0);
    const left = Math.round((state.totalPaid - total) * 100) / 100;
    const money = (amount: number) => formatMoney(amount, state.currency);
    const bought = (kind: PurchaseKind) => state.purchases.filter((purchase) => purchase.kind === kind);
    const rebuys = bought('rebuy');
    const addOns = bought('addOn');
    const cost = (purchases: Purchase[]) => money(purchases.reduce((sum, { price }) => sum + price, 0));
    const details = [
        {
            label: tn(state.totalEntries, 'offers.entry', 'offers.entries'),
            value: money(state.totalEntries * (state.entryFee ?? 0)),
        },
        ...(rebuys.length > 0
            ? [{ label: tn(rebuys.length, 'offers.rebuyCount', 'offers.rebuysCount'), value: cost(rebuys) }]
            : []),
        ...(addOns.length > 0
            ? [{ label: tn(addOns.length, 'offers.addOnCount', 'offers.addOnsCount'), value: cost(addOns) }]
            : []),
    ];
    return (
        <Totals
            className=""
            rows={[
                ...(hasDetails && state.purchases.length > 0 ? details : []),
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
