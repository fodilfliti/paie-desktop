/**
 * Restore another OjorDesk database file.
 * Standalone: any role. Cloud / LAN: admin only.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_SETTING_KEYS, parseDeployMode, type DeployMode } from '@paie/shared';
import {
  Button,
  CommandBar,
  CommandSep,
  Dialog,
  PageFrame,
  Section,
  useFlashMsg,
  Icons,
} from '../../components/ui';
import { desktopBootstrap } from '../../config/env';
import { queryAll } from '../../db/client';
import { useAuth } from '../auth/types';
import { backupAvailable } from './dbBackup';

export function AdminRestorePage() {
  const { t } = useTranslation();
  const { go, hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const { setMsg, setMsgTone } = useFlashMsg();
  const [deployMode, setDeployMode] = useState<DeployMode | null>(null);
  const canRestore = isAdmin || deployMode === 'standalone';
  const [busy, setBusy] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);

  useEffect(() => {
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
    })();
  }, []);

  async function onRestoreConfirm() {
    if (!canRestore) return;
    setRestoreOpen(false);
    setBusy(true);
    try {
      const { restoreDatabaseFromFile } = await import('./dbBackup');
      if (!backupAvailable()) {
        setMsg(t('admin.backupBrowserOnly'));
        setMsgTone('error');
        return;
      }
      const report = await restoreDatabaseFromFile();
      if (!report) {
        setMsg(t('common.cancel'));
        setMsgTone('ok');
        return;
      }
      setMsg(
        `${t('admin.restoreOk')} — ${t('admin.restoreAccountsKept', { count: report.keptOwn })} · ${t('admin.restoreAccountsAdded', { count: report.addedOwn })} · ${t('admin.restoreAccountsSkipped', { count: report.skippedDeleted })}`,
      );
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageFrame
      title={t('admin.restorePageTitle')}
      subtitle={t('admin.restorePageSubtitle')}
      command={
        <CommandBar>
          <Button
            icon={Icons.back}
            variant="ghost"
            onClick={() => go({ page: isAdmin ? 'admin' : 'home' })}
          >
            {isAdmin ? t('admin.title') : t('menu.home')}
          </Button>
          <CommandSep />
        </CommandBar>
      }
    >
      <div className="min-h-0 flex-1 overflow-auto p-3 text-xs">
        <div className="max-w-2xl space-y-3">
          {deployMode == null ? null : canRestore ? (
            <Section
              title={t('admin.restorePageTitle')}
              hint={t('admin.restorePageHint')}
              actions={
                <Button
                  icon={Icons.restore}
                  variant="primary"
                  disabled={busy}
                  onClick={() => setRestoreOpen(true)}
                >
                  {t('admin.restorePickFile')}
                </Button>
              }
            />
          ) : (
            <Section title={t('admin.restorePageTitle')} hint={t('admin.restoreAdminOnly')} />
          )}
        </div>
      </div>

      <Dialog
        open={restoreOpen}
        title={t('admin.restoreConfirmTitle')}
        onClose={() => setRestoreOpen(false)}
        footer={
          <>
            <Button icon={Icons.cancel} variant="secondary" onClick={() => setRestoreOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button icon={Icons.restore} variant="primary" onClick={() => void onRestoreConfirm()}>
              {t('admin.restorePickFile')}
            </Button>
          </>
        }
      >
        <p className="text-xs text-ink-secondary">{t('admin.restoreConfirmBody')}</p>
      </Dialog>
    </PageFrame>
  );
}
