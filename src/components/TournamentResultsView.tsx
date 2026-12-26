import React, { useCallback } from 'react';
import { useParams } from 'react-router-dom';
import type { TournamentResultsData } from '../../shared/types';
import { useLoad } from '../hooks/useLoad';
import { useSettings } from '../i18n/useSettings';
import Avatar from '../ui/Avatar';
import Earnings from '../ui/Earnings';
import LoadError from '../ui/LoadError';
import Page from '../ui/Page';
import RowLink from '../ui/RowLink';
import Stat from '../ui/Stat';
import Table from '../ui/Table';
import { formatDuration, formatEuropeanDateTime } from '../utils/format';
import { placeLabel } from '../utils/place';

const TournamentResultsView: React.FC = () => {
    const { t } = useSettings();
    const id = Number(useParams<{ id: string }>().id);
    const results = useLoad(useCallback(() => window.api.getTournamentResults(id), [id]));

    return (
        <Page width="medium" back={{ to: '/history', label: t('history.back') }}>
            {results.status === 'failed' && <LoadError onRetry={results.reload} />}
            {results.status === 'ready' &&
                (results.data ? (
                    <Results {...results.data} />
                ) : (
                    <p className="text-sm text-ink-muted">{t('history.notFound')}</p>
                ))}
        </Page>
    );
};

const Results: React.FC<TournamentResultsData> = ({ tournament, results }) => {
    const { t, formatMoney } = useSettings();
    const money = (n: number) => formatMoney(n, tournament.currency);
    const prizePool = results.reduce((sum, r) => sum + r.prize, 0);
    const duration = results.reduce((max, r) => Math.max(max, r.playtime_sec), 0);

    return (
        <>
            <h2 className="mb-1 text-xl font-semibold tracking-tight">{tournament.name}</h2>
            <div className="mb-6 text-sm text-ink-muted tabular">{formatEuropeanDateTime(tournament.start_date)}</div>

            <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-5">
                <Stat label={t('history.structure')}>{tournament.structure_name || '–'}</Stat>
                <Stat label={t('history.entrants')}>{results.length || '–'}</Stat>
                <Stat label={t('history.entryFee')}>{money(tournament.entry_fee)}</Stat>
                <Stat label={t('history.prizePool')}>{results.length > 0 ? money(prizePool) : '–'}</Stat>
                <Stat label={t('history.duration')}>{results.length > 0 ? formatDuration(duration) : '–'}</Stat>
            </div>

            <h3 className="mb-3 text-micro uppercase text-ink-muted">{t('history.rankings')}</h3>
            <Table
                columns={[
                    { label: t('history.colPlace'), className: 'w-20' },
                    { label: t('history.colPlayer') },
                    { label: t('history.colPlaytime') },
                    { label: t('history.colPrize'), align: 'right' },
                    { label: t('history.colEarnings'), align: 'right' },
                ]}
                empty={t('history.noResults')}
            >
                {results.map((r) => (
                    <tr key={r.player_id} className="relative transition-colors hover:bg-surface-sunken">
                        <td className="text-ink-muted tabular">{placeLabel(r.place, t)}</td>
                        <td>
                            <div className="flex items-center gap-2.5">
                                <Avatar name={r.is_deleted ? null : r.name} photoPath={r.photo_path} />
                                {r.is_deleted || !r.name ? (
                                    <span className="italic text-ink-muted">{t('common.deletedPlayer')}</span>
                                ) : (
                                    <RowLink to={`/players/${r.player_id}`}>{r.name}</RowLink>
                                )}
                            </div>
                        </td>
                        <td className="text-ink-soft tabular">{formatDuration(r.playtime_sec)}</td>
                        <td className="text-right text-ink-soft tabular">{money(r.prize)}</td>
                        <td className="text-right">
                            <Earnings amount={r.prize - r.entry_fee} currency={tournament.currency} />
                        </td>
                    </tr>
                ))}
            </Table>
        </>
    );
};

export default TournamentResultsView;
