// The app shows photos at 72 px at most. This is enough for screens that show everything
// three times as large.
const MAX_SIDE = 400;

// The size a photo is stored in: the whole picture, never larger than it was.
export function fitPhoto(width: number, height: number) {
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// Makes the small copy of a photo that the app keeps. A photo of a phone has 12 megapixels or
// more, and a list of players would need gigabytes to show them. The copy has no place and
// time in it either. WebP keeps transparent parts.
//
// An <img> reads everything the app can show, SVG included, and turns the photo the way the
// phone was held. Throws when the file is not a picture, or one in a format the browser does
// not know, such as HEIC.
export async function shrinkPhoto(file: Blob): Promise<Blob> {
    const url = URL.createObjectURL(file);
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        if (!image.naturalWidth) throw new Error('This picture has no size');
        const { width, height } = fitPhoto(image.naturalWidth, image.naturalHeight);
        const canvas = new OffscreenCanvas(width, height);
        const context = canvas.getContext('2d')!;
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, width, height);
        return await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 });
    } finally {
        URL.revokeObjectURL(url);
    }
}
