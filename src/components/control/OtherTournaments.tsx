import React from 'react';
import { useAction } from '../../hooks/useAction';
import { useLoad } from '../../hooks/useLoad';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import ErrorBanner from '../../ui/ErrorBanner';
import LoadError from '../../ui/LoadError';
import { formatEuropeanDateTime } from '../../utils/format';

const loadRunning = () => window.api.getRunningTournaments();

// Tournaments that wait in the database while another one, or none, is loaded.
const OtherTournaments: React.FC<{ currentId?: number }> = ({ currentId }) => {
    const { t } = useSettings();
    const running = useLoad(loadRunning);
    const { error, run, clearError } = useAction();

    if (running.status === 'loading') return null;
    if (running.status === 'failed') {
        return (
            <div className="mt-4">
                <LoadError onRetry={running.reload} />
            </div>
        );
    }
    const others = running.data.filter((tournament) => tournament.id !== currentId);
    if (others.length === 0) return null;

    return (
        <section className="mt-4">
            <ErrorBanner message={error} onDismiss={clearError} />
            <div className="rounded border border-line bg-surface">
                <h3 className="border-b border-line px-5 py-3 text-micro uppercase text-ink-muted">
                    {t('controlPanel.otherRunning')}
                </h3>
                <ul className="divide-y divide-line">
                    {others.map((tournament) => (
                        <li key={tournament.id} className="flex items-center justify-between gap-4 px-5 py-3">
                            <div className="min-w-0">
                                <div className="truncate text-sm font-medium">{tournament.name}</div>
                                <div className="text-xs text-ink-muted tabular">
                                    {t('controlPanel.startedAt', {
                                        date: formatEuropeanDateTime(tournament.start_date),
                                    })}
                                </div>
                            </div>
                            <Button
                                size="sm"
                                aria-label={`${t('controlPanel.switchTo')}: ${tournament.name}`}
                                onClick={() => run(() => window.api.switchTournament(tournament.id))}
                            >
                                {t('controlPanel.switchTo')}
                            </Button>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
};

export default OtherTournaments;
