import type { Level, NewStructure, Structure } from '../../../shared/types';
import type { TranslationKey } from '../../i18n/translations';
import { levelNumber } from '../../utils/levels';

export type LevelField = 'smallBlind' | 'bigBlind' | 'ante' | 'duration';

// A level as it is being edited; durations are in minutes. A cleared field is null. The key
// stays with the level when it moves, so the page keeps its fields apart. It is not saved.
export type EditorLevel = Record<LevelField, number | null> & { isBreak: boolean; key: number };

export interface StructureForm {
    name: string;
    startingChips: number | null;
    levels: EditorLevel[];
}

export const EMPTY_FORM: StructureForm = { name: '', startingChips: 1000, levels: [] };

let lastKey = 0;
const newLevel = (level: Omit<EditorLevel, 'key'>): EditorLevel => ({ ...level, key: ++lastKey });

// Throws when the stored levels cannot be read.
export function toForm(structure: Structure): StructureForm {
    return {
        name: structure.name,
        startingChips: structure.starting_chips,
        // Structures from early versions have levels without an ante.
        levels: (JSON.parse(structure.data) as Partial<Level>[]).map((level) =>
            newLevel({
                smallBlind: level.smallBlind ?? 0,
                bigBlind: level.bigBlind ?? 0,
                ante: level.ante ?? 0,
                duration: level.duration ?? 0,
                isBreak: !!level.isBreak,
            }),
        ),
    };
}

type Blinds = Pick<EditorLevel, 'smallBlind' | 'bigBlind'>;

// What the list shows of a structure. Null when the stored levels cannot be read.
export function summarize(
    structure: Structure,
): { levels: number; minutes: number; first?: Blinds; last?: Blinds } | null {
    try {
        const all = toForm(structure).levels;
        const levels = all.filter((level) => !level.isBreak);
        return {
            levels: levels.length,
            minutes: all.reduce((sum, level) => sum + (level.duration ?? 0), 0),
            first: levels[0],
            last: levels.at(-1),
        };
    } catch {
        return null;
    }
}

export const toStructure = (form: StructureForm): NewStructure => ({
    name: form.name.trim(),
    starting_chips: form.startingChips ?? 0,
    data: JSON.stringify(
        form.levels.map(({ smallBlind, bigBlind, ante, duration, isBreak }) => ({
            smallBlind,
            bigBlind,
            ante,
            duration,
            isBreak,
        })),
    ),
});

export const isSameStructure = (a: StructureForm, b: StructureForm): boolean =>
    JSON.stringify(toStructure(a)) === JSON.stringify(toStructure(b));

// The next level doubles the blinds of the last one and is as long. A break in between does
// not count.
export function addLevel(levels: EditorLevel[]): EditorLevel[] {
    const last = levels.findLast((level) => !level.isBreak);
    return [
        ...levels,
        newLevel({
            smallBlind: (last?.smallBlind ?? 0) * 2 || 25,
            bigBlind: (last?.bigBlind ?? 0) * 2 || 50,
            ante: last?.ante ?? 0,
            duration: last?.duration ?? 15,
            isBreak: false,
        }),
    ];
}

export const addBreak = (levels: EditorLevel[]): EditorLevel[] => [
    ...levels,
    newLevel({ smallBlind: 0, bigBlind: 0, ante: 0, duration: 15, isBreak: true }),
];

export function moveLevel(levels: EditorLevel[], from: number, to: number): EditorLevel[] {
    if (to < 0 || to >= levels.length) return levels;
    const next = [...levels];
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
}

const isWhole = (n: number | null, min: number): n is number => Number.isInteger(n) && n! >= min;

export function isFieldValid(level: EditorLevel, field: LevelField): boolean {
    switch (field) {
        case 'smallBlind':
            return level.isBreak || isWhole(level.smallBlind, 1);
        case 'bigBlind':
            return level.isBreak || isWhole(level.bigBlind, Math.max(1, level.smallBlind ?? 1));
        case 'ante':
            return level.isBreak || isWhole(level.ante, 0);
        case 'duration':
            return isWhole(level.duration, 1);
    }
}

// The first thing that must be corrected before saving, or null.
export function findProblem(form: StructureForm): { key: TranslationKey; n?: number } | null {
    if (!form.name.trim()) return { key: 'editor.validationName' };
    if (!isWhole(form.startingChips, 1)) return { key: 'editor.validationStartingChips' };
    if (!form.levels.some((level) => !level.isBreak)) return { key: 'editor.validationNoLevels' };
    for (const [i, level] of form.levels.entries()) {
        const n = levelNumber(form.levels, i);
        if (level.isBreak) {
            if (!isFieldValid(level, 'duration')) return { key: 'editor.validationBreak' };
        } else if (!isFieldValid(level, 'smallBlind') || !isFieldValid(level, 'bigBlind')) {
            return { key: 'editor.validationBlinds', n };
        } else if (!isFieldValid(level, 'ante')) {
            return { key: 'editor.validationAnte', n };
        } else if (!isFieldValid(level, 'duration')) {
            return { key: 'editor.validationDuration', n };
        }
    }
    return null;
}
