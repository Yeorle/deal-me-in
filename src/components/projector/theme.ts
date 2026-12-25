import type React from 'react';
import type { ProjectorTheme } from '../../../shared/types';
import { mediaUrl } from '../../utils/media';

// What the operator designed, as CSS. The projector and the preview both use it.
export const backgroundOf = (theme: ProjectorTheme) =>
    theme.backgroundType === 'image' && theme.backgroundImage
        ? `center / cover no-repeat url("${mediaUrl(theme.backgroundImage)}")`
        : theme.backgroundColor;

export const textEffectsOf = (theme: ProjectorTheme): React.CSSProperties => ({
    ...(theme.textShadow && { textShadow: `0 0 ${theme.textShadowBlur}px ${theme.textShadowColor}` }),
    // Drawn under the letters, so a thick outline does not eat into them.
    ...(theme.textOutline && {
        WebkitTextStroke: `${theme.textOutlineWidth}px ${theme.textOutlineColor}`,
        paintOrder: 'stroke fill',
    }),
});

// The same colour, fainter: 1 is the text itself. On a plain background it is mixed with
// that instead of being transparent, or an outline would shine through the letters.
export function inkOf(theme: ProjectorTheme, strength: number): string {
    if (strength === 1) return theme.textColor;
    const behind = theme.backgroundType === 'color' ? theme.backgroundColor : 'transparent';
    return `color-mix(in srgb, ${theme.textColor} ${strength * 100}%, ${behind})`;
}
