import React from 'react';
import type { TranslationKey } from '../../i18n/translations';
import { useSettings } from '../../i18n/useSettings';
import Field from '../../ui/Field';
import MoneyInput from '../../ui/MoneyInput';
import NumberInput from '../../ui/NumberInput';
import Toggle from '../../ui/Toggle';
import { isChipsValid, isLastLevelValid, type OfferForm, type OffersForm } from './offersForm';

interface OffersFieldsProps {
    form: OffersForm;
    onChange: (patch: Partial<OffersForm>) => void;
    // What a rebuy or an add-on costs and brings before the operator changes it.
    suggestion: OfferForm;
    currency?: string; // of a tournament; otherwise the one in the settings
}

const KINDS: { kind: 'rebuy' | 'addOn'; label: TranslationKey; description: TranslationKey }[] = [
    { kind: 'rebuy', label: 'offers.rebuys', description: 'offers.rebuysDesc' },
    { kind: 'addOn', label: 'offers.addOns', description: 'offers.addOnsDesc' },
];

// Until when players can enter, and what they can buy later. The same for a new tournament and
// for one that runs.
const OffersFields: React.FC<OffersFieldsProps> = ({ form, onChange, suggestion, currency }) => {
    const { t } = useSettings();
    return (
        <div className="divide-y divide-line">
            <div className="flex items-center justify-between gap-6 pb-4">
                <Description label="lateEntry.name" description="lateEntry.untilLevelHint" />
                <LastLevel value={form.lastEntryLevel} onChange={(lastEntryLevel) => onChange({ lastEntryLevel })} />
            </div>
            {KINDS.map(({ kind, label, description }) => {
                const offer = form[kind];
                const change = (patch: Partial<OfferForm>) => offer && onChange({ [kind]: { ...offer, ...patch } });
                return (
                    <div key={kind} role="group" aria-label={t(label)} className="py-4 last:pb-0">
                        <div className="flex items-center justify-between gap-6">
                            <Description label={label} description={description} />
                            <Toggle
                                label={t(label)}
                                checked={!!offer}
                                onChange={(isOn) => onChange({ [kind]: isOn ? { ...suggestion } : null })}
                            />
                        </div>
                        {offer && (
                            <div className="mt-3 flex flex-wrap items-end gap-4">
                                <Field label={t('offers.price')} className="min-w-36 flex-1">
                                    {(id) => (
                                        <MoneyInput
                                            // It keeps what is typed: a new suggestion needs a new field.
                                            key={String(suggestion.price)}
                                            id={id}
                                            currency={currency}
                                            value={offer.price}
                                            onChange={(price) => change({ price })}
                                        />
                                    )}
                                </Field>
                                <Field label={t('offers.chips')} className="min-w-36 flex-1">
                                    {(id) => (
                                        <NumberInput
                                            id={id}
                                            min={1}
                                            aria-invalid={!isChipsValid(offer.chips)}
                                            value={offer.chips}
                                            onChange={(chips) => change({ chips })}
                                        />
                                    )}
                                </Field>
                                <LastLevel value={offer.lastLevel} onChange={(lastLevel) => change({ lastLevel })} />
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
};

const Description: React.FC<{ label: TranslationKey; description: TranslationKey }> = ({ label, description }) => {
    const { t } = useSettings();
    return (
        <div>
            <div className="text-sm font-semibold">{t(label)}</div>
            <div className="mt-0.5 text-xs text-ink-muted">{t(description)}</div>
        </div>
    );
};

const LastLevel: React.FC<{ value: number | null; onChange: (value: number | null) => void }> = ({
    value,
    onChange,
}) => {
    const { t } = useSettings();
    return (
        <Field label={t('lateEntry.untilLevel')} className="w-44 shrink-0">
            {(id) => (
                <NumberInput
                    id={id}
                    min={1}
                    placeholder={t('lateEntry.noLimit')}
                    aria-invalid={!isLastLevelValid(value)}
                    value={value}
                    onChange={onChange}
                />
            )}
        </Field>
    );
};

export default OffersFields;
