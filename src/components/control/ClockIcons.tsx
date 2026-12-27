import React from 'react';

// The icons are drawn here: characters such as ⏮ look different on every system, some in orange.

// What the button does next, as on every player.
export const PlayIcon: React.FC<{ isRunning: boolean; className: string }> = ({ isRunning, className }) => (
    <svg aria-hidden viewBox="0 0 16 16" fill="currentColor" className={className}>
        <path d={isRunning ? 'M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z' : 'M4.5 2v12l9.5-6z'} />
    </svg>
);

export const SkipIcon: React.FC<{ className: string }> = ({ className }) => (
    <svg aria-hidden viewBox="0 0 16 16" fill="currentColor" className={className}>
        <path d="M2 3v10l9-5zM12 3h2v10h-2z" />
    </svg>
);
