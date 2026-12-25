import { useCallback, useState } from 'react';
import type { TranslationKey } from '../i18n/translations';
import { useSettings } from '../i18n/useSettings';

// The main process marks messages that are meant for the operator (UserError in
// electron/texts.ts). Electron only passes on the error as a text.
const explanationOf = (e: unknown) => /: UserError: ([^]+)$/.exec(String(e))?.[1];

// Runs something the operator asked for and keeps the message to show if it fails.
// During a live night a failure that only reaches the console looks like success.
export function useAction(message: TranslationKey = 'common.error') {
    const { t } = useSettings();
    const [failure, setFailure] = useState<{ explanation?: string } | null>(null);

    const run = useCallback(async (action: () => Promise<unknown>): Promise<boolean> => {
        setFailure(null);
        try {
            await action();
            return true;
        } catch (e) {
            console.error('Action failed', e);
            setFailure({ explanation: explanationOf(e) });
            return false;
        }
    }, []);

    const clearError = useCallback(() => setFailure(null), []);
    return { error: failure && (failure.explanation ?? t(message)), run, clearError };
}
