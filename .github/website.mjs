// Puts the website together in _site/: website/ with the logo, and with links to the files of
// a release.
//
//   gh release view --json tagName,assets > release.json
//   node .github/website.mjs release.json
//
// Without a file it uses examples, to look at the page: npx vite preview --outDir _site
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const [source, out = path.join(root, '_site')] = process.argv.slice(2);

const FILES = ['win-x64.exe', 'mac-arm64.dmg', 'mac-x64.dmg', 'linux-x86_64.AppImage'];
const EXAMPLE = {
    tagName: 'v0.0.0',
    assets: FILES.map((file) => ({ name: `Deal-me-in-0.0.0-${file}`, size: 120_000_000, url: '#download' })),
};

const release = source ? JSON.parse(fs.readFileSync(source, 'utf8')) : EXAMPLE;
const texts = { version: release.tagName.replace(/^v/, '') };
for (const file of FILES) {
    const asset = release.assets.find(({ name }) => name.endsWith(`-${file}`));
    if (!asset) throw new Error(`Release ${release.tagName} has no file for ${file}`);
    texts[file] = asset.url;
    texts[`${file} size`] = `${Math.round(asset.size / 1_000_000)} MB`;
}

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'website'), out, { recursive: true });
fs.copyFileSync(path.join(root, 'build', 'logo.svg'), path.join(out, 'logo.svg'));

const page = path.join(out, 'index.html');
const filled = fs.readFileSync(page, 'utf8').replace(/\{([^{}\n]+)\}/g, (_, name) => {
    if (!(name in texts)) throw new Error(`index.html asks for {${name}}, which is unknown`);
    return texts[name];
});
fs.writeFileSync(page, filled);
console.log(`${out}: version ${texts.version}`);
