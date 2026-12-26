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
    <div className={`px-6 py-6 ${WIDTHS[width]}`}>
        {back && (
            <Link to={back.to} className="mb-3 inline-block text-xs font-semibold text-accent-700 hover:underline">
                ← {back.label}
            </Link>
        )}
        {title && (
            <div className="mb-5 flex min-h-11 flex-wrap items-center justify-between gap-4">
                <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
                {actions}
            </div>
        )}
        {children}
    </div>
);

export default Page;
