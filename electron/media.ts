import { app } from 'electron';
import path from 'node:path';
import fs from 'node:fs';

// Player photos and projector images are copied into these folders of userData, and
// referenced by absolute path in the database.
export const MEDIA_FOLDERS = ['photos', 'projector'] as const;

export function isManagedMedia(filePath: string): boolean {
    const resolved = path.resolve(filePath);
    return MEDIA_FOLDERS.some((folder) => resolved.startsWith(path.join(app.getPath('userData'), folder) + path.sep));
}

// Deletes a photo or projector image that is no longer used. Paths come from the
// database, which an imported backup fills, so never touch any other file. A missing
// file is fine; anything else is logged, not worth failing for.
export function deleteMedia(filePath: string | null | undefined) {
    if (!filePath) return;
    if (!isManagedMedia(filePath)) {
        console.error('Refusing to delete a file outside the media folders:', filePath);
        return;
    }
    try {
        fs.unlinkSync(filePath);
    } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Failed to delete file:', filePath, e);
    }
}
