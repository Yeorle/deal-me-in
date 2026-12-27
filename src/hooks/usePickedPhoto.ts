import { useEffect, useRef, useState } from 'react';
import { shrinkPhoto } from '../utils/photo';

// What a form does with the photo of a player: nothing, replace it, or remove it. Nothing
// happens before the form is saved.
export function usePickedPhoto() {
    // Null stands for removing. A new photo needs an address of its own to be shown: the app
    // only serves the photos it has stored.
    const [change, setChange] = useState<{ bytes: Uint8Array; url: string } | null>();
    const [isReading, setIsReading] = useState(false);
    const reading = useRef<File | null>(null); // reading any other file was given up

    useEffect(() => {
        if (!change) return undefined;
        return () => URL.revokeObjectURL(change.url);
    }, [change]);

    const decide = (decision: null | undefined) => {
        reading.current = null;
        setIsReading(false);
        setChange(decision);
    };

    return {
        // For PlayerForm.photo.
        value: change && change.bytes,
        url: change?.url ?? null,
        // Saving has to wait, or the photo would be left out.
        isReading,
        // Fails when the file is not a picture; whatever was chosen before stays.
        pick: async (file: File) => {
            reading.current = file;
            setIsReading(true);
            try {
                const photo = await shrinkPhoto(file);
                const bytes = new Uint8Array(await photo.arrayBuffer());
                if (reading.current === file) setChange({ bytes, url: URL.createObjectURL(photo) });
            } catch (e) {
                if (reading.current === file) throw e;
            } finally {
                if (reading.current === file) setIsReading(false);
            }
        },
        remove: () => decide(null),
        clear: () => decide(undefined),
    };
}
