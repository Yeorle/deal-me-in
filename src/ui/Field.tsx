import React, { useId } from 'react';

interface FieldProps {
    label: string;
    // Shown at the right of the label, such as a running total.
    aside?: React.ReactNode;
    required?: boolean;
    className?: string;
    // Pass the id to the input, so that the label names it.
    children: (id: string) => React.ReactNode;
}

const Field: React.FC<FieldProps> = ({ label, aside, required, className, children }) => {
    const id = useId();
    return (
        <div className={className}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <label htmlFor={id} className="text-micro uppercase text-ink-muted">
                    {label} {required && <span className="text-danger">*</span>}
                </label>
                {aside}
            </div>
            {children(id)}
        </div>
    );
};

export default Field;
