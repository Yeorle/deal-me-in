import { afterEach, beforeEach, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Nobody downloads the app from a page with a broken link, and nobody reports it either.

const root = path.resolve(import.meta.dirname, '..');
const asset = (name: string) => ({ name, size: 118_400_000, url: `https://example.com/${name}` });
const release = {
    tagName: 'v3.2.1',
    assets: ['linux-x86_64.AppImage', 'mac-arm64.dmg', 'mac-x64.dmg', 'win-x64.exe'].map((file) =>
        asset(`Deal-me-in-3.2.1-${file}`),
    ),
};

let folder: string;
beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dmi-website-'));
});
afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

function build(content: object) {
    const file = path.join(folder, 'release.json');
    const site = path.join(folder, 'site');
    fs.writeFileSync(file, JSON.stringify(content));
    return { site, ...spawnSync(process.execPath, [path.join(root, '.github/website.mjs'), file, site]) };
}

it('the website links to every file of the release, and has all its own files', () => {
    const { site, status } = build(release);
    expect(status).toBe(0);
    const page = fs.readFileSync(path.join(site, 'index.html'), 'utf8');

    expect(page).toContain('Download Deal me in 3.2.1');
    expect(page.match(/118 MB/g)).toHaveLength(4);
    for (const { url } of release.assets) expect(page).toContain(`href="${url}"`);
    expect(page).not.toMatch(/[{}]/);

    const css = fs.readFileSync(path.join(site, 'style.css'), 'utf8');
    const files = [
        ...[...page.matchAll(/(?:src|href)="([^"]+)"/g)].map(([, link]) => link),
        ...[...css.matchAll(/url\('([^']+)'\)/g)].map(([, link]) => link),
    ].filter((link) => !/^(https:|#)/.test(link));
    expect(files.length).toBeGreaterThan(8);
    for (const file of files) expect(fs.existsSync(path.join(site, file)), file).toBe(true);
});

it('there is no website when a file of the release is missing', () => {
    const { status, stderr } = build({ ...release, assets: release.assets.slice(1) });
    expect(status).not.toBe(0);
    expect(String(stderr)).toContain('has no file for linux-x86_64.AppImage');
});
