import { describe, expect, it } from 'vitest';
import type { ProjectorTheme } from '../shared/types';
import { fit } from '../src/components/projector/size';
import { mix, panelOf, panelOnColor, panelOnImage, softTextOf } from '../src/components/projector/theme';
import { DEFAULT_PROJECTOR_THEME } from '../src/i18n/defaults';
import { parseSettings } from '../src/i18n/parseSettings';
import { contrastRatio } from '../src/utils/contrast';

// Colours all over the cube, and some that are close to each other.
const STEPS = ['00', '40', '80', 'c0', 'ff'];
const COLORS = STEPS.flatMap((r) => STEPS.flatMap((g) => STEPS.map((b) => `#${r}${g}${b}`)));

const READABLE = 4.5;

describe('the panel on the projector', () => {
    it('is as readable as the background the operator chose', () => {
        for (const background of [...COLORS, DEFAULT_PROJECTOR_THEME.backgroundColor]) {
            for (const text of COLORS) {
                const chosen = Math.min(READABLE, contrastRatio(text, background));
                const { panel, soft } = panelOnColor(background, text);
                const design = `${text} on ${background}`;
                expect(contrastRatio(text, panel), design).toBeGreaterThanOrEqual(chosen);
                expect(contrastRatio(soft, panel), design).toBeGreaterThanOrEqual(chosen);
                const faintest = softTextOf({
                    ...DEFAULT_PROJECTOR_THEME,
                    backgroundColor: background,
                    textColor: text,
                });
                expect(contrastRatio(faintest, background), design).toBeGreaterThanOrEqual(chosen);
            }
        }
    });

    it.each([
        ['#ffffff', '#000000'],
        ['#000000', '#ffffff'],
        ['#1b2fb0', '#ffe600'],
        ['#808080', '#ffffff'],
        ['#808080', '#000000'],
        [DEFAULT_PROJECTOR_THEME.backgroundColor, DEFAULT_PROJECTOR_THEME.textColor],
    ])('stands out from %s, with %s text', (background, text) => {
        expect(contrastRatio(panelOnColor(background, text).panel, background)).toBeGreaterThan(1.1);
    });

    it('is readable on any part of an image', () => {
        for (const text of COLORS) {
            const { panel, soft } = panelOnImage(text);
            expect(panel).toMatch(/^#[0-9a-f]{8}$/);
            const opacity = parseInt(panel.slice(7), 16) / 255;
            for (const behind of COLORS) {
                const seen = mix(behind, panel.slice(0, 7), opacity);
                expect(contrastRatio(soft, seen), `${text} on ${behind}`).toBeGreaterThanOrEqual(READABLE);
            }
        }
    });

    it('follows the image only when there is one', () => {
        const design: ProjectorTheme = { ...DEFAULT_PROJECTOR_THEME, backgroundType: 'image' };
        expect(panelOf(design)).toEqual(panelOf(DEFAULT_PROJECTOR_THEME));
        expect(panelOf({ ...design, backgroundImage: '/a.png' })).toEqual(panelOnImage(design.textColor));
    });
});

it('texts get as large as their column allows', () => {
    expect(fit('00:00', 4, 100)).toBe(4);
    expect(fit('00:00', 20, 30.5)).toBeCloseTo(10);
    expect(fit('', 4, 100)).toBe(4);
});

describe('the stored design', () => {
    it('is dark slate until the operator chooses one', () => {
        expect(parseSettings({}).projector).toMatchObject({ backgroundColor: '#232e3a', textColor: '#ffffff' });
    });

    it('stays as it was chosen, also the colours that used to be the default', () => {
        const chosen: ProjectorTheme = {
            backgroundType: 'color',
            backgroundColor: '#f5f5f5',
            backgroundImage: null,
            textColor: '#1a1a1a',
            logoPath: '/logo.png',
            textShadow: false,
            textShadowColor: '#000000',
            textShadowBlur: 8,
            textOutline: true,
            textOutlineColor: '#112233',
            textOutlineWidth: 0.5,
        };
        expect(parseSettings({ projectorTheme: JSON.stringify(chosen) }).projector).toEqual(chosen);
    });
});
