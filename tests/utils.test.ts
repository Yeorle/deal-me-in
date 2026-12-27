import { describe, it, expect } from 'vitest';
import { chooseControlPanelPlace, chooseProjectorDisplay } from '../electron/display';
import tailwind from '../tailwind.config';
import { accentPalettes } from '../src/i18n/accents';
import { parseSettings } from '../src/i18n/parseSettings';
import { dictionaries, isOne, translate, type TranslationKey } from '../src/i18n/translations';
import { CLOCK_COLORS, clockLabel, clockPhase } from '../src/utils/clock';
import { contrastRatio } from '../src/utils/contrast';
import { currencySymbol, formatDuration, formatMoney } from '../src/utils/format';
import { initials } from '../src/utils/initials';
import { blindsToShow, levelNumber, nextBlinds } from '../src/utils/levels';
import { fitPhoto } from '../src/utils/photo';

import type { SeatMove } from '../shared/types';
import { withoutMoves } from '../src/utils/moves';

describe('seat changes that were announced', () => {
    const move = (playerName: string, seatNumber = 1): SeatMove => ({
        playerName,
        from: { kind: 'unassigned' },
        to: { kind: 'seat', tableNumber: 1, seatNumber },
        reason: 'random',
    });

    it('go away, and newer ones stay', () => {
        expect(withoutMoves([move('A'), move('B'), move('C')], [move('B'), move('A')])).toEqual([move('C')]);
        // The same person, sent back to the same seat later.
        expect(withoutMoves([move('A'), move('A')], [move('A')])).toEqual([move('A')]);
        expect(withoutMoves([move('A', 2)], [move('A', 3)])).toEqual([move('A', 2)]);
        expect(withoutMoves([], [move('A')])).toEqual([]);
    });
});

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

describe('fitPhoto', () => {
    it('makes large photos small, in the same shape, and never enlarges one', () => {
        expect(fitPhoto(4032, 3024)).toEqual({ width: 400, height: 300 });
        expect(fitPhoto(3024, 4032)).toEqual({ width: 300, height: 400 });
        expect(fitPhoto(120, 80)).toEqual({ width: 120, height: 80 });
        expect(fitPhoto(10_000, 5)).toEqual({ width: 400, height: 1 });
    });
});

describe('contrastRatio', () => {
    it('follows the WCAG definition', () => {
        expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21);
        expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
        expect(contrastRatio('#7e8c54', '#7e8c54')).toBe(1);
    });
});

// 4.5 is what WCAG AA asks for normal text.
const expectReadable = (text: string, background: string) =>
    expect(contrastRatio(text, background), `${text} on ${background}`).toBeGreaterThanOrEqual(4.5);

describe('colours', () => {
    const { ink, danger, success } = tailwind.theme.extend.colors;

    it.each(Object.entries(accentPalettes))('%s can be read', (_name, palette) => {
        expectReadable('#ffffff', palette[500]); // buttons
        expectReadable('#ffffff', palette[600]); // under the mouse
        for (const background of ['#ffffff', palette.ground, palette.well, palette[100]]) {
            expectReadable(palette[700], background);
            expectReadable(ink.muted, background);
        }
        for (const text of [danger.DEFAULT, success]) expectReadable(text, palette.ground);
        expectReadable(ink.soft, palette[200]);
        for (const background of [palette.panel, palette.panelRaised]) {
            expectReadable('#ffffff', background);
            expectReadable(palette.panelSoft, background);
        }
    });

    it.each(Object.entries(CLOCK_COLORS))('the clock can be read: %s', (_phase, colors) => {
        expectReadable(colors.text, colors.panel);
        expectReadable(colors.soft, colors.panel);
    });
});

describe('the clock', () => {
    const levels = [
        { smallBlind: 100, bigBlind: 200, duration: 600 },
        { smallBlind: 0, bigBlind: 0, duration: 300, isBreak: true },
    ];
    const state = (over: object) => {
        const all = { isPaused: false, elapsedTime: 100, timeLeftInLevel: 500, currentLevelIndex: 0, levels, ...over };
        return { ...all, currentLevel: levels[all.currentLevelIndex] };
    };
    const t = (key: TranslationKey, vars?: Record<string, string>) => translate('en', key, vars);

    it.each([
        ['ready', 'Level 1, not started', { isPaused: true, elapsedTime: 0 }],
        ['running', 'Level 1, running', {}],
        ['running', 'Level 1, running', { timeLeftInLevel: 60 }],
        ['lastMinute', 'Level 1, last minute', { timeLeftInLevel: 59 }],
        ['running', 'Level 1, running', { timeLeftInLevel: 0 }], // after the last level
        ['paused', 'Level 1, paused', { isPaused: true, timeLeftInLevel: 30 }],
        ['break', 'Break', { currentLevelIndex: 1 }],
        ['lastMinute', 'Break, last minute', { currentLevelIndex: 1, timeLeftInLevel: 30 }],
        ['paused', 'Break, paused', { currentLevelIndex: 1, isPaused: true }],
    ])('is %s: %s', (phase, label, over) => {
        expect(clockPhase(state(over))).toBe(phase);
        expect(clockLabel(state(over), t)).toBe(label);
    });
});

describe('the blinds on the control panel', () => {
    const blinds = (smallBlind: number) => ({ smallBlind, bigBlind: smallBlind * 2, duration: 600 });
    const pause = { smallBlind: 0, bigBlind: 0, duration: 300, isBreak: true };
    const levels = [blinds(100), pause, pause, blinds(200), blinds(300), pause];

    it.each([
        ['before a break', 0, 100, 200],
        ['during a break', 1, 200, 300],
        ['in the last level with blinds', 4, 300, undefined],
        ['during a break at the end', 5, undefined, undefined],
    ])('%s', (_when, index, main, following) => {
        const shown = blindsToShow(levels, index);
        expect([shown.main?.smallBlind, shown.following?.smallBlind]).toEqual([main, following]);
    });
});

describe('durations', () => {
    it.each([
        [0, '0m', '0 min'],
        [47 * 60 + 59, '47m', '47 min'],
        [2 * 3600 + 5 * 60, '2h 05m', '2 h 05'],
    ])('of %i seconds follow the language', (seconds, en, fr) => {
        expect(formatDuration(seconds, 'en')).toBe(en);
        expect(formatDuration(seconds, 'fr').replace(/\s/g, ' ')).toBe(fr);
    });
});

describe('initials', () => {
    it.each([
        ['Marcus Oyelaran', 'MO'],
        ['Phil', 'P'],
        ['  jean  de la Tour ', 'JT'],
        ['Élodie Ångström', 'ÉÅ'],
        ['', ''],
    ])('of "%s" are "%s"', (name, letters) => expect(initials(name)).toBe(letters));
});

describe('stored settings', () => {
    it('start with slate, and keep what was chosen', () => {
        expect(parseSettings({}).accentColor).toBe('slate');
        expect(parseSettings({ accentColor: 'plum' }).accentColor).toBe('plum');
        expect(parseSettings({ accentColor: 'nonsense' }).accentColor).toBe('slate');
    });

    it('show pine to whoever chose moss, which no longer exists', () => {
        expect(parseSettings({ accentColor: 'moss' }).accentColor).toBe('pine');
    });
});

describe('money', () => {
    it.each([
        [20, 'EUR', '€20'],
        [7.5, 'EUR', '€7.50'],
        [1234.05, 'USD', '$1,234.05'],
        [-12.5, 'GBP', '-£12.50'],
        [0.1 + 0.2, 'EUR', '€0.30'],
        [19.999, 'EUR', '€20'],
        [-0, 'EUR', '€0'],
        [-0.001, 'EUR', '€0'],
    ])('shows %d %s as %s, with decimals only when there are any', (amount, currency, text) =>
        expect(formatMoney(amount, currency, 'en')).toBe(text),
    );

    it('follows the language', () => {
        expect(formatMoney(1234.5, 'CHF', 'fr').replace(/\s/g, ' ')).toBe('1 234,50 CHF');
        expect(formatMoney(20, 'EUR', 'fr').replace(/\s/g, ' ')).toBe('20 €');
    });

    it('survives a currency that does not exist', () => {
        expect(formatMoney(7.5, '?', 'en')).toBe('7.5 ?');
        expect(currencySymbol('?', 'en')).toBe('?');
    });
});

describe('translations', () => {
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    const { en, fr } = dictionaries;

    it('have the same values to fill in', () => {
        for (const key of Object.keys(en) as (keyof typeof en)[]) {
            expect(placeholders(fr[key]), key).toEqual(placeholders(en[key]));
        }
    });

    it('never let French punctuation start a line', () => {
        for (const [key, text] of Object.entries(fr)) expect(text, key).not.toMatch(/ [?!:;»]|« |\.\.\./);
        expect(translate('fr', 'editor.discardMessage', { name: 'A : B' })).toContain('«\u00a0A : B\u00a0»');
    });

    it('know that nobody is singular in French', () => {
        expect([0, 1, 2].map((n) => isOne(n, 'fr'))).toEqual([true, true, false]);
        expect([0, 1, 2].map((n) => isOne(n, 'en'))).toEqual([false, true, false]);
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

describe('chooseControlPanelPlace', () => {
    const laptop = { x: 0, y: 25, width: 1440, height: 875 };
    const above = { x: 200, y: -1080, width: 1920, height: 1080 };
    const place = (x: number, y: number, width = 1000, height = 700, isMaximized = false) => ({
        x,
        y,
        width,
        height,
        isMaximized,
    });
    const choose = (last: object, screens = [laptop, above]) => chooseControlPanelPlace(JSON.stringify(last), screens);

    it('is where it was, also maximized, on another screen or partly outside', () => {
        for (const last of [
            place(100, 80),
            place(100, 80, 1000, 700, true),
            place(400, -900),
            place(-400, 80), // a part is outside
            place(700, -300), // on both screens
            place(0, 25, 1440, 875),
        ]) {
            expect(choose(last)).toEqual(last);
        }
    });

    it('is not there when it would be out of reach', () => {
        expect(choose(place(400, -900), [laptop])).toBeNull(); // that screen is gone
        expect(choose(place(400, -900, 1000, 700, true), [laptop])).toBeNull();
        expect(choose(place(1300, 80))).toBeNull(); // only a strip of it is visible
        expect(choose(place(100, 800), [laptop])).toBeNull();
        expect(choose(place(100, -100), [laptop])).toBeNull(); // the title bar is outside
        expect(choose(place(0, 25, 3840, 2100))).toBeNull(); // from a much larger screen
    });

    it('does not trust what is stored', () => {
        expect(chooseControlPanelPlace(undefined, [laptop])).toBeNull();
        const whole = '"x":0,"y":25,"height":600';
        for (const stored of ['', '{oops', 'null', '7', '{}', `{${whole}}`, `{${whole},"width":"900"}`]) {
            expect(chooseControlPanelPlace(stored, [laptop])).toBeNull();
        }
        expect(choose(place(0, 25, 0, 0))).toBeNull();
        expect(chooseControlPanelPlace(`{${whole},"width":900,"isMaximized":"yes"}`, [laptop])).toEqual(
            place(0, 25, 900, 600),
        );
    });
});
