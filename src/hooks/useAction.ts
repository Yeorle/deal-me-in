import { useCallback, useState } from 'react';
import type { TranslationKey } from '../i18n/translations';
import { useSettings } from '../i18n/useSettings';

// Runs something the operator asked for and keeps the message to show if it fails.
// During a live night a failure that only reaches the console looks like success.
export function useAction(message: TranslationKey = 'common.error') {
    const { t } = useSettings();
    const [hasFailed, setHasFailed] = useState(false);

    const run = useCallback(async (action: () => Promise<unknown>): Promise<boolean> => {
        setHasFailed(false);
        try {
            await action();
            return true;
        } catch (e) {
            console.error('Action failed', e);
            setHasFailed(true);
            return false;
        }
    }, []);

    const clearError = useCallback(() => setHasFailed(false), []);
    return { error: hasFailed ? t(message) : null, run, clearError };
}
