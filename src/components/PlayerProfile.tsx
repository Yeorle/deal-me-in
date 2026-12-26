import React, { useCallback } from 'react';
import { useParams } from 'react-router-dom';
import type { PlayerProfileData } from '../../shared/types';
import { useLoad } from '../hooks/useLoad';
import { useSettings } from '../i18n/useSettings';
import Earnings from '../ui/Earnings';
import LoadError from '../ui/LoadError';
import Page from '../ui/Page';
import RowLink from '../ui/RowLink';
import SectionTitle from '../ui/SectionTitle';
import Table from '../ui/Table';
import { formatEuropeanDateTime } from '../utils/format';
import { placeLabel } from '../utils/place';
import PlayerForm from './PlayerForm';
import RecordPanel, { Figure } from './RecordPanel';
import RowName from './RowName';

const PlayerProfile: React.FC = () => {
    const { t } = useSettings();
    const id = Number(useParams<{ id: string }>().id);
    const profile = useLoad(useCallback(() => window.api.getPlayerProfile(id), [id]));

    return (
        <Page width="medium" back={{ to: '/players', label: t('profile.back') }}>
            {profile.status === 'failed' && <LoadError onRetry={profile.reload} />}
            {profile.status === 'ready' && !profile.data && (
                <p className="text-lg font-semibold">{t('profile.notFound')}</p>
            )}
            {profile.status === 'ready' && profile.data && (
                <>
                    <PlayerPanel profile={profile.data} />
                    <div className="mt-7 grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
                        <PlayerForm
                            key={id} // another player starts with their own data
                            player={profile.data.player}
                            onSave={async (form) => {
                                await window.api.updatePlayer(id, form);
                                profile.reload();
                            }}
                        />
                        <div className="min-w-0 lg:col-span-2">
                            <PlayHistory profile={profile.data} />
                        </div>
                    </div>
                </>
            )}
        </Page>
    );
};

const PlayerPanel: React.FC<{ profile: PlayerProfileData }> = ({ profile }) => {
    const { t, currency, formatDuration } = useSettings();
    const { player, stats, earnings_by_currency } = profile;
    // One total per currency: amounts in different currencies cannot be added up.
    const totals = earnings_by_currency.length > 0 ? earnings_by_currency : [{ currency, total: 0 }];
    return (
        <RecordPanel
            person={{
                avatarName: player.name,
                photoPath: player.photo_path,
                name: player.name,
                note: player.nickname,
            }}
        >
            <dl className="flex gap-x-9">
                <Figure label={t('profile.wins')} large>
                    {stats.wins}
                </Figure>
                <Figure label={t('profile.cashes')} large>
                    {stats.cashes}
                </Figure>
                <Figure label={t('profile.bestFinish')} large>
                    {stats.best_place ? placeLabel(stats.best_place, t) : '–'}
                </Figure>
            </dl>
            <dl className="flex w-full flex-wrap gap-x-9 gap-y-3 border-t border-panel-raised pt-4">
                <Figure label={t('profile.tournamentsPlayed')}>{stats.tournaments}</Figure>
                <Figure label={t('profile.totalPlaytime')}>{formatDuration(stats.total_playtime)}</Figure>
                <Figure label={t('profile.totalEarnings')}>
                    {/* The colours of a profit and a loss cannot be read on the panel. */}
                    <span className="flex flex-wrap gap-x-5 [&_span]:font-semibold">
                        {totals.map((e) => (
                            <Earnings key={e.currency} amount={e.total} currency={e.currency} isPlain />
                        ))}
                    </span>
                </Figure>
            </dl>
        </RecordPanel>
    );
};

const PlayHistory: React.FC<{ profile: PlayerProfileData }> = ({ profile: { history } }) => {
    const { t, formatDuration } = useSettings();
    return (
        <section>
            <SectionTitle>{t('profile.playHistory')}</SectionTitle>
            <Table
                columns={[
                    { label: t('profile.colTournament') },
                    { label: t('profile.colPlace'), align: 'right' },
                    { label: t('profile.colPlaytime'), align: 'right', className: 'whitespace-nowrap' },
                    { label: t('profile.colEarnings'), align: 'right', className: 'whitespace-nowrap' },
                ]}
                empty={t('profile.noHistory')}
            >
                {history.map((h) => (
                    <tr key={h.tournament_id} className="relative transition-colors hover:bg-surface-raised">
                        <td className="w-full">
                            <div className="flex">
                                <RowName title={h.name} note={formatEuropeanDateTime(h.start_date)}>
                                    <RowLink to={`/history/${h.tournament_id}`}>{h.name}</RowLink>
                                </RowName>
                            </div>
                        </td>
                        <td
                            className={`whitespace-nowrap text-right tabular ${h.prize > 0 ? 'font-bold' : 'text-ink-soft'}`}
                        >
                            {placeLabel(h.place, t)}
                        </td>
                        <td className="whitespace-nowrap text-right text-ink-soft tabular">
                            {formatDuration(h.playtime_sec)}
                        </td>
                        <td className="text-right">
                            <Earnings amount={h.prize - h.entry_fee} currency={h.currency} />
                        </td>
                    </tr>
                ))}
            </Table>
        </section>
    );
};

export default PlayerProfile;
