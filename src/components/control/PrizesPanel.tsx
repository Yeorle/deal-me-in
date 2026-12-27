import React, { useState } from 'react';
import type { TournamentState } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Button from '../../ui/Button';
import Table from '../../ui/Table';
import { placeLabel } from '../../utils/place';
import { paidPlaces } from '../../utils/prizes';
import PrizesDialog from './PrizesDialog';
import PrizeTotals from './PrizeTotals';

const PrizesPanel: React.FC<{ state: TournamentState }> = ({ state }) => {
    const { t, formatMoney } = useSettings();
    const [isChanging, setIsChanging] = useState(false);
    const paid = paidPlaces(state.prizes);

    return (
        <div className="flex flex-wrap items-start gap-6">
            <div className="min-w-72 max-w-xl flex-1">
                <Table
                    columns={[{ label: t('finalize.colPlace') }, { label: t('finalize.colPrize'), align: 'right' }]}
                    empty={t('controlPanel.noPrizes')}
                >
                    {paid.map((prize) => (
                        <tr key={prize.place}>
                            <td className="text-ink-muted">{placeLabel(prize.place, t)}</td>
                            <td className="text-right font-semibold tabular">
                                {formatMoney(prize.amount, state.currency)}
                            </td>
                        </tr>
                    ))}
                </Table>
            </div>
            <div className="min-w-64 max-w-sm flex-1">
                <PrizeTotals state={state} prizes={state.prizes} />
                <Button className="mt-4" onClick={() => setIsChanging(true)}>
                    {t('prizes.change')}
                </Button>
            </div>
            {isChanging && <PrizesDialog state={state} onClose={() => setIsChanging(false)} />}
        </div>
    );
};

export default PrizesPanel;
