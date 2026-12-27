import React, { useState } from 'react';
import { useSettings } from '../i18n/useSettings';
import { parseAmount } from '../utils/amount';
import { currencySymbol } from '../utils/format';
import { inputClass } from './inputClass';

interface MoneyInputProps {
    id?: string;
    label?: string; // without a Field around it
    // Null when the field is empty, NaN when it holds something that is not an amount.
    value: number | null;
    onChange: (value: number | null) => void;
    currency?: string; // of a tournament; otherwise the one in the settings
}

// A text field: a number field ignores a comma on an English system, so 7,50 became 750.
const MoneyInput: React.FC<MoneyInputProps> = ({ id, label, value, onChange, currency }) => {
    const settings = useSettings();
    const [text, setText] = useState(value === null ? '' : String(value));
    return (
        <div className="relative">
            <input
                id={id}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                aria-label={label}
                aria-invalid={Number.isNaN(value)}
                placeholder="0"
                className={`${inputClass} pr-12 tabular`}
                value={text}
                onChange={(e) => {
                    setText(e.target.value);
                    onChange(parseAmount(e.target.value));
                }}
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted">
                {currencySymbol(currency ?? settings.currency, settings.language)}
            </span>
        </div>
    );
};

export default MoneyInput;
