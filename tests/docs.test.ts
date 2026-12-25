import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Documentation goes stale in silence. This finds links that lead nowhere and files that were
// moved or renamed. docs/archive/ is history and may refer to anything.

const root = path.resolve(import.meta.dirname, '..');
const skills = path.join('.claude', 'skills');
const documents = [
    ...fs.readdirSync(root),
    ...fs.readdirSync(path.join(root, 'docs')).map((name) => path.join('docs', name)),
    ...fs.readdirSync(path.join(root, skills)).map((name) => path.join(skills, name, 'SKILL.md')),
].filter((name) => name.endsWith('.md') && fs.existsSync(path.join(root, name)));

const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
const withoutCode = (text: string) => text.replace(/^```[^]*?^```/gm, '').replace(/`[^`\n]*`/g, '');

// As GitHub makes them: "Settings and i18n" is #settings-and-i18n.
const anchorsOf = (text: string) =>
    [...text.replace(/^```[^]*?^```/gm, '').matchAll(/^#+ (.+)$/gm)].map(([, title]) =>
        title
            .toLowerCase()
            .replace(/[^\p{L}\p{N}\s_-]/gu, '')
            .replace(/\s/g, '-'),
    );

describe('the documentation', () => {
    it.each(documents)('%s has links that work', (file) => {
        const broken = [...withoutCode(read(file)).matchAll(/\]\(([^)\s]+)\)/g)]
            .map(([, target]) => target)
            .filter((target) => !/^(https?|mailto):/.test(target))
            .filter((target) => {
                const [name, anchor] = target.split('#');
                const linked = name ? path.join(path.dirname(file), name) : file;
                if (!fs.existsSync(path.join(root, linked))) return true;
                return anchor !== undefined && !anchorsOf(read(linked)).includes(anchor);
            });
        expect(broken).toEqual([]);
    });

    it.each(documents)('%s names files that exist', (file) => {
        const missing = [...read(file).matchAll(/`((?:electron|src|shared|tests|docs|\.github)\/[\w./-]*)`/g)]
            .map(([, name]) => name)
            .filter((name) => !fs.existsSync(path.join(root, name)));
        expect(missing).toEqual([]);
    });
});
