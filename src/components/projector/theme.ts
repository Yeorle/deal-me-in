import type React from 'react';
import type { ProjectorTheme } from '../../../shared/types';
import type { ClockColors } from '../../utils/clock';
import { contrastRatio } from '../../utils/contrast';
import { mediaUrl } from '../../utils/media';
import logo from '../../../build/logo.svg?raw';
import { size } from './size';

export type PanelColors = Omit<ClockColors, 'raised'>;

const BLACK = '#000000';
const WHITE = '#ffffff';
const isReadable = (text: string, background: string) => contrastRatio(text, background) >= 4.5;

const hasImage = (theme: ProjectorTheme) => theme.backgroundType === 'image' && !!theme.backgroundImage;

// On a dark colour, the logo of the app lies directly on it, without its tile. Elsewhere the
// tile stays: the letter is white.
export function logoOf(theme: ProjectorTheme): string {
    if (theme.logoPath) return mediaUrl(theme.logoPath);
    const { backgroundColor } = theme;
    const tile = !hasImage(theme) && isReadable(WHITE, backgroundColor) ? backgroundColor : LOGO_TILE;
    return `data:image/svg+xml,${encodeURIComponent(logo.replaceAll(LOGO_TILE, tile))}`;
}

const LOGO_TILE = '#232E3A';

export const backgroundOf = (theme: ProjectorTheme) =>
    hasImage(theme) ? `center / cover no-repeat url("${mediaUrl(theme.backgroundImage!)}")` : theme.backgroundColor;

// The operator chooses pixels as on a screen that is 1920 wide, which is 100 units.
const pixels = (n: number) => size(n / 19.2);

export const textEffectsOf = (theme: ProjectorTheme): React.CSSProperties => ({
    ...(theme.textShadow && { textShadow: `0 0 ${pixels(theme.textShadowBlur)} ${theme.textShadowColor}` }),
    // Drawn under the letters, so a thick outline does not eat into them.
    ...(theme.textOutline && {
        WebkitTextStroke: `${pixels(theme.textOutlineWidth)} ${theme.textOutlineColor}`,
        paintOrder: 'stroke fill',
    }),
});

export const NO_TEXT_EFFECTS: React.CSSProperties = { textShadow: 'none', WebkitTextStroke: '0' };

const toChannels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (channels: number[]) =>
    `#${channels.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;

// Some of the second colour in the first. Both are #rrggbb.
export function mix(color: string, other: string, share: number): string {
    const others = toChannels(other);
    return toHex(toChannels(color).map((channel, i) => channel + (others[i] - channel) * share));
}

// As bright as the colour can be.
function brighten(color: string): string {
    const channels = toChannels(color);
    const brightest = Math.max(...channels);
    return brightest === 0 ? WHITE : toHex(channels.map((channel) => (channel / brightest) * 255));
}

// For the less important texts: fainter, as long as that can be read. Never transparent, or an
// outline would shine through the letters.
const soften = (text: string, background: string) =>
    [0.3, 0.15].map((share) => mix(text, background, share)).find((soft) => isReadable(soft, background)) ?? text;

// What is behind the texts on an image is unknown, so they all keep their full strength there.
export const softTextOf = (theme: ProjectorTheme) =>
    hasImage(theme) ? theme.textColor : soften(theme.textColor, theme.backgroundColor);

// The clock and the prizes lie on a panel in the operator's own colours, on which their text is
// readable wherever it is on the background.
export const panelOf = (theme: ProjectorTheme): PanelColors =>
    hasImage(theme) ? panelOnImage(theme.textColor) : panelOnColor(theme.backgroundColor, theme.textColor);

export function panelOnColor(background: string, text: string): PanelColors {
    // Closer to the text, or further from it where that would make it hard to read.
    const isBelowText = contrastRatio(background, BLACK) < contrastRatio(text, BLACK);
    // Only mixed with a light text, a dark colour would turn grey.
    const closer = mix(background, isBelowText ? mix(text, brighten(background), 0.6) : text, 0.14);
    const panel = isReadable(text, closer) ? closer : mix(background, isBelowText ? BLACK : WHITE, 0.15);
    return { panel, text, soft: soften(text, panel), track: background };
}

export function panelOnImage(text: string): PanelColors {
    const [layer, worst] = contrastRatio(text, BLACK) > contrastRatio(text, WHITE) ? [BLACK, WHITE] : [WHITE, BLACK];
    // As much of the image as possible, but readable over any of its colours.
    const opacity = [0.55, 0.65, 0.75, 0.85, 0.95].find((n) => isReadable(text, mix(worst, layer, n))) ?? 1;
    const translucent = (n: number) => `${layer}${Math.round(n * 255).toString(16)}`;
    return { panel: translucent(opacity), text, soft: text, track: translucent(0.4) };
}

// The variables are for Label and the progress bar.
export const panelStyle = ({ panel, text, soft, track }: PanelColors) =>
    ({ background: panel, color: text, '--proj-soft': soft, '--proj-track': track }) as React.CSSProperties;
