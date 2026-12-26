/**
 * Restore another OjorDesk database file.
 * Standalone: any role. Cloud / LAN: admin only.
 * Opened as a dialog from the menu.
 * The program saves a copy of this PC before loading; the dialog shows the exact path.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_SETTING_KEYS, parseDeployMode, type DeployMode } from '@paie/shared';
import { Button, Dialog, Icons, useFlashMsg } from '../../components/ui';
import { desktopBootstrap } from '../../config/env';
import { queryAll } from '../../db/client';
import { useAuth } from '../auth/types';
import { backupAvailable, resolveRestoreCopyPath } from './dbBackup';
import { closeBackupDialogs } from './backupDialogs';

export function AdminRestoreDialog({ open }: { open: boolean }) {
  const { t } = useTranslation();
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const { setMsg, setMsgTone } = useFlashMsg();
  const [deployMode, setDeployMode] = useState<DeployMode | null>(null);
  const canRestore = isAdmin || deployMode === 'standalone';
  const [busy, setBusy] = useState(false);
  const [copyPath, setCopyPath] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCopyPath(null);
    void (async () => {
      try {
        const rows = await queryAll<{ value_plain: string | null }>(
          `SELECT value_plain FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
          [APP_SETTING_KEYS.deployMode],
        );
        setDeployMode(parseDeployMode(rows[0]?.value_plain, desktopBootstrap.deployMode));
      } catch {
        setDeployMode(desktopBootstrap.deployMode);
      }
      try {
        setCopyPath(await resolveRestoreCopyPath());
      } catch {
        setCopyPath(null);
      }
    })();
  }, [open]);

  async function onRestoreConfirm() {
    if (!canRestore || busy) return;
    setBusy(true);
    try {
      const { restoreDatabaseFromFile } = await import('./dbBackup');
      if (!backupAvailable()) {
        setMsg(t('admin.backupBrowserOnly'));
        setMsgTone('error');
        return;
      }
      const report = await restoreDatabaseFromFile(copyPath);
      if (!report) {
        setMsg(t('common.cancel'));
        setMsgTone('ok');
        return;
      }
      closeBackupDialogs();
      const saved = report.safetyCopyPath || copyPath || '';
      setMsg(saved ? t('admin.restoreOkPath', { path: saved }) : t('admin.restoreOk'));
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      title={t('admin.restoreConfirmTitle')}
      onClose={() => {
        if (!busy) closeBackupDialogs();
      }}
      wide
      footer={
        <>
          <Button
            icon={Icons.cancel}
            variant="secondary"
            disabled={busy}
            onClick={() => closeBackupDialogs()}
          >
            {t('common.cancel')}
          </Button>
          {canRestore ? (
            <Button
              icon={Icons.restore}
              variant="primary"
              disabled={busy || deployMode == null}
              onClick={() => void onRestoreConfirm()}
            >
              {t('admin.restorePickFile')}
            </Button>
          ) : null}
        </>
      }
    >
      {deployMode == null ? (
        <p className="text-xs text-ink-secondary">{t('common.loading')}</p>
      ) : canRestore ? (
        <div className="space-y-2 text-xs text-ink-secondary">
          <p>{t('admin.restoreConfirmBody')}</p>
          <p className="font-semibold text-navy">{t('admin.restoreCopyHere')}</p>
          {copyPath ? (
            <p
              dir="ltr"
              className="break-all rounded-sm border border-desk bg-desk-sunken px-2 py-1.5 font-mono text-[12px] text-ink"
            >
              {copyPath}
            </p>
          ) : (
            <p>{backupAvailable() ? t('common.loading') : t('admin.backupBrowserOnly')}</p>
          )}
          <p>{t('admin.restorePickHint')}</p>
        </div>
      ) : (
        <p className="text-xs text-ink-secondary">{t('admin.restoreAdminOnly')}</p>
      )}
    </Dialog>
  );
}
