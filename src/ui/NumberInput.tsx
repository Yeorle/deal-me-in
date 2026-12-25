import React, { useState } from 'react';
import { inputClass } from './inputClass';

interface NumberInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
    // Null when the field is empty, which is not the same as 0.
    value: number | null;
    onChange: (value: number | null) => void;
}

// For whole numbers. For money, see MoneyInput.
const NumberInput: React.FC<NumberInputProps> = ({ value, onChange, className = inputClass, ...props }) => {
    // What is being typed, so that clearing the field does not turn into a 0.
    const [draft, setDraft] = useState<string | null>(null);
    return (
        <input
            type="number"
            {...props}
            className={className}
            value={draft ?? value ?? ''}
            onChange={(e) => {
                setDraft(e.target.value);
                onChange(e.target.value === '' ? null : Number(e.target.value));
            }}
            onBlur={() => setDraft(null)}
            // Scrolling the page with the pointer over the field would change its value.
            onWheel={(e) => e.currentTarget.blur()}
        />
    );
};

export default NumberInput;
