import type { PurchaseKind, TournamentState } from '../../shared/types';

// How many rebuys and add-ons a player has bought.
export function countPurchases(state: Pick<TournamentState, 'purchases'>, playerId: number) {
    const count = (kind: PurchaseKind) =>
        state.purchases.filter((purchase) => purchase.playerId === playerId && purchase.kind === kind).length;
    return { rebuy: count('rebuy'), addOn: count('addOn') };
}
