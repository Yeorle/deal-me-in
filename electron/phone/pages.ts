import fs from 'node:fs/promises';
import path from 'node:path';

export interface PageFile {
    type: string;
    body: Buffer;
}

const TYPES: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
};

// Every file is read once: anyone in the network can ask for the same one again and again.
const files = new Map<string, PageFile>();

// What a phone may load of the built pages: its own page and what that needs. All of it is the
// same in every copy of the app, so nobody has to prove anything to get it.
export async function readBuiltPage(folder: string, target: string): Promise<PageFile | null> {
    const [address = '/'] = target.split('?'); // some apps add something when they open a link
    const name = address === '/' ? 'phone.html' : address.slice(1);
    // No other folder, and no way out of this one.
    if (!/^(phone\.html|logo\.png|assets\/[\w-][\w.-]*)$/.test(name)) return null;
    const type = TYPES[path.extname(name)];
    if (!type) return null;
    const file = path.join(folder, ...name.split('/'));
    const known = files.get(file);
    if (known) return known;
    try {
        const read = { type, body: await fs.readFile(file) };
        // Whoever asked at the same moment gets the same bytes.
        if (!files.has(file)) files.set(file, read);
        return files.get(file)!;
    } catch {
        return null;
    }
}

// During development the pages come from Vite, which this passes on.
export async function readDevPage(server: string, target: string): Promise<PageFile | null> {
    const url = new URL(target === '/' ? '/phone.html' : target, server);
    if (url.origin !== new URL(server).origin) return null;
    const response = await fetch(url);
    if (!response.ok) return null;
    return {
        type: response.headers.get('content-type') ?? 'application/octet-stream',
        body: Buffer.from(await response.arrayBuffer()),
    };
}
