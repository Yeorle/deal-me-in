import React from 'react';

interface SectionTitleProps {
    // Shown at the right, such as a count.
    aside?: React.ReactNode;
    className?: string; // for its place in the layout
    children: React.ReactNode;
}

const SectionTitle: React.FC<SectionTitleProps> = ({ aside, className = 'mb-2.5', children }) => (
    <div className={`flex items-baseline justify-between gap-3 ${className}`}>
        <h3 className="text-base font-bold">{children}</h3>
        {aside && <span className="text-xs text-ink-muted tabular">{aside}</span>}
    </div>
);

export default SectionTitle;
