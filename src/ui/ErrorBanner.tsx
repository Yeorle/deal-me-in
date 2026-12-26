import React from 'react';
import { useSettings } from '../i18n/useSettings';

interface ErrorBannerProps {
    message: string | null;
    // Leave out for a problem that is still there: it cannot be dismissed.
    onDismiss?: () => void;
}

const ErrorBanner: React.FC<ErrorBannerProps> = ({ message, onDismiss }) => {
    const { t } = useSettings();
    if (!message) return null;
    return (
        <div
            role="alert"
            className="mb-4 flex items-start justify-between gap-4 rounded border border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
        >
            <span className="min-w-0 break-words">{message}</span>
            {onDismiss && (
                <button type="button" onClick={onDismiss} className="shrink-0 font-semibold underline">
                    {t('common.close')}
                </button>
            )}
        </div>
    );
};

export default ErrorBanner;
