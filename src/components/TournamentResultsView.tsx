import React, { useCallback } from 'react';
import { useParams } from 'react-router-dom';
import type { TournamentResultRow, TournamentResultsData } from '../../shared/types';
import { useLoad } from '../hooks/useLoad';
import { useSettings } from '../i18n/useSettings';
import Avatar from '../ui/Avatar';
import Earnings from '../ui/Earnings';
import LoadError from '../ui/LoadError';
import Page from '../ui/Page';
import RowLink from '../ui/RowLink';
import SectionTitle from '../ui/SectionTitle';
import Table from '../ui/Table';
import { formatEuropeanDateTime } from '../utils/format';
import { placeLabel } from '../utils/place';
import RecordPanel, { Figure } from './RecordPanel';
import RowName from './RowName';

// Empty for a deleted player.
const nameOf = (r: TournamentResultRow) => (r.is_deleted ? null : r.name || null);

const TournamentResultsView: React.FC = () => {
    const { t } = useSettings();
    const id = Number(useParams<{ id: string }>().id);
    const results = useLoad(useCallback(() => window.api.getTournamentResults(id), [id]));

    return (
        <Page back={{ to: '/history', label: t('history.back') }}>
            {results.status === 'failed' && <LoadError onRetry={results.reload} />}
            {results.status === 'ready' &&
                (results.data ? (
                    <Results {...results.data} />
                ) : (
                    <p className="text-lg font-semibold">{t('history.notFound')}</p>
                ))}
        </Page>
    );
};

const Results: React.FC<TournamentResultsData> = ({ tournament, results }) => {
    const { t, tn, formatMoney, formatDuration } = useSettings();
    const bought = (r: TournamentResultRow) =>
        [
            r.rebuys > 0 && tn(r.rebuys, 'offers.rebuyCount', 'offers.rebuysCount'),
            r.add_ons > 0 && tn(r.add_ons, 'offers.addOnCount', 'offers.addOnsCount'),
        ]
            .filter(Boolean)
            .join(', ') || undefined;
    const money = (n: number) => formatMoney(n, tournament.currency);
    const prizePool = results.reduce((sum, r) => sum + r.prize, 0);
    const winner = results.find((r) => r.place === 1); // there is none when it was archived without results
    const duration = results.reduce((max, r) => Math.max(max, r.playtime_sec), 0);

    return (
        <>
            <div className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <h2 className="min-w-0 break-words text-2xl font-bold tracking-tight">{tournament.name}</h2>
                <span className="text-sm text-ink-muted tabular">{formatEuropeanDateTime(tournament.start_date)}</span>
            </div>

            <RecordPanel
                person={
                    winner && {
                        avatarName: nameOf(winner),
                        photoPath: winner.photo_path,
                        label: t('history.colWinner'),
                        name: nameOf(winner) ?? t('common.deletedPlayer'),
                        note: winner.prize > 0 && (
                            <>
                                {t('history.colPrize')}{' '}
                                <span className="font-semibold text-white tabular">{money(winner.prize)}</span>
                            </>
                        ),
                    }
                }
            >
                <dl className="flex min-w-0 flex-wrap gap-x-7 gap-y-3">
                    <Figure label={t('history.structure')}>
                        <div className="max-w-56 truncate" title={tournament.structure_name ?? undefined}>
                            {tournament.structure_name || '–'}
                        </div>
                    </Figure>
                    <Figure label={t('history.entrants')}>{results.length || '–'}</Figure>
                    <Figure label={t('history.entryFee')}>{money(tournament.entry_fee)}</Figure>
                    <Figure label={t('history.prizePool')}>{results.length > 0 ? money(prizePool) : '–'}</Figure>
                    <Figure label={t('history.duration')}>{results.length > 0 ? formatDuration(duration) : '–'}</Figure>
                </dl>
            </RecordPanel>

            <SectionTitle className="mb-2.5 mt-7">{t('history.rankings')}</SectionTitle>
            <Table
                isDense
                columns={[
                    { label: t('history.colPlace') },
                    { label: t('history.colPlayer') },
                    { label: t('history.colPlaytime'), align: 'right', className: 'lg:whitespace-nowrap' },

                    { label: t('history.colPrize'), align: 'right' },
                    { label: t('history.colEarnings'), align: 'right', className: 'whitespace-nowrap' },
                ]}
                empty={t('history.noResults')}
            >
                {results.map((r) => {
                    const name = nameOf(r);
                    const isPaid = r.prize > 0;
                    return (
                        <tr key={r.player_id} className="relative transition-colors hover:bg-surface-raised">
                            <td className={`whitespace-nowrap tabular ${isPaid ? 'font-bold' : 'text-ink-muted'}`}>
                                {placeLabel(r.place, t)}
                            </td>
                            <td className="w-full">
                                <div className="flex items-center gap-3">
                                    <Avatar name={name} photoPath={r.photo_path} />
                                    <RowName title={name} note={bought(r)}>
                                        {name ? (
                                            <RowLink to={`/players/${r.player_id}`}>{name}</RowLink>
                                        ) : (
                                            <span className="italic text-ink-muted">{t('common.deletedPlayer')}</span>
                                        )}
                                    </RowName>
                                </div>
                            </td>
                            <td className="whitespace-nowrap text-right text-ink-soft tabular">
                                {formatDuration(r.playtime_sec)}
                            </td>
                            <td
                                className={`whitespace-nowrap text-right tabular ${isPaid ? 'font-bold' : 'text-ink-muted'}`}
                            >
                                {money(r.prize)}
                            </td>
                            <td className="text-right">
                                <Earnings
                                    amount={r.prize - r.entry_fee - r.extra_paid}
                                    currency={tournament.currency}
                                />
                            </td>
                        </tr>
                    );
                })}
            </Table>
        </>
    );
};

export default TournamentResultsView;
