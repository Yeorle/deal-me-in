import type { TournamentState } from '../../shared/types';
import { useSettings } from '../i18n/useSettings';
import { countPurchases } from '../utils/purchases';

// What a player bought, in words: "2 rebuys, 1 add-on", or nothing.
export function usePurchases(state: TournamentState) {
    const { tn } = useSettings();
    return (playerId: number) => {
        const { rebuy, addOn } = countPurchases(state, playerId);
        return [
            rebuy > 0 && tn(rebuy, 'offers.rebuyCount', 'offers.rebuysCount'),
            addOn > 0 && tn(addOn, 'offers.addOnCount', 'offers.addOnsCount'),
        ]
            .filter(Boolean)
            .join(', ');
    };
}
