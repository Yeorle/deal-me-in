import React from 'react';
import { useSettings } from '../i18n/useSettings';
import Button from './Button';

// For a page whose data could not be loaded. It must not look like a page without data.
const LoadError: React.FC<{ onRetry: () => void }> = ({ onRetry }) => {
    const { t } = useSettings();
    return (
        <div
            role="alert"
            className="flex items-center justify-between gap-4 rounded border border-danger bg-danger-soft px-4 py-3 text-sm text-danger"
        >
            {t('common.loadFailed')}
            <Button size="sm" onClick={onRetry}>
                {t('common.retry')}
            </Button>
        </div>
    );
};

export default LoadError;
