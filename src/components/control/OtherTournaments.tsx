import React from 'react';
import { useAction } from '../../hooks/useAction';
import { useLoad } from '../../hooks/useLoad';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import ErrorBanner from '../../ui/ErrorBanner';
import LoadError from '../../ui/LoadError';
import SectionTitle from '../../ui/SectionTitle';
import { formatEuropeanDateTime } from '../../utils/format';

const loadRunning = () => window.api.getRunningTournaments();

// Tournaments that wait in the database while another one, or none, is loaded.
interface OtherTournamentsProps {
    currentId?: number;
    isNothingOpen?: boolean;
}

const OtherTournaments: React.FC<OtherTournamentsProps> = ({ currentId, isNothingOpen }) => {
    const { t } = useSettings();
    const running = useLoad(loadRunning);
    const { error, run, clearError } = useAction();

    if (running.status === 'loading') return null;
    if (running.status === 'failed') {
        return (
            <div className="mt-8 first:mt-0">
                <LoadError onRetry={running.reload} />
            </div>
        );
    }
    const others = running.data.filter((tournament) => tournament.id !== currentId);
    if (others.length === 0) return null;

    return (
        <section className="mt-8 first:mt-0">
            <ErrorBanner message={error} onDismiss={clearError} />
            <SectionTitle>{t('controlPanel.otherRunning')}</SectionTitle>
            <ul className="divide-y divide-line rounded-lg bg-surface shadow-card">
                {others.map((tournament) => (
                    <li key={tournament.id} className="flex items-center justify-between gap-4 px-5 py-3">
                        <div className="min-w-0">
                            <div className="truncate text-sm font-semibold" title={tournament.name}>
                                {tournament.name}
                            </div>
                            <div className="text-xs text-ink-muted tabular">
                                {t('controlPanel.startedAt', {
                                    date: formatEuropeanDateTime(tournament.start_date),
                                })}
                            </div>
                        </div>
                        <Button
                            size={isNothingOpen ? 'md' : 'sm'}
                            variant={isNothingOpen ? 'primary' : 'secondary'}
                            className="shrink-0"
                            aria-label={`${t('controlPanel.switchTo')}: ${tournament.name}`}
                            onClick={() => run(() => window.api.switchTournament(tournament.id))}
                        >
                            {t('controlPanel.switchTo')}
                        </Button>
                    </li>
                ))}
            </ul>
        </section>
    );
};

export default OtherTournaments;
