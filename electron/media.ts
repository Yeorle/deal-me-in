import { app, net, protocol } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { UserError } from './texts';

// Player photos and projector images are kept in these folders of userData, and referenced
// by absolute path in the database.
const MEDIA_FOLDERS = ['photos', 'projector'] as const;

const MAX_IMPORT_BYTES = 50 * 1024 * 1024;
const MAX_PHOTO_BYTES = 1024 * 1024; // the page sends some 50 kB

const isInMediaFolder = (filePath: string, userData: string) =>
    MEDIA_FOLDERS.some((folder) => filePath.startsWith(path.join(userData, folder) + path.sep));

// A path in a media folder that no file has yet.
function newMediaPath(folder: (typeof MEDIA_FOLDERS)[number], extension: string): string {
    const dir = path.join(app.getPath('userData'), folder);
    fs.mkdirSync(dir, { recursive: true });
    return path.join(dir, `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${extension}`);
}

// Copies a file the operator picked and returns the path of the copy.
export function importMedia(sourcePath: string, folder: (typeof MEDIA_FOLDERS)[number]): string {
    let stat: fs.Stats;
    try {
        stat = fs.statSync(sourcePath);
    } catch {
        throw new UserError('file.unreadable');
    }
    if (!stat.isFile()) throw new UserError('file.unreadable');
    if (stat.size > MAX_IMPORT_BYTES) throw new UserError('file.tooLarge');
    const target = newMediaPath(folder, path.extname(sourcePath));
    fs.copyFileSync(sourcePath, target, fs.constants.COPYFILE_EXCL);
    return target;
}

// Stores the photo a page made (src/utils/photo.ts) and returns its path. Anything else than
// a small WebP image is refused.
export function storePhoto(photo: Uint8Array): string {
    if (!(photo instanceof Uint8Array)) throw new Error('A photo must be bytes');
    if (photo.length > MAX_PHOTO_BYTES) throw new Error('This photo is too large');
    const ascii = (start: number, end: number) => String.fromCharCode(...photo.subarray(start, end));
    if (ascii(0, 4) !== 'RIFF' || ascii(8, 12) !== 'WEBP') throw new Error('A photo must be a WebP image');
    const target = newMediaPath('photos', '.webp');
    try {
        fs.writeFileSync(target, photo, { flag: 'wx' });
    } catch (e) {
        deleteMedia(target); // the disk can be full half-way
        throw e;
    }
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
