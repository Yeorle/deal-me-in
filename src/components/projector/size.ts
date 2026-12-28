// Sizes on the projector are multiples of --u: 1% of the width, or less on a very wide
// screen, where the height is the limit. So nothing is cut off on any screen shape. They are
// measured on ProjectorScreen and not on the window, so the preview is the same, but smaller.
export const UNIT = 'min(1cqw, 1.78cqh)';
export const UNITS_HIGH = 100 / 1.78; // or more, on a less wide screen

export const size = (n: number) => `calc(var(--u) * ${n})`;

// The widths of the columns and the space between them, which fill 100.
export const PADDING = 2.5;
export const GAP = 2.1;
export const SIDE_WIDTH = 18.75;
export const PANEL_WIDTH = 53.3;

// How wide a text is at most, as a multiple of its font size. A zero is the widest
// digit.
export const widthOf = (text: string) =>
    [...text].reduce((sum, char) => sum + (/\d/.test(char) ? 0.7 : /[\s.,:]/.test(char) ? 0.25 : 0.65), 0);

// The font size that keeps a text on one line of this width, and no more than `max`.
export const fit = (text: string, max: number, width: number) => Math.min(max, width / widthOf(text));
