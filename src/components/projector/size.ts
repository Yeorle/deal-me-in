// Sizes on the projector are multiples of --u: 1% of the width, or less on a very wide
// screen, where the height is the limit. So nothing is cut off on any screen shape.
export const UNIT = 'min(1vw, 1.78vh)';

export const size = (n: number) => `calc(var(--u) * ${n})`;
