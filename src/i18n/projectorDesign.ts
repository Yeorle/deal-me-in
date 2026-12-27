import type { AccentName, ProjectorTheme } from '../../shared/types';
import { contrastRatio } from '../utils/contrast';
import { accentPalettes } from './accents';

// What the operator chose for the projector, and nothing else. Whatever is missing follows the
// accent colour of the app, or is the default.
export type ProjectorDesign = Partial<ProjectorTheme>;

type Colors = 'backgroundColor' | 'textColor';

const DEFAULTS: Omit<ProjectorTheme, Colors> = {
    backgroundType: 'color',
    backgroundImage: null,
    logoPath: null,
    textShadow: false,
    textShadowColor: '#000000',
    textShadowBlur: 8,
    textOutline: false,
    textOutlineColor: '#000000',
    textOutlineWidth: 2,
};

const LIGHT = '#ffffff';
const DARK = '#1a1a1a';

// Everything there is to know for showing the projector.
export function resolveDesign(design: ProjectorDesign, accent: AccentName): ProjectorTheme {
    const chosen = Object.fromEntries(Object.entries(design).filter(([, value]) => value !== undefined));
    // As dark as the clock on the control panel.
    const { backgroundColor = accentPalettes[accent].panel } = design;
    // Until the operator chooses a text colour, it has to be readable on their background. On an
    // image it is light, with a dark layer behind it.
    const isOnImage = design.backgroundType === 'image' && !!design.backgroundImage;
    const isDarkBetter = contrastRatio(DARK, backgroundColor) > contrastRatio(LIGHT, backgroundColor);
    return { ...DEFAULTS, backgroundColor, textColor: isDarkBetter && !isOnImage ? DARK : LIGHT, ...chosen };
}

// Whether any of these is not as it would be by itself.
export const isChosen = (design: ProjectorDesign, keys: (keyof ProjectorTheme)[]): boolean =>
    keys.some((key) => design[key] !== undefined && design[key] !== { ...DEFAULTS, ...NO_COLORS }[key]);

const NO_COLORS = { backgroundColor: undefined, textColor: undefined };

export const ALL_KEYS = Object.keys({ ...DEFAULTS, ...NO_COLORS }) as (keyof ProjectorTheme)[];

// A change that takes back the choice. updateProjectorTheme() then does not store it anymore.
export const reset = (keys: (keyof ProjectorTheme)[]): ProjectorDesign =>
    Object.fromEntries(keys.map((key) => [key, undefined]));

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

// `input type="color"` only accepts #rrggbb. Any other form of a colour in an imported setting
// would leave the swatch black.
function parseColor(value: unknown): string | undefined {
    if (typeof value !== 'string' || !HEX_COLOR.test(value)) return undefined;
    const hex = value.slice(1).toLowerCase();
    return hex.length < 6 ? `#${[...hex.slice(0, 3)].map((c) => c + c).join('')}` : `#${hex.slice(0, 6)}`;
}

const parseNumber = (value: unknown, max: number) =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(value, max) : undefined;
const parseBoolean = (value: unknown) => (typeof value === 'boolean' ? value : undefined);
const parsePath = (value: unknown) => (typeof value === 'string' && value ? value : undefined);

// The default until version 1.3. As soon as anything was changed, those versions stored all
// values, so finding these two says that nobody chose them.
const OLD_COLORS = { backgroundColor: '#232e3a', textColor: '#ffffff' };

// The design as stored, which can also come from an old version or an imported backup. What
// cannot be read counts as not chosen.
export function parseDesign(raw: string | undefined): ProjectorDesign {
    let stored: Record<string, unknown>;
    try {
        stored = Object(JSON.parse(raw ?? '{}')) as Record<string, unknown>;
    } catch {
        return {};
    }
    const design: ProjectorDesign = {
        backgroundType: stored.backgroundType === 'image' ? 'image' : undefined,
        backgroundColor: parseColor(stored.backgroundColor),
        backgroundImage: parsePath(stored.backgroundImage),
        textColor: parseColor(stored.textColor),
        logoPath: parsePath(stored.logoPath),
        textShadow: parseBoolean(stored.textShadow),
        textShadowColor: parseColor(stored.textShadowColor),
        textShadowBlur: parseNumber(stored.textShadowBlur, 100),
        textOutline: parseBoolean(stored.textOutline),
        textOutlineColor: parseColor(stored.textOutlineColor),
        textOutlineWidth: parseNumber(stored.textOutlineWidth, 50),
    };
    if (design.backgroundColor === OLD_COLORS.backgroundColor && design.textColor === OLD_COLORS.textColor) {
        Object.assign(design, NO_COLORS);
    }
    return Object.fromEntries(Object.entries(design).filter(([, value]) => value !== undefined));
}
