import React from 'react';

const Stat: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
    <div className="rounded border border-line bg-surface p-3">
        <div className="mb-1 text-micro uppercase text-ink-muted">{label}</div>
        <div className="text-sm font-medium text-ink tabular">{children}</div>
    </div>
);

export default Stat;
