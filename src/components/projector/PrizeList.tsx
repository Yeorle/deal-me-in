import React from 'react';
import type { Prize } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import { formatCurrencyWith } from '../../utils/format';
import { placeLabel } from '../../utils/place';
import { paidPlaces } from '../../utils/prizes';
import { size } from './size';

// More rows than this would be too small to read across a room.
const MAX_ROWS = 10;

const PrizeList: React.FC<{ prizes: Prize[]; currency?: string }> = ({ prizes, currency }) => {
    const { t, language, currency: settingsCurrency } = useSettings();
    const paid = paidPlaces(prizes);
    const hidden = Math.max(0, paid.length - MAX_ROWS);
    const rows = paid.length - hidden + (hidden > 0 ? 1 : 0);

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
                maxWidth: size(14),
                // The rows share the height that is left under the heading.
                fontSize: `min(${size(2.25)}, ${(20 / rows).toFixed(2)}vh)`,
                rowGap: '0.3em',
            }}
        >
            {paid.slice(0, MAX_ROWS).map((prize) => (
                <div key={prize.place} className="flex items-baseline justify-between gap-3 tabular">
                    <span className="text-[0.8em] text-[color:var(--proj-ink-muted)]">
                        {placeLabel(prize.place, t)}
                    </span>
                    <span>{formatCurrencyWith(prize.amount, currency ?? settingsCurrency, language)}</span>
                </div>
            ))}
            {hidden > 0 && (
                <div className="text-[0.8em] text-[color:var(--proj-ink-muted)]">
                    {t('projector.morePrizes', { n: hidden })}
                </div>
            )}
        </div>
    );
};

export default PrizeList;
