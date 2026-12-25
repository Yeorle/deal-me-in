// The address of a photo or image the app has stored. The main process serves them with
// its own `media://` protocol (electron/media.ts): `file://` does not work in development.
export function mediaUrl(absolutePath: string): string {
    return `media://local/${encodeURIComponent(absolutePath)}`;
}

// Bundled with the app, in public/.
export const DEFAULT_LOGO = './logo.png';
export const DEFAULT_AVATAR = './default_avatar.jpg';
