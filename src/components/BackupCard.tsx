import React, { useState } from 'react';
import type { BackupOperationResult } from '../../shared/types';
import { useSettings } from '../i18n/useSettings';
import Button from '../ui/Button';
import Card from '../ui/Card';
import ConfirmationModal from '../ui/ConfirmationModal';

const BackupCard: React.FC = () => {
    const { t } = useSettings();
    const [isBusy, setIsBusy] = useState(false);
    const [isConfirming, setIsConfirming] = useState(false);
    const [status, setStatus] = useState<{ isError: boolean; text: string } | null>(null);

    // Returns the result if it worked. Otherwise says what went wrong, unless the operator
    // changed their mind.
    const run = async (
        action: () => Promise<BackupOperationResult>,
        errorKey: 'settings.backupExportError' | 'settings.backupImportError',
    ): Promise<BackupOperationResult | null> => {
        setIsBusy(true);
        setStatus(null);
        const result = await action().catch((e): BackupOperationResult => {
            console.error('Backup failed', e);
            return { ok: false, error: String(e) };
        });
        setIsBusy(false);
        if (result.canceled) return null;
        if (result.ok) return result;
        setStatus({ isError: true, text: t(errorKey, { error: result.error ?? '' }) });
        return null;
    };

    const handleExport = async () => {
        const result = await run(() => window.api.exportData(), 'settings.backupExportError');
        if (result) {
            setStatus({ isError: false, text: t('settings.backupExportSuccess', { path: result.path ?? '' }) });
        }
    };

    const handleImport = async () => {
        setIsConfirming(false);
        const result = await run(() => window.api.importData(), 'settings.backupImportError');
        if (!result) return;
        setIsBusy(true); // the main process reloads every window in a moment
        setStatus({ isError: false, text: t('settings.backupImportReloading', { path: result.backupPath ?? '' }) });
    };

    return (
        <Card title={t('settings.backup')} description={t('settings.backupDesc')}>
            <div className="flex flex-wrap gap-2">
                <Button variant="primary" onClick={handleExport} disabled={isBusy}>
                    {t('settings.backupExport')}
                </Button>
                <Button onClick={() => setIsConfirming(true)} disabled={isBusy}>
                    {t('settings.backupImport')}
                </Button>
            </div>
            <p
                role="status"
                className={`break-words text-sm ${status ? 'mt-4' : ''} ${status?.isError ? 'font-medium text-danger' : 'text-ink-soft'}`}
            >
                {status?.text}
            </p>

            {isConfirming && (
                <ConfirmationModal
                    onClose={() => setIsConfirming(false)}
                    onConfirm={handleImport}
                    title={t('settings.backupImportConfirmTitle')}
                    message={t('settings.backupImportConfirmMessage')}
                    checkboxLabel={t('settings.backupImportConfirmCheckbox')}
                    confirmButtonText={t('settings.backupImportConfirmButton')}
                    isDestructive
                />
            )}
        </Card>
    );
};

export default BackupCard;
