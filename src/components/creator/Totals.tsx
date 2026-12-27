import React from 'react';

interface TotalsProps {
    rows: { label: string; value: string; isTooHigh?: boolean }[];
    className?: string; // for its place in the layout
}

// Two figures that belong together, one above the other, so that they are easy to compare.
const Totals: React.FC<TotalsProps> = ({ rows, className = 'mt-4' }) => (
    <dl className={`divide-y divide-line rounded bg-surface-raised px-4 ${className}`}>
        {rows.map(({ label, value, isTooHigh }) => (
            <div key={label} className="flex items-baseline justify-between gap-3 py-2.5">
                <dt className="text-xs text-ink-muted">{label}</dt>
                <dd className={`text-base font-semibold tabular ${isTooHigh ? 'text-danger' : ''}`}>{value}</dd>
            </div>
        ))}
    </dl>
);

export default Totals;
