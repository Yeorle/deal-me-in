import { useCallback, useState } from 'react';
import { useSettings } from '../i18n/useSettings';

// Runs something the operator asked for and keeps the message to show if it fails.
// During a live night a failure that only reaches the console looks like success.
export function useAction() {
    const { t } = useSettings();
    const [error, setError] = useState<string | null>(null);

    const run = useCallback(
        async (action: () => Promise<unknown>): Promise<boolean> => {
            setError(null);
            try {
                await action();
                return true;
            } catch (e) {
                console.error('Action failed', e);
                setError(t('common.error'));
                return false;
            }
        },
        [t],
    );

    const clearError = useCallback(() => setError(null), []);
    return { error, run, clearError };
}
