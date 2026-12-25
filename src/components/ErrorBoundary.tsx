import React from 'react';
import { useSettings } from '../i18n/useSettings';

// Leave the page that failed, or it would fail again. The projector and the structure
// editor have only one page.
function reload() {
    if (!/^#\/(projector$|structure-editor)/.test(window.location.hash)) window.location.hash = '#/';
    window.location.reload();
}

const CrashedScreen: React.FC = () => {
    const { t } = useSettings();
    return (
        <div
            role="alert"
            className="h-screen flex flex-col items-center justify-center gap-4 bg-surface p-8 text-center text-ink"
        >
            <h1 className="text-lg font-semibold">{t('crash.title')}</h1>
            <p className="max-w-md text-sm text-ink-soft">{t('crash.message')}</p>
            <button
                type="button"
                onClick={reload}
                className="px-4 py-2 rounded text-sm font-medium bg-accent text-white hover:bg-accent-600 transition-colors"
            >
                {t('crash.reload')}
            </button>
        </div>
    );
};

// Without this, one component that fails to render leaves the whole window empty
// while the clock keeps running in the main process.
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
    override state = { hasError: false };

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    override componentDidCatch(error: Error, info: React.ErrorInfo) {
        console.error('A screen failed to render', error, info.componentStack);
    }

    override render() {
        return this.state.hasError ? <CrashedScreen /> : this.props.children;
    }
}

export default ErrorBoundary;
