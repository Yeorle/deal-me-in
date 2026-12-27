import type { Offers, PurchaseKind } from '../../shared/types';
import { purchasesOf } from './money';
import { bringBack, forgetElimination } from './standings';
import { everyone, type Tournament } from './state';

// Rebuys and add-ons. Every one is written down with what it cost and brought at that moment,
// so a price that is changed later does not change what was paid.

export function changeOffers(t: Tournament, { rebuy, addOn, lastEntryLevel }: Offers) {
    t.rebuy = rebuy;
    t.addOn = addOn;
    t.lastEntryLevel = lastEntryLevel;
}

// Returns false if it is not possible: nobody offers it, or they had their add-on. Whether it is
// too late is for the operator to decide.
export function buy(t: Tournament, playerId: number, kind: PurchaseKind): boolean {
    const offer = t[kind];
    if (!offer || !everyone(t).some((p) => p.id === playerId)) return false;
    const isOut = t.bustedPlayers.some((p) => p.id === playerId);
    if (kind === 'addOn' && (isOut || purchasesOf(t, playerId, 'addOn').length > 0)) return false;

    if (kind === 'rebuy') {
        // Really back, so their next elimination is a new one. That also counts for someone who
        // was brought back before and still waits for a seat.
        bringBack(t, playerId);
        forgetElimination(t, playerId);
    }
    t.purchases.push({ playerId, kind, price: offer.price, chips: offer.chips });
    return true;
}

// Takes back the player's last rebuy or add-on that was recorded by mistake. Where they are in
// the tournament stays as it is. Returns false if there is none.
export function removePurchase(t: Tournament, playerId: number, kind: PurchaseKind): boolean {
    const last = purchasesOf(t, playerId, kind).at(-1);
    if (!last) return false;
    t.purchases = t.purchases.filter((p) => p !== last);
    return true;
}
