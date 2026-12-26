import React from 'react';
import { useSettings } from '../i18n/useSettings';
import Button from '../ui/Button';

// Leave the page that failed, or it would fail again. The projector and the structure
// editor have only one page.
function reload() {
    if (!/^#\/(projector$|structure-editor)/.test(window.location.hash)) window.location.hash = '#/';
    window.location.reload();
}

const CrashedScreen: React.FC = () => {
    const { t } = useSettings();
    return (
        <div className="flex h-screen items-center justify-center bg-surface-sunken p-6 font-sans text-ink">
            <div role="alert" className="max-w-md rounded-lg bg-surface p-8 text-center shadow-card">
                <h1 className="text-xl font-bold tracking-tight">{t('crash.title')}</h1>
                <p className="mb-6 mt-2 text-sm text-ink-soft">{t('crash.message')}</p>
                <Button variant="primary" onClick={reload}>
                    {t('crash.reload')}
                </Button>
            </div>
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
