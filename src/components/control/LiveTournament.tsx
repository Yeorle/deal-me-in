import React, { useState } from 'react';
import type { TournamentState } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Choice from '../../ui/Choice';
import { inputClass } from '../../ui/inputClass';
import ClockPanel from './ClockPanel';
import LevelsTable from './LevelsTable';
import PrizesTable from './PrizesTable';
import SeatingPanel from './SeatingPanel';

type Tab = 'players' | 'structure' | 'prizes';

const LiveTournament: React.FC<{ state: TournamentState }> = ({ state }) => {
    const { t } = useSettings();
    const [tab, setTab] = useState<Tab>('players');
    const [search, setSearch] = useState('');

    return (
        <>
            <ClockPanel state={state} />

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <Choice<Tab>
                    label={t('controlPanel.views')}
                    options={[
                        { value: 'players', label: t('controlPanel.menuPlayers') },
                        { value: 'structure', label: t('controlPanel.menuStructure') },
                        { value: 'prizes', label: t('controlPanel.menuPrizes') },
                    ]}
                    value={tab}
                    onChange={setTab}
                />
                {tab === 'players' && (
                    <input
                        type="search"
                        aria-label={t('manage.searchPlaceholder')}
                        placeholder={t('manage.searchPlaceholder')}
                        className={`${inputClass} min-w-48 max-w-xs flex-1`}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                )}
            </div>
            {tab === 'players' && <SeatingPanel state={state} search={search} />}
            {tab === 'structure' && <LevelsTable levels={state.levels} currentIndex={state.currentLevelIndex} />}
            {tab === 'prizes' && <PrizesTable prizes={state.prizes} currency={state.currency} />}
        </>
    );
};

export default LiveTournament;
