import type { Offer, Offers } from '../../../shared/types';
import type { TranslationKey } from '../../i18n/translations';

// Null for a field that is empty, NaN for an amount that cannot be read.
export interface OfferForm {
    price: number | null;
    chips: number | null;
    lastLevel: number | null; // null: no limit
}

export interface OffersForm {
    lastEntryLevel: number | null; // late registration ends with it; null: no limit
    rebuy: OfferForm | null; // null: not offered
    addOn: OfferForm | null;
}

export const NO_OFFERS: OffersForm = { lastEntryLevel: null, rebuy: null, addOn: null };

const isWholeAbove0 = (n: number | null) => Number.isInteger(n) && n! > 0;
export const isLastLevelValid = (level: number | null) => level === null || isWholeAbove0(level);
export const isChipsValid = isWholeAbove0;

export function findOffersProblem({ lastEntryLevel, rebuy, addOn }: OffersForm): TranslationKey | null {
    const offers = [rebuy, addOn].filter((offer) => offer !== null);
    if (![lastEntryLevel, ...offers.map((offer) => offer.lastLevel)].every(isLastLevelValid)) {
        return 'creator.invalidLevel';
    }
    if (offers.some((offer) => Number.isNaN(offer.price))) return 'creator.invalidAmount';
    if (!offers.every((offer) => isChipsValid(offer.chips))) return 'creator.invalidChips';
    return null;
}

const toOffer = (form: OfferForm | null): Offer | null =>
    form && { price: form.price ?? 0, chips: form.chips!, lastLevel: form.lastLevel };

// Only for a form without problems.
export const toOffers = ({ lastEntryLevel, rebuy, addOn }: OffersForm): Offers => ({
    lastEntryLevel,
    rebuy: toOffer(rebuy),
    addOn: toOffer(addOn),
});
