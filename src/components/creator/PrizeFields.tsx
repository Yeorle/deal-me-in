import React from 'react';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import MoneyInput from '../../ui/MoneyInput';
import { placeLabel } from '../../utils/place';
import { addPrize, amountOf, type PrizeRow } from './tournamentForm';

interface PrizeFieldsProps {
    prizes: PrizeRow[];
    onChange: (prizes: PrizeRow[]) => void;
}

const PrizeFields: React.FC<PrizeFieldsProps> = ({ prizes, onChange }) => {
    const { t, formatCurrency } = useSettings();
    const total = prizes.reduce((sum, prize) => sum + amountOf(prize.amount), 0);
    return (
        <section>
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <h3 className="text-micro uppercase text-ink-muted">{t('creator.prizeDistribution')}</h3>
                <span className="text-xs text-ink-muted tabular">
                    {t('creator.total')}: {formatCurrency(total)}
                </span>
            </div>
            <div className="divide-y divide-line rounded border border-line bg-surface-raised">
                {prizes.map((prize, i) => {
                    const place = placeLabel(i + 1, t);
                    return (
                        <div key={prize.key} className="flex items-center gap-3 p-3">
                            <span className="w-10 text-sm text-ink-muted tabular">{place}</span>
                            <div className="flex-1">
                                <MoneyInput
                                    label={`${t('finalize.colPrize')}: ${place}`}
                                    value={prize.amount}
                                    onChange={(amount) =>
                                        onChange(prizes.map((p) => (p === prize ? { ...p, amount } : p)))
                                    }
                                />
                            </div>
                            <Button
                                size="sm"
                                variant="quiet"
                                aria-label={`${t('creator.remove')}: ${place}`}
                                disabled={prizes.length === 1}
                                onClick={() => onChange(prizes.filter((p) => p !== prize))}
                            >
                                {t('creator.remove')}
                            </Button>
                        </div>
                    );
                })}
                <div className="p-2">
                    <Button size="sm" variant="quiet" onClick={() => onChange(addPrize(prizes))}>
                        {t('creator.addPrizePosition')}
                    </Button>
                </div>
            </div>
        </section>
    );
};

export default PrizeFields;
