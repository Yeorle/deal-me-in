import type { PurchaseKind } from '../../shared/types';
import type { Tournament } from './state';

// Sums of what was paid, and of the chips it brought. Computed, never stored.

export const purchasesOf = (t: Tournament, playerId: number, kind: PurchaseKind) =>
    t.purchases.filter((p) => p.playerId === playerId && p.kind === kind);

const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + amount, 0);

// What a player paid on top of the entry fee.
export const extraPaid = (t: Tournament, playerId: number): number =>
    sum(t.purchases.filter((p) => p.playerId === playerId).map((p) => p.price));

export const totalPaid = (t: Tournament): number => t.totalEntries * t.entryFee + sum(t.purchases.map((p) => p.price));

// Everything that is on the tables.
export const totalChips = (t: Tournament): number =>
    t.totalEntries * t.startingChips + sum(t.purchases.map((p) => p.chips));
