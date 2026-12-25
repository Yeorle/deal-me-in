import { app, net, protocol } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

// Player photos and projector images are copied into these folders of userData, and
// referenced by absolute path in the database.
const MEDIA_FOLDERS = ['photos', 'projector'] as const;

const MAX_IMPORT_BYTES = 50 * 1024 * 1024;

const isInMediaFolder = (filePath: string, userData: string) =>
    MEDIA_FOLDERS.some((folder) => filePath.startsWith(path.join(userData, folder) + path.sep));

// Copies a file the operator picked and returns the path of the copy.
export function importMedia(sourcePath: string, folder: (typeof MEDIA_FOLDERS)[number]): string {
    let stat: fs.Stats;
    try {
        stat = fs.statSync(sourcePath);
    } catch {
        throw new Error('The selected file could not be read.');
    }
    if (!stat.isFile()) throw new Error('The selected path is not a file.');
    if (stat.size > MAX_IMPORT_BYTES) throw new Error('The selected file is too large.');
    const dir = path.join(app.getPath('userData'), folder);
    fs.mkdirSync(dir, { recursive: true });
    const target = path.join(dir, `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${path.extname(sourcePath)}`);
    fs.copyFileSync(sourcePath, target, fs.constants.COPYFILE_EXCL);
    return target;
}

// Deletes a photo or projector image that is no longer used. Paths come from the
// database, which an imported backup fills, so never touch any other file. A missing
// file is fine; anything else is logged, not worth failing for.
export function deleteMedia(filePath: string | null | undefined) {
    if (!filePath) return;
    if (!isInMediaFolder(path.resolve(filePath), app.getPath('userData'))) {
        console.error('Refusing to delete a file outside the media folders:', filePath);
        return;
    }
    try {
        fs.unlinkSync(filePath);
    } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Failed to delete file:', filePath, e);
    }
}

// The page shows these files through `media://local/<encodeURIComponent(absolutePath)>`:
// Chromium does not load file:// images into a page from the dev server. Must be called
// before the app is ready.
export function registerMediaScheme() {
    protocol.registerSchemesAsPrivileged([
        { scheme: 'media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
    ]);
}

// Serves only the media folders, so the page cannot read arbitrary files.
export function serveMedia() {
    // Resolved like the requested file below, or a data folder behind a symlink would
    // be refused.
    const userData = fs.realpathSync(app.getPath('userData'));
    protocol.handle('media', (request) => {
        try {
            const requested = decodeURIComponent(new URL(request.url).pathname.replace(/^\//, ''));
            // Follow symlinks first: one inside a media folder could point anywhere.
            const filePath = fs.realpathSync(path.resolve(requested));
            if (isInMediaFolder(filePath, userData)) return net.fetch(pathToFileURL(filePath).toString());
        } catch {
            // Malformed address or missing file: nothing to serve.
        }
        return new Response('Forbidden', { status: 403 });
    });
}
