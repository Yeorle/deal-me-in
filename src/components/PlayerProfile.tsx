import React, { useCallback } from 'react';
import { useParams } from 'react-router-dom';
import type { PlayerProfileData } from '../../shared/types';
import { useLoad } from '../hooks/useLoad';
import { useSettings } from '../i18n/useSettings';
import Earnings from '../ui/Earnings';
import LoadError from '../ui/LoadError';
import Page from '../ui/Page';
import RowLink from '../ui/RowLink';
import Stat from '../ui/Stat';
import Table from '../ui/Table';
import { formatDuration, formatEuropeanDateTime } from '../utils/format';
import { placeLabel } from '../utils/place';
import PlayerForm from './PlayerForm';

const PlayerProfile: React.FC = () => {
    const { t } = useSettings();
    const id = Number(useParams<{ id: string }>().id);
    const profile = useLoad(useCallback(() => window.api.getPlayerProfile(id), [id]));

    return (
        <Page width="medium" back={{ to: '/players', label: t('profile.back') }}>
            {profile.status === 'failed' && <LoadError onRetry={profile.reload} />}
            {profile.status === 'ready' && !profile.data && (
                <p className="text-sm text-ink-muted">{t('profile.notFound')}</p>
            )}
            {profile.status === 'ready' && profile.data && (
                <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
                    <PlayerForm
                        key={id} // another player starts with their own data
                        player={profile.data.player}
                        onSave={async (form) => {
                            await window.api.updatePlayer(id, form);
                            profile.reload();
                        }}
                    />
                    <div className="space-y-6 lg:col-span-2">
                        <Statistics profile={profile.data} />
                        <PlayHistory profile={profile.data} />
                    </div>
                </div>
            )}
        </Page>
    );
};

const Statistics: React.FC<{ profile: PlayerProfileData }> = ({ profile: { stats, earnings_by_currency } }) => {
    const { t, currency } = useSettings();
    // One total per currency: amounts in different currencies cannot be added up.
    const totals = earnings_by_currency.length > 0 ? earnings_by_currency : [{ currency, total: 0 }];
    return (
        <section>
            <h3 className="mb-3 text-micro uppercase text-ink-muted">{t('profile.stats')}</h3>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <Stat label={t('profile.tournamentsPlayed')}>{stats.tournaments}</Stat>
                <Stat label={t('profile.totalPlaytime')}>{formatDuration(stats.total_playtime)}</Stat>
                <Stat label={t('profile.totalEarnings')}>
                    {totals.map((e, i) => (
                        <React.Fragment key={e.currency}>
                            {i > 0 && ' · '}
                            <Earnings amount={e.total} currency={e.currency} />
                        </React.Fragment>
                    ))}
                </Stat>
                <Stat label={t('profile.bestFinish')}>{stats.best_place ? placeLabel(stats.best_place, t) : '–'}</Stat>
                <Stat label={t('profile.wins')}>{stats.wins}</Stat>
                <Stat label={t('profile.cashes')}>{stats.cashes}</Stat>
            </div>
        </section>
    );
};

const PlayHistory: React.FC<{ profile: PlayerProfileData }> = ({ profile: { history } }) => {
    const { t } = useSettings();
    return (
        <section>
            <h3 className="mb-3 text-micro uppercase text-ink-muted">{t('profile.playHistory')}</h3>
            <Table
                columns={[
                    { label: t('profile.colDate') },
                    { label: t('profile.colTournament') },
                    { label: t('profile.colPlace') },
                    { label: t('profile.colPlaytime') },
                    { label: t('profile.colEarnings'), align: 'right' },
                ]}
                empty={t('profile.noHistory')}
            >
                {history.map((h) => (
                    <tr key={h.tournament_id} className="relative transition-colors hover:bg-surface-sunken">
                        <td className="whitespace-nowrap text-ink-soft tabular">
                            {formatEuropeanDateTime(h.start_date)}
                        </td>
                        <td>
                            <RowLink to={`/history/${h.tournament_id}`}>{h.name}</RowLink>
                        </td>
                        <td className="text-ink-soft tabular">{placeLabel(h.place, t)}</td>
                        <td className="text-ink-soft tabular">{formatDuration(h.playtime_sec)}</td>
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
