import { useCallback, useEffect, useState } from 'react';

type Loaded<T> = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; data: T };

const LOADING = { status: 'loading' } as const;

// Loads what a page shows. `load` must stay the same function between renders: declare it
// outside the component, or use useCallback when it depends on something. When it changes,
// what it loaded before is gone at once, and a late answer is ignored.
export function useLoad<T>(load: () => Promise<T>): Loaded<T> & { reload: () => void } {
    const [result, setResult] = useState<{ load: () => Promise<T>; loaded: Loaded<T> }>({ load, loaded: LOADING });
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let isCurrent = true;
        const finish = (loaded: Loaded<T>) => {
            if (isCurrent) setResult({ load, loaded });
        };
        load().then(
            (data) => finish({ status: 'ready', data }),
            (e) => {
                console.error('Failed to load', e);
                finish({ status: 'failed' });
            },
        );
        return () => {
            isCurrent = false;
        };
    }, [load, attempt]);

    const reload = useCallback(() => setAttempt((n) => n + 1), []);
    return { ...(result.load === load ? result.loaded : LOADING), reload };
}
