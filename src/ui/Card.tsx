import React from 'react';

interface CardProps {
    title: string;
    description?: string;
    // Shown at the right of the title, such as a switch.
    control?: React.ReactNode;
    children?: React.ReactNode;
}

const Card: React.FC<CardProps> = ({ title, description, control, children }) => (
    <section className="mb-5 rounded border border-line bg-surface p-5">
        <div className="flex items-start justify-between gap-4">
            <div>
                <h3 className="text-sm font-medium text-ink">{title}</h3>
                {description && <p className="mt-1 text-xs text-ink-muted">{description}</p>}
            </div>
            {control}
        </div>
        {children && <div className="mt-4">{children}</div>}
    </section>
);

export default Card;
