import { useEffect, useState } from 'react';
import type { ProjectorView } from '../../shared/types';

// What the projector shows, or null while it is closed. Its window can also be closed on its own.
export function useProjectorView(): ProjectorView | null {
    const [view, setView] = useState<ProjectorView | null>(null);
    useEffect(() => {
        // An answer that arrives after a newer announcement is out of date.
        let isSuperseded = false;
        const unsubscribe = window.api.onProjectorView((next) => {
            isSuperseded = true;
            setView(next);
        });
        window.api.getProjectorView().then(
            (current) => {
                if (!isSuperseded) setView(current);
            },
            (e) => console.error('Failed to query the projector', e),
        );
        return () => {
            isSuperseded = true;
            unsubscribe();
        };
    }, []);
    return view;
}
