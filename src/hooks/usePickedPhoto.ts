import { useEffect, useState } from 'react';

// A photo that was picked but not saved yet. It needs an address of its own to be shown:
// the app only serves the photos it has stored.
export function usePickedPhoto() {
    const [picked, setPicked] = useState<{ path: string; url: string } | null>(null);

    useEffect(() => {
        if (!picked) return undefined;
        return () => URL.revokeObjectURL(picked.url);
    }, [picked]);

    return {
        path: picked?.path,
        url: picked?.url ?? null,
        pick: (file: File) => setPicked({ path: window.api.getPathForFile(file), url: URL.createObjectURL(file) }),
        clear: () => setPicked(null),
    };
}
