import React, { useRef } from 'react';
import { useFocusRescue } from '../../hooks/useFocusRescue';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import MoneyInput from '../../ui/MoneyInput';
import { placeLabel } from '../../utils/place';
import { addPrize, type PrizeRow } from './tournamentForm';

interface PrizeFieldsProps {
    prizes: PrizeRow[];
    onChange: (prizes: PrizeRow[]) => void;
    currency?: string; // of a tournament; otherwise the one in the settings
}

const PrizeFields: React.FC<PrizeFieldsProps> = ({ prizes, onChange, currency }) => {
    const { t } = useSettings();
    const addButton = useRef<HTMLButtonElement>(null);
    const rescueFocus = useFocusRescue(addButton);
    return (
        <div>
            <h4 className="mb-1.5 text-xs font-medium text-ink-muted">{t('creator.prizeDistribution')}</h4>
            <div className="space-y-2">
                {prizes.map((prize, i) => {
                    const place = placeLabel(i + 1, t);
                    return (
                        <div key={prize.key} className="flex items-center gap-2">
                            <span className="w-10 shrink-0 text-sm font-semibold tabular">{place}</span>
                            <div className="flex-1">
                                <MoneyInput
                                    label={`${t('finalize.colPrize')}: ${place}`}
                                    currency={currency}
                                    value={prize.amount}
                                    onChange={(amount) =>
                                        onChange(prizes.map((p) => (p === prize ? { ...p, amount } : p)))
                                    }
                                />
                            </div>
                            {prizes.length > 1 && (
                                <Button
                                    size="sm"
                                    variant="quiet"
                                    className="-mr-3"
                                    aria-label={`${t('creator.remove')}: ${place}`}
                                    onClick={() => {
                                        onChange(prizes.filter((p) => p !== prize));
                                        rescueFocus();
                                    }}
                                >
                                    {t('creator.remove')}
                                </Button>
                            )}
                        </div>
                    );
                })}
            </div>
            <Button ref={addButton} size="sm" className="mt-3" onClick={() => onChange(addPrize(prizes))}>
                {t('creator.addPrizePosition')}
            </Button>
        </div>
    );
};

export default PrizeFields;
