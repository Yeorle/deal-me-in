/** @type {import('tailwindcss').Config} */
export default {
    content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
    theme: {
        extend: {
            colors: {
                accent: {
                    50: 'var(--color-accent-50)',
                    100: 'var(--color-accent-100)',
                    200: 'var(--color-accent-200)',
                    DEFAULT: 'var(--color-accent-500)',
                    600: 'var(--color-accent-600)',
                    700: 'var(--color-accent-700)',
                },
                ink: {
                    DEFAULT: '#1a1a1a',
                    soft: '#3d3d3d',
                    muted: '#6b6b6b',
                    // Hints and separators only. Too light for text on the page background.
                    faint: '#757575',
                },
                line: {
                    DEFAULT: '#ebebeb',
                    soft: '#f0f0f0',
                    strong: '#dcdcdc',
                    field: '#8a8a8a', // the edge of what you can fill in or switch
                },
                surface: {
                    DEFAULT: '#ffffff',
                    sunken: '#f5f5f5',
                    raised: '#fafafa',
                    muted: '#ebebeb',
                },
                success: '#4d7034',
                danger: {
                    DEFAULT: '#a04545',
                    soft: '#f4e7e7',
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
};
