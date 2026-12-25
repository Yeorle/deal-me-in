import React from 'react';
import type { Prize } from '../../../shared/types';
import { useSettings } from '../../i18n/useSettings';
import Table from '../../ui/Table';
import { formatCurrencyWith } from '../../utils/format';
import { placeLabel } from '../../utils/place';
import { paidPlaces } from '../../utils/prizes';

const PrizesTable: React.FC<{ prizes: Prize[]; currency?: string }> = ({ prizes, currency }) => {
    const { t, language, currency: settingsCurrency } = useSettings();
    // The currency the tournament was created with, whatever the settings say now.
    const money = (amount: number) => formatCurrencyWith(amount, currency ?? settingsCurrency, language);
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
                              <td className="text-right font-medium tabular">{money(prize.amount)}</td>
                          </tr>
                      )),
                      <tr key="total" className="bg-surface-raised">
                          <td className="text-ink-muted">{t('creator.total')}</td>
                          <td className="text-right font-medium tabular">{money(total)}</td>
                      </tr>,
                  ]}
        </Table>
    );
};

export default PrizesTable;
