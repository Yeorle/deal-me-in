// Draws every logo and icon file from logo.svg: npm run icons
//
// It runs in Electron, which every contributor has and which can draw an SVG.

import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const svg = fs.readFileSync(path.join(root, 'build', 'logo.svg'), 'utf8');

// macOS expects this margin around the tile; Windows and Linux do not.
const MAC_TILE = 824 / 1024;

// The type of each PNG in an .icns file, and its size in pixels.
const ICNS_PNG = [
    ['ic11', 32], // 16@2x
    ['ic12', 64], // 32@2x
    ['ic07', 128],
    ['ic13', 256], // 128@2x
    ['ic08', 256],
    ['ic14', 512], // 256@2x
    ['ic09', 512],
    ['ic10', 1024], // 512@2x
];

// The two smallest are not PNG: macOS shows those scrambled in an application.
const ICNS_ARGB = [
    ['ic04', 16],
    ['ic05', 32],
];

function chunk(type, content) {
    const header = Buffer.alloc(8);
    header.write(type, 'latin1');
    header.writeUInt32BE(content.length + 8, 4);
    return Buffer.concat([header, content]);
}

// All alpha values, then all red, green and blue ones. A byte before every 128 values says
// that they are not compressed.
function argb(rgba) {
    const parts = [Buffer.from('ARGB')];
    for (const channel of [3, 0, 1, 2]) {
        const values = rgba.filter((_, i) => i % 4 === channel);
        for (let i = 0; i < values.length; i += 128) {
            parts.push(Buffer.from([127]), Buffer.from(values.slice(i, i + 128)));
        }
    }
    return Buffer.concat(parts);
}

async function makeIcons() {
    const window = new BrowserWindow({ show: false });
    await window.loadURL('data:text/html,');

    // Every size is drawn from the shapes, not scaled down from a larger picture.
    const draw = async (size, tile = 1) => {
        const { url, rgba } = await window.webContents.executeJavaScript(`(async () => {
            const image = new Image();
            image.src = 'data:image/svg+xml,' + encodeURIComponent(${JSON.stringify(svg)});
            await image.decode();
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = ${size};
            const context = canvas.getContext('2d');
            const side = ${size * tile};
            const margin = (${size} - side) / 2;
            context.drawImage(image, margin, margin, side, side);
            return {
                url: canvas.toDataURL('image/png'),
                rgba: context.getImageData(0, 0, ${size}, ${size}).data,
            };
        })()`);
        return { png: Buffer.from(url.split(',')[1], 'base64'), rgba };
    };

    const save = (file, content) => {
        fs.writeFileSync(path.join(root, file), content);
        console.log(`${file}: ${content.length} bytes`);
    };

    const logo = await draw(1024);
    save('public/logo.png', logo.png);
    save('build/icon.png', logo.png);

    const pictures = [];
    for (const [type, size] of ICNS_ARGB) pictures.push(chunk(type, argb((await draw(size, MAC_TILE)).rgba)));
    for (const [type, size] of ICNS_PNG) pictures.push(chunk(type, (await draw(size, MAC_TILE)).png));
    save('build/icon.icns', chunk('icns', Buffer.concat(pictures)));
}

app.setPath('userData', path.join(os.tmpdir(), 'deal-me-in-icons'));

app.whenReady()
    .then(makeIcons)
    .then(() => app.exit())
    .catch((e) => {
        console.error(e);
        app.exit(1);
    });
