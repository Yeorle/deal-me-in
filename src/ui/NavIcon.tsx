import React from 'react';

const ICONS = {
    clock: (
        <>
            <circle cx="12" cy="13" r="8" />
            <path d="M12 9v4l3 2M9 2h6" />
        </>
    ),
    players: (
        <>
            <circle cx="9" cy="8" r="3.5" />
            <path d="M2.5 20c.6-4 3-6 6.5-6s5.9 2 6.5 6M16 5a3.5 3.5 0 0 1 0 6.5M18 14.5c2 .8 3.2 2.6 3.5 5.5" />
        </>
    ),
    history: (
        <path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H3.5c0 3 1.3 4.5 3.8 4.8M17 6h3.5c0 3-1.3 4.5-3.8 4.8M12 14v3M8 20h8" />
    ),
    structure: <path d="M4 20v-4h4v-4h4V8h4V4h4" />,
    settings: (
        <>
            <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
            <circle cx="15" cy="7" r="2" />
            <circle cx="9" cy="17" r="2" />
        </>
    ),
    projector: (
        <>
            <rect x="3" y="4" width="18" height="12" rx="1.5" />
            <path d="M12 16v4M8 20h8" />
        </>
    ),
};

export type NavIconName = keyof typeof ICONS;

// Drawn here, because the app has no other icons and must not load any from the internet.
const NavIcon: React.FC<{ name: NavIconName }> = ({ name }) => (
    <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-[18px] w-[18px] shrink-0"
    >
        {ICONS[name]}
    </svg>
);

export default NavIcon;
