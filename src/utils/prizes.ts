import type { Prize } from '../../shared/types';

// The places that win something, first place first. Places can be missing in between.
export const paidPlaces = (prizes: Prize[]): Prize[] =>
    prizes.filter((prize) => prize.amount > 0).toSorted((a, b) => a.place - b.place);
