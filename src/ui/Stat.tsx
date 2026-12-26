import React from 'react';

const Stat: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
    <div className="rounded-lg bg-surface px-4 py-3 shadow-card">
        <div className="text-xs text-ink-muted">{label}</div>
        <div className="text-lg font-semibold text-ink tabular">{children}</div>
    </div>
);

export default Stat;
