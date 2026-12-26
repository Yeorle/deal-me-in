import type { Config } from 'tailwindcss';

export default {
    content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
    theme: {
        extend: {
            colors: {
                accent: {
                    50: 'var(--accent-50)',
                    100: 'var(--accent-100)',
                    200: 'var(--accent-200)',
                    DEFAULT: 'var(--accent-500)',
                    600: 'var(--accent-600)',
                    700: 'var(--accent-700)', // for texts: 500 is too light on the page
                },
                // The clock while it runs. For its other states, see src/utils/clock.ts.
                panel: {
                    DEFAULT: 'var(--accent-panel)',
                    raised: 'var(--accent-panelRaised)',
                    soft: 'var(--accent-panelSoft)',
                },
                ink: {
                    DEFAULT: '#1a1d22',
                    soft: '#3a3f47',
                    muted: '#4e535b',
                    // Hints and separators only. Too light for text on the page background.
                    faint: '#6b7079',
                },
                line: {
                    DEFAULT: '#e3e6ea',
                    soft: '#eef0f3',
                    strong: '#cdd2d9',
                    field: '#747982', // the edge of what you can fill in or switch
                },
                surface: {
                    DEFAULT: '#ffffff',
                    sunken: 'var(--accent-ground)',
                    well: 'var(--accent-well)',
                    raised: '#f5f6f8',
                },
                success: '#3f6128',
                danger: {
                    DEFAULT: '#8f3838',
                    soft: '#f6e5e4',
                },
            },
            fontFamily: {
                sans: ['"DM Sans"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
            },
            fontSize: {
                micro: ['11px', { lineHeight: '16px', letterSpacing: '0.04em' }],
            },
            borderRadius: {
                DEFAULT: '4px',
            },
        },
    },
    plugins: [],
} satisfies Config;
