import { AccentName } from '../../shared/types';

export interface AccentPalette {
    50: string;
    100: string;
    200: string;
    500: string;
    600: string;
    700: string;
    ground: string; // the page behind everything
    well: string; // what is empty or switched off, sunk into the page
    panel: string; // the clock while it runs
    panelRaised: string; // a button on it
    panelSoft: string; // the less important texts on it
}

// 500 is for buttons with white text, 700 for texts in the accent colour. The other shades
// are mixed from 500. Every text must be easy to read on them (tests/utils.test.ts).
export const accentPalettes: Record<AccentName, AccentPalette> = {
    slate: {
        50: '#eef2f6',
        100: '#d9e2ec',
        200: '#bcccdc',
        500: '#486581',
        600: '#3d566b',
        700: '#2d4054',
        ground: '#e0e4e8',
        well: '#ccd2d8',
        panel: '#232e3a',
        panelRaised: '#334557',
        panelSoft: '#b6c2ce',
    },
    pine: {
        50: '#eef3f0',
        100: '#d4e0db',
        200: '#afc5bc',
        500: '#2f6b57',
        600: '#2b5d4d',
        700: '#274e42',
        ground: '#dde4e2',
        well: '#c8d3cf',
        panel: '#1d312c',
        panelRaised: '#26483e',
        panelSoft: '#afc5bc',
    },
    terracotta: {
        50: '#fbf2ee',
        100: '#f5d9c8',
        200: '#ecbb9f',
        500: '#a45a33',
        600: '#8a4b29',
        700: '#7a4321',
        ground: '#ede3de',
        well: '#e2d1c8',
        panel: '#432c22',
        panelRaised: '#693f2c',
        panelSoft: '#dfbfb0',
    },
    plum: {
        50: '#f4eef4',
        100: '#e2cee2',
        200: '#c89dc8',
        500: '#7a4f7a',
        600: '#66416a',
        700: '#4d3050',
        ground: '#e7e1e7',
        well: '#d7cdd7',
        panel: '#352738',
        panelRaised: '#503853',
        panelSoft: '#ccb9cb',
    },
    charcoal: {
        50: '#f0f0f1',
        100: '#d8d8db',
        200: '#b0b0b6',
        500: '#4a4a52',
        600: '#3a3a40',
        700: '#2a2a30',
        ground: '#e0e0e1',
        well: '#cbcbcd',
        panel: '#24252a',
        panelRaised: '#34353b',
        panelSoft: '#b6b6b9',
    },
};

// Such as --accent-500 and --accent-panelSoft. tailwind.config.ts gives them names.
export function applyAccent(name: AccentName) {
    for (const [shade, color] of Object.entries<string>({ ...accentPalettes[name] })) {
        document.documentElement.style.setProperty(`--accent-${shade}`, color);
    }
}
