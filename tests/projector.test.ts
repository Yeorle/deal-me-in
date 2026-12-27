import { describe, expect, it } from 'vitest';
import type { AccentName, ProjectorTheme } from '../shared/types';
import { fit } from '../src/components/projector/size';
import { logoOf, mix, panelOf, panelOnColor, panelOnImage, softTextOf } from '../src/components/projector/theme';
import { accentPalettes } from '../src/i18n/accents';
import { parseSettings } from '../src/i18n/parseSettings';
import { ALL_KEYS, isChosen, parseDesign, reset, resolveDesign } from '../src/i18n/projectorDesign';
import { contrastRatio } from '../src/utils/contrast';

// Colours all over the cube, and some that are close to each other.
const STEPS = ['00', '40', '80', 'c0', 'ff'];
const COLORS = STEPS.flatMap((r) => STEPS.flatMap((g) => STEPS.map((b) => `#${r}${g}${b}`)));

const READABLE = 4.5;
const ACCENTS = Object.keys(accentPalettes) as AccentName[];
const DEFAULT_PROJECTOR_THEME = resolveDesign({}, 'slate');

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
        ...ACCENTS.map((accent) => [accentPalettes[accent].panel, '#ffffff']),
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

describe('the design of the projector', () => {
    const OLD_DEFAULTS = {
        backgroundType: 'color',
        backgroundColor: '#232e3a',
        backgroundImage: null,
        textColor: '#ffffff',
        logoPath: null,
        textShadow: false,
        textShadowColor: '#000000',
        textShadowBlur: 8,
        textOutline: false,
        textOutlineColor: '#000000',
        textOutlineWidth: 2,
    };

    it.each(ACCENTS)('has the colours of the app until the operator chooses some: %s', (accent) => {
        const theme = resolveDesign({}, accent);
        expect(theme).toEqual({ ...OLD_DEFAULTS, backgroundColor: accentPalettes[accent].panel });
        expect(contrastRatio(theme.textColor, theme.backgroundColor)).toBeGreaterThanOrEqual(READABLE);
        expect(contrastRatio(softTextOf(theme), theme.backgroundColor)).toBeGreaterThanOrEqual(READABLE);
    });

    it('goes on following them when something else is chosen', () => {
        const theme = resolveDesign({ textShadow: true, logoPath: '/logo.png' }, 'plum');
        expect(theme).toMatchObject({ backgroundColor: '#352738', textShadow: true, logoPath: '/logo.png' });
    });

    it('has a text that can be read on any background, unless the operator chose one', () => {
        for (const backgroundColor of COLORS) {
            const { textColor } = resolveDesign({ backgroundColor }, 'slate');
            expect(contrastRatio(textColor, backgroundColor), backgroundColor).toBeGreaterThan(4);
        }
        expect(resolveDesign({ backgroundColor: '#ffffff', textColor: '#ffee00' }, 'slate').textColor).toBe('#ffee00');
        // On an image, the colour behind it does not count. Without one, it does.
        const design = { backgroundColor: '#ffffff', backgroundType: 'image' } as const;
        expect(resolveDesign({ ...design, backgroundImage: '/a.png' }, 'slate').textColor).toBe('#ffffff');
        expect(resolveDesign(design, 'slate').textColor).toBe('#1a1a1a');
    });

    it('can be reset, in parts and as a whole', () => {
        const design = { backgroundColor: '#ffffff', textShadow: true, textShadowBlur: 20 };
        expect(isChosen(design, ['backgroundColor', 'backgroundImage'])).toBe(true);
        expect(isChosen(design, ['textColor'])).toBe(false);
        const withoutShadow = { ...design, ...reset(['textShadow', 'textShadowBlur']) };
        expect(isChosen(withoutShadow, ['textShadow', 'textShadowBlur'])).toBe(false);
        expect(parseDesign(JSON.stringify(withoutShadow))).toEqual({ backgroundColor: '#ffffff' });
        const nothing = { ...design, ...reset(ALL_KEYS) };
        expect(isChosen(nothing, ALL_KEYS)).toBe(false);
        expect(resolveDesign(nothing, 'pine')).toEqual(resolveDesign({}, 'pine'));
        // Switched on and off again is as if it had never been touched.
        expect(isChosen({ textShadow: false }, ALL_KEYS)).toBe(false);
        expect(ALL_KEYS.toSorted()).toEqual(Object.keys(OLD_DEFAULTS).toSorted());
    });

    it('stays as it was chosen in earlier versions', () => {
        const chosen = {
            ...OLD_DEFAULTS,
            backgroundColor: '#f5f5f5',
            textColor: '#1a1a1a',
            logoPath: '/logo.png',
            textOutline: true,
            textOutlineColor: '#112233',
            textOutlineWidth: 0.5,
        };
        for (const accent of ACCENTS) {
            const { projector } = parseSettings({ projectorTheme: JSON.stringify(chosen) });
            expect(resolveDesign(projector, accent)).toEqual(chosen);
        }
        // White on grey is hard to read, but it was their choice.
        const grey = { ...OLD_DEFAULTS, backgroundColor: '#808080' };
        expect(resolveDesign(parseDesign(JSON.stringify(grey)), 'slate').textColor).toBe('#ffffff');
    });

    it('follows the app when an earlier version stored the default colours with another change', () => {
        const design = parseDesign(JSON.stringify({ ...OLD_DEFAULTS, textShadow: true }));
        expect(resolveDesign(design, 'terracotta')).toEqual({
            ...OLD_DEFAULTS,
            backgroundColor: '#432c22',
            textShadow: true,
        });
        expect(isChosen(design, ['backgroundType', 'backgroundColor', 'backgroundImage', 'textColor'])).toBe(false);
    });

    it.each(['', 'oops', 'null', '7', '[1]', '{"backgroundColor":"red","textShadowBlur":"8","logoPath":5}'])(
        'survives a damaged setting: %s',
        (raw) => expect(resolveDesign(parseDesign(raw), 'slate')).toEqual(OLD_DEFAULTS),
    );
});

it('the logo of the app loses its tile on dark colours only', () => {
    const tileOn = (design: Partial<ProjectorTheme>) =>
        /<rect [^>]*fill="(#\w+)"/.exec(decodeURIComponent(logoOf(resolveDesign(design, 'plum'))))![1];
    expect(tileOn({})).toBe('#352738');
    expect(tileOn({ backgroundColor: '#1b2fb0' })).toBe('#1b2fb0');
    expect(tileOn({ backgroundColor: '#f5f5f5' })).toBe('#232E3A');
    expect(tileOn({ backgroundType: 'image', backgroundImage: '/a.png' })).toBe('#232E3A');
    expect(logoOf(resolveDesign({ logoPath: '/mine.png' }, 'plum'))).toBe('media://local/%2Fmine.png');
});
