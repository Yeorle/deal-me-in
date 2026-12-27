import type { Offer, Offers } from '../../../shared/types';
import type { TranslationKey } from '../../i18n/translations';

// Null for a field that is empty, NaN for an amount that cannot be read.
export interface OfferForm {
    price: number | null; // 0 has to be entered: a rebuy must not be free by accident
    chips: number | null;
    lastLevel: number | null; // null: no limit
}

export interface OffersForm {
    lastEntryLevel: number | null; // late registration ends with it; null: no limit
    rebuy: OfferForm | null; // null: not offered
    addOn: OfferForm | null;
}

export const NO_OFFERS: OffersForm = { lastEntryLevel: null, rebuy: null, addOn: null };

// A rebuy costs as much as the entry and brings as many chips, until the operator enters
// something else: then only what still is as it was suggested changes with the suggestion.
export function followSuggestion(form: OffersForm, before: OfferForm, after: OfferForm): OffersForm {
    const follow = (offer: OfferForm | null) =>
        offer && {
            ...offer,
            price: Object.is(offer.price, before.price) ? after.price : offer.price,
            chips: Object.is(offer.chips, before.chips) ? after.chips : offer.chips,
        };
    return { ...form, rebuy: follow(form.rebuy), addOn: follow(form.addOn) };
}

const isWholeAbove0 = (n: number | null) => Number.isInteger(n) && n! > 0;
export const isLastLevelValid = (level: number | null) => level === null || isWholeAbove0(level);
export const isChipsValid = isWholeAbove0;

export function findOffersProblem({ lastEntryLevel, rebuy, addOn }: OffersForm): TranslationKey | null {
    const offers = [rebuy, addOn].filter((offer) => offer !== null);
    if (![lastEntryLevel, ...offers.map((offer) => offer.lastLevel)].every(isLastLevelValid)) {
        return 'creator.invalidLevel';
    }
    if (offers.some((offer) => Number.isNaN(offer.price))) return 'creator.invalidAmount';
    if (offers.some((offer) => offer.price === null)) return 'creator.priceMissing';
    if (!offers.every((offer) => isChipsValid(offer.chips))) return 'creator.invalidChips';
    return null;
}

const toOffer = (form: OfferForm | null): Offer | null =>
    form && { price: form.price!, chips: form.chips!, lastLevel: form.lastLevel };

// Only for a form without problems.
export const toOffers = ({ lastEntryLevel, rebuy, addOn }: OffersForm): Offers => ({
    lastEntryLevel,
    rebuy: toOffer(rebuy),
    addOn: toOffer(addOn),
});
