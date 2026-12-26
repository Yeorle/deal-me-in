import React from 'react';
import type { Prize } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import { placeLabel } from '../../utils/place';
import { paidPlaces } from '../../utils/prizes';
import { Label } from './Figure';
import Panel from './Panel';
import { SIDE_WIDTH, size, widthOf } from './size';
import type { PanelColors } from './theme';

// More rows than this would be too small to read across a room.
const MAX_ROWS = 12;

const PADDING = 1.6;

// In multiples of the font size.
const ROW_HEIGHT = 1.4;
const PLACE_SIZE = 0.8;

// What the rest of the column needs, so the rows can share what is left of the height.
const OTHER_HEIGHT = 32;

const PrizeList: React.FC<{ prizes: Prize[]; currency?: string; colors: PanelColors }> = ({
    prizes,
    currency,
    colors,
}) => {
    const { t, tn, formatMoney } = useSettings();
    const paid = paidPlaces(prizes);
    const hidden = paid.length > MAX_ROWS ? paid.length - (MAX_ROWS - 1) : 0;
    const shown = paid.slice(0, paid.length - hidden).map(({ place, amount }) => ({
        place: placeLabel(place, t),
        amount: formatMoney(amount, currency),
    }));
    const rows = shown.length + (hidden > 0 ? 1 : 0);

    // All in the size that the longest amount needs, such as "6 250,50 CHF".
    const widths = shown.map(({ place, amount }) => PLACE_SIZE * widthOf(place) + 0.4 + widthOf(amount));
    const fontSize = Math.min(2.7, (SIDE_WIDTH - 2 * PADDING) / Math.max(...widths));

    return (
        <Panel colors={colors} className="min-h-0" style={{ padding: size(PADDING) }}>
            <Label>{t('projector.prizes')}</Label>
            {rows === 0 ? (
                <Label fontSize={2.7}>–</Label>
            ) : (
                <div
                    className="tracking-tight"
                    style={{
                        fontSize: `min(${size(fontSize)}, (100cqh - ${size(OTHER_HEIGHT)}) / ${rows * ROW_HEIGHT})`,
                        lineHeight: ROW_HEIGHT,
                        marginTop: size(0.4),
                    }}
                >
                    {shown.map(({ place, amount }) => (
                        <div key={place} className="flex items-baseline justify-between whitespace-nowrap">
                            <span
                                className="font-medium text-[color:var(--proj-soft)]"
                                style={{ fontSize: `${PLACE_SIZE}em` }}
                            >
                                {place}
                            </span>
                            <span>{amount}</span>
                        </div>
                    ))}
                    {hidden > 0 && (
                        <div className="font-medium text-[color:var(--proj-soft)]">
                            <span style={{ fontSize: `${PLACE_SIZE}em` }}>
                                {tn(hidden, 'projector.morePrize', 'projector.morePrizes')}
                            </span>
                        </div>
                    )}
                </div>
            )}
        </Panel>
    );
};

export default PrizeList;
