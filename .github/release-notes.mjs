// Prints the notes of a release: its section of CHANGELOG.md and how to install it.
// Usage: node .github/release-notes.mjs 1.2.0
import fs from 'node:fs';

const version = process.argv[2];
const changelog = fs.readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
const section = changelog.split(/^## /m).find((part) => part.startsWith(`${version} `));
if (!section) {
    console.error(`CHANGELOG.md has no section for ${version}`);
    process.exit(1);
}

const file = `Deal-me-in-${version}`;
const guide = `https://github.com/Yeorle/deal-me-in/blob/v${version}/docs/INSTALL.md`;
console.log(`${section.slice(section.indexOf('\n')).trim()}

## Which file?

| Your computer | File |
| --- | --- |
| Windows | \`${file}-win-x64.exe\` |
| Mac with Apple Silicon (M1 or later) | \`${file}-mac-arm64.dmg\` |
| Mac with Intel | \`${file}-mac-x64.dmg\` |
| Linux | \`${file}-linux-x86_64.AppImage\` |

The app is not signed with a paid certificate, so Windows and macOS warn when you open it for the first time. [How to install it](${guide}).`);
