import React from 'react';
import type { Prize } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import { placeLabel } from '../../utils/place';
import { paidPlaces } from '../../utils/prizes';
import { size } from './size';

// More rows than this would be too small to read across a room.
const MAX_ROWS = 10;

// Widths in multiples of --u: how wide the list usually is, and how much the column has.
const USUAL_WIDTH = 14;
const MAX_WIDTH = 17;

const PrizeList: React.FC<{ prizes: Prize[]; currency?: string }> = ({ prizes, currency }) => {
    const { t, tn, formatMoney } = useSettings();
    const paid = paidPlaces(prizes);
    const hidden = Math.max(0, paid.length - MAX_ROWS);
    const rows = paid.length - hidden + (hidden > 0 ? 1 : 0);

    const amounts = paid.map((prize) => formatMoney(prize.amount, currency));
    // The place and the longest amount, in multiples of the font size: a character is at
    // most 0.65 wide on average. Amounts like "6 250,50 CHF" need a smaller font.
    const textWidth = 2.6 + 0.65 * Math.max(...amounts.map((amount) => amount.length));
    const fontSize = Math.min(2.25, MAX_WIDTH / textWidth);

    if (paid.length === 0) {
        return (
            <div className="text-[color:var(--proj-ink-faint)]" style={{ fontSize: size(2) }}>
                –
            </div>
        );
    }
    return (
        <div
            className="flex w-full flex-col items-stretch leading-tight"
            style={{
                maxWidth: size(Math.max(USUAL_WIDTH, fontSize * textWidth)),
                // The rows share the height that is left under the heading.
                fontSize: `min(${size(fontSize)}, ${(20 / rows).toFixed(2)}vh)`,
                rowGap: '0.3em',
            }}
        >
            {paid.slice(0, MAX_ROWS).map((prize, i) => (
                <div key={prize.place} className="flex items-baseline justify-between gap-3 tabular">
                    <span className="text-[0.8em] text-[color:var(--proj-ink-muted)]">
                        {placeLabel(prize.place, t)}
                    </span>
                    <span className="whitespace-nowrap">{amounts[i]}</span>
                </div>
            ))}
            {hidden > 0 && (
                <div className="text-[0.8em] text-[color:var(--proj-ink-muted)]">
                    {tn(hidden, 'projector.morePrize', 'projector.morePrizes')}
                </div>
            )}
        </div>
    );
};

export default PrizeList;
