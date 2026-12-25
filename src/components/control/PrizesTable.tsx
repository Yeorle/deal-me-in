import React from 'react';
import type { Prize } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Table from '../../ui/Table';
import { placeLabel } from '../../utils/place';
import { paidPlaces } from '../../utils/prizes';

const PrizesTable: React.FC<{ prizes: Prize[]; currency?: string }> = ({ prizes, currency }) => {
    const { t, formatMoney } = useSettings();
    const paid = paidPlaces(prizes);
    const total = paid.reduce((sum, prize) => sum + prize.amount, 0);

    return (
        <Table
            columns={[{ label: t('finalize.colPlace') }, { label: t('finalize.colPrize'), align: 'right' }]}
            empty={t('controlPanel.noPrizes')}
        >
            {paid.length === 0
                ? []
                : [
                      ...paid.map((prize) => (
                          <tr key={prize.place}>
                              <td className="text-ink-muted">{placeLabel(prize.place, t)}</td>
                              <td className="text-right font-medium tabular">{formatMoney(prize.amount, currency)}</td>
                          </tr>
                      )),
                      <tr key="total" className="bg-surface-raised">
                          <td className="text-ink-muted">{t('creator.total')}</td>
                          <td className="text-right font-medium tabular">{formatMoney(total, currency)}</td>
                      </tr>,
                  ]}
        </Table>
    );
};

export default PrizesTable;
