import { describe, it, expect } from 'vitest';
import { chooseProjectorDisplay } from '../electron/display';
import { accentPalettes } from '../src/i18n/accents';
import { contrastRatio } from '../src/utils/contrast';
import { levelNumber, nextBlinds } from '../src/utils/levels';

describe('levels', () => {
    const level = (smallBlind: number) => ({ smallBlind, bigBlind: smallBlind * 2, duration: 600 });
    const pause = { smallBlind: 0, bigBlind: 0, duration: 300, isBreak: true };
    const levels = [level(100), level(200), pause, level(300), pause];

    it('does not count breaks', () => {
        expect(levels.map((_, i) => levelNumber(levels, i))).toEqual([1, 2, 2, 3, 3]);
    });

    it('finds the next blinds past a break', () => {
        expect(nextBlinds(levels, 0)?.smallBlind).toBe(200);
        expect(nextBlinds(levels, 1)?.smallBlind).toBe(300);
        expect(nextBlinds(levels, 3)).toBeUndefined();
    });
});

describe('contrastRatio', () => {
    it('follows the WCAG definition', () => {
        expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21);
        expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
        expect(contrastRatio('#7e8c54', '#7e8c54')).toBe(1);
    });
});

describe('accent colours', () => {
    // 4.5 is what WCAG AA asks for normal text.
    it.each(Object.entries(accentPalettes))('%s can be read', (_name, palette) => {
        expect(contrastRatio('#ffffff', palette[500])).toBeGreaterThanOrEqual(4.5); // buttons
        expect(contrastRatio('#ffffff', palette[600])).toBeGreaterThanOrEqual(4.5); // under the mouse
        expect(contrastRatio(palette[500], '#f5f5f5')).toBeGreaterThanOrEqual(4.5); // text on the page
    });
});

describe('chooseProjectorDisplay', () => {
    const [laptop, beamer, tv] = [{ id: 1 }, { id: 2 }, { id: 3 }];

    it('prefers the last used display, then any that does not hide the control panel', () => {
        expect(chooseProjectorDisplay([laptop, beamer, tv], 1, 3)).toBe(tv);
        expect(chooseProjectorDisplay([laptop, beamer], 1, 3)).toBe(beamer); // the TV is gone
        expect(chooseProjectorDisplay([laptop, beamer], 2, null)).toBe(laptop);
        expect(chooseProjectorDisplay([laptop], 1, null)).toBe(laptop);
        expect(chooseProjectorDisplay([laptop, beamer], 1, 1)).toBe(laptop); // chosen on purpose
    });
});
