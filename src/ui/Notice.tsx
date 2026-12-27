import React from 'react';

// Something to know before going on. For what went wrong, see ErrorBanner.
const Notice: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <p role="note" className="rounded bg-accent-100 px-4 py-3 text-sm text-ink ring-1 ring-inset ring-accent-200">
        {children}
    </p>
);

export default Notice;
