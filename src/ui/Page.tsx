import React from 'react';
import { Link } from 'react-router-dom';

const WIDTHS = { narrow: 'max-w-3xl', medium: 'max-w-5xl', wide: 'max-w-6xl', full: '' };

interface PageProps {
    title?: string;
    width?: keyof typeof WIDTHS;
    back?: { to: string; label: string };
    actions?: React.ReactNode;
    children: React.ReactNode;
}

// The frame of every page in the main window.
const Page: React.FC<PageProps> = ({ title, width = 'wide', back, actions, children }) => (
    <div className={`px-10 py-10 ${WIDTHS[width]}`}>
        {back && (
            <Link to={back.to} className="mb-4 inline-block text-sm text-ink-muted transition-colors hover:text-ink">
                ← {back.label}
            </Link>
        )}
        {title && (
            <div className="mb-8 flex items-center justify-between gap-4">
                <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
                {actions}
            </div>
        )}
        {children}
    </div>
);

export default Page;
