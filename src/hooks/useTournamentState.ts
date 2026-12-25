import { useCallback, useEffect, useState } from 'react';
import type { TournamentState } from '../../shared/types';

// The tournament as the main process last announced it. Null until it has arrived, which is
// not the same as no tournament running (`isActive` is false).
export function useTournamentState() {
    const [state, setState] = useState<TournamentState | null>(null);
    const [hasFailed, setHasFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        // An answer that arrives after a newer announcement is out of date.
        let isSuperseded = false;
        const unsubscribe = window.api.onTournamentState((next) => {
            isSuperseded = true;
            setState(next);
        });
        window.api.getTournamentState().then(
            (current) => {
                if (!isSuperseded) setState(current);
            },
            (e) => {
                console.error('Failed to load the tournament', e);
                if (!isSuperseded) setHasFailed(true);
            },
        );
        return () => {
            isSuperseded = true;
            unsubscribe();
        };
    }, [attempt]);

    const reload = useCallback(() => {
        setHasFailed(false);
        setAttempt((n) => n + 1);
    }, []);
    return { state, hasFailed: hasFailed && !state, reload };
}
