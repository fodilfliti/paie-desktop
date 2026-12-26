/**
 * Backup page — any role: destination + auto flags + copy now.
 * Standalone: any role may restore another DB file (USB handoff).
 * Cloud / LAN: restore stays admin-only. Factory / crypto: hidden super.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_SETTING_KEYS, parseDeployMode, type DeployMode } from '@paie/shared';
import {
  Button,
  CommandBar,
  CommandSep,
  ConfirmDialog,
  Dialog,
  PageFrame,
  Section,
  useFlashMsg,
  Icons,
} from '../../components/ui';
import { desktopBootstrap, showAdvancedAdminTools } from '../../config/env';
import { queryAll } from '../../db/client';
import { useAuth } from '../auth/types';
import {
  backupAvailable,
  loadBackupSettings,
  resolveBackupDir,
  saveBackupSettings,
  type BackupSettings,
} from './dbBackup';

export function AdminBackupPage() {
  const { t } = useTranslation();
  const { go, user, hasRole, isHiddenSuper } = useAuth();
  const isAdmin = hasRole('admin');
  const showAdvanced = showAdvancedAdminTools(user?.username);
  const { setMsg, setMsgTone } = useFlashMsg();
  const [deployMode, setDeployMode] = useState<DeployMode | null>(null);
  const canRestore = isAdmin || deployMode === 'standalone';
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [factoryOpen, setFactoryOpen] = useState(false);
  const [migrateBusy, setMigrateBusy] = useState(false);
  const [e2eeTestBusy, setE2eeTestBusy] = useState(false);
  const [fieldCryptoOn, setFieldCryptoOn] = useState(false);
  const [fieldCryptoMismatch, setFieldCryptoMismatch] = useState(false);
  const [fieldCryptoConfirm, setFieldCryptoConfirm] = useState<null | boolean>(null);
  const [fieldCryptoProgress, setFieldCryptoProgress] = useState('');
  const [keyringInfo, setKeyringInfo] = useState('');
  const [settings, setSettings] = useState<BackupSettings>(() => loadBackupSettings());

  async function refreshFieldCryptoStatus() {
    if (!isHiddenSuper) return;
    try {
      const { describeLocalFieldCryptoHealth } = await import('../../crypto/migrateFieldCrypto');
      const h = await describeLocalFieldCryptoHealth();
      setFieldCryptoOn(h.enabled);
      setFieldCryptoMismatch(h.mismatchedSample);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    void refreshFieldCryptoStatus();
  }, [isHiddenSuper]);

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

  useEffect(() => {
    if (!isHiddenSuper) {
      setKeyringInfo('');
      return;
    }
    void (async () => {
      const { loadKeyringStatus } = await import('../../secrets/keyring');
      const st = await loadKeyringStatus();
      if (!st) {
        setKeyringInfo(t('admin.keyringBrowser'));
        return;
      }
      const parts = [
        st.message,
        st.cipherVersion ? `cipher ${st.cipherVersion}` : null,
        st.dbKeyPresent ? t('admin.keyringDbOk') : t('admin.keyringDbMissing'),
        st.e2eeKeyPresent ? t('admin.keyringE2eeOk') : t('admin.keyringE2eeMissing'),
      ].filter(Boolean);
      setKeyringInfo(parts.join(' · '));
    })();
  }, [t, isHiddenSuper]);

  function patchSettings(patch: Partial<BackupSettings>) {
    setSettings(saveBackupSettings(patch));
  }

  function chooseRoot(root: string) {
    patchSettings({ rootPath: root });
    setMsg(t('admin.autoBackupRootSet', { path: resolveBackupDir(root) }));
    setMsgTone('ok');
  }

  async function onBrowseRoot() {
    try {
      const { pickBackupRootFolder } = await import('./dbBackup');
      const path = await pickBackupRootFolder();
      if (!path) {
        setMsg(t('common.cancel'));
        setMsgTone('ok');
        return;
      }
      chooseRoot(path);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    }
  }

  async function onCopyNow() {
    setBackupBusy(true);
    try {
      if (!backupAvailable()) {
        setMsg(t('admin.backupBrowserOnly'));
        setMsgTone('error');
        return;
      }
      if (!settings.rootPath.trim()) {
        setMsg(t('admin.autoBackupNeedRoot'));
        setMsgTone('error');
        return;
      }
      const { backupToConfiguredFolder } = await import('./dbBackup');
      const path = await backupToConfiguredFolder();
      setMsg(t('admin.backupOk', { path }));
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setBackupBusy(false);
    }
  }

  async function onBackupSaveAs() {
    setBackupBusy(true);
    try {
      const { backupDatabaseToFile } = await import('./dbBackup');
      if (!backupAvailable()) {
        setMsg(t('admin.backupBrowserOnly'));
        setMsgTone('error');
        return;
      }
      const path = await backupDatabaseToFile();
      if (!path) {
        setMsg(t('common.cancel'));
        setMsgTone('ok');
        return;
      }
      setMsg(t('admin.backupOk', { path }));
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setBackupBusy(false);
    }
  }

  async function onRestoreConfirm() {
    if (!canRestore) return;
    setRestoreOpen(false);
    setBackupBusy(true);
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
      setBackupBusy(false);
    }
  }

  async function onFactoryResetConfirm() {
    if (!isHiddenSuper) return;
    setFactoryOpen(false);
    setBackupBusy(true);
    try {
      const { factoryResetDatabase } = await import('./dbBackup');
      if (!backupAvailable()) {
        setMsg(t('admin.backupBrowserOnly'));
        setMsgTone('error');
        return;
      }
      setMsg(t('admin.factoryResetWorking'));
      setMsgTone('ok');
      await factoryResetDatabase();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
      setBackupBusy(false);
    }
  }

  async function onMigrateFields() {
    if (!isHiddenSuper) return;
    setMigrateBusy(true);
    try {
      const { setLocalFieldCrypto } = await import('../../crypto/migrateFieldCrypto');
      const result = await setLocalFieldCrypto(true, {
        onProgress: (p) =>
          setFieldCryptoProgress(`${p.table}: ${p.processed} (${p.updated} rows)`),
      });
      setMsg(t('admin.migrateE2eeOk', { count: result.cellsUpdated }));
      setMsgTone('ok');
      setFieldCryptoOn(true);
      setFieldCryptoMismatch(false);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setMigrateBusy(false);
      setFieldCryptoProgress('');
    }
  }

  async function onConfirmFieldCryptoSwitch() {
    if (!isHiddenSuper || fieldCryptoConfirm == null) return;
    const enabled = fieldCryptoConfirm;
    setFieldCryptoConfirm(null);
    setMigrateBusy(true);
    setFieldCryptoProgress('');
    try {
      const { setLocalFieldCrypto } = await import('../../crypto/migrateFieldCrypto');
      const result = await setLocalFieldCrypto(enabled, {
        onProgress: (p) =>
          setFieldCryptoProgress(`${p.table}: ${p.processed} (${p.updated} rows)`),
      });
      setFieldCryptoOn(enabled);
      setFieldCryptoMismatch(false);
      setMsg(
        t(enabled ? 'admin.fieldCryptoEnabledOk' : 'admin.fieldCryptoDisabledOk', {
          count: result.cellsUpdated,
        }),
      );
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setMigrateBusy(false);
      setFieldCryptoProgress('');
      void refreshFieldCryptoStatus();
    }
  }

  async function onHealFieldCrypto() {
    if (!isHiddenSuper) return;
    setMigrateBusy(true);
    try {
      const { healLocalFieldCryptoAfterRestore } = await import('../../crypto/migrateFieldCrypto');
      const n = await healLocalFieldCryptoAfterRestore();
      setMsg(t('admin.fieldCryptoHealOk', { count: n }));
      setMsgTone('ok');
      await refreshFieldCryptoStatus();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setMigrateBusy(false);
    }
  }

  async function onE2eeSelfTest() {
    if (!isHiddenSuper) return;
    setE2eeTestBusy(true);
    try {
      const { testE2eeRoundTrip } = await import('../../crypto/fieldCrypto');
      const result = await testE2eeRoundTrip();
      if (result.ok) {
        setMsg(t('admin.e2eeTestOk'));
        setMsgTone('ok');
      } else {
        setMsg(t('admin.e2eeTestFail', { detail: result.message }));
        setMsgTone('error');
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setE2eeTestBusy(false);
    }
  }

  const resolvedDir = settings.rootPath ? resolveBackupDir(settings.rootPath) : '';

  return (
    <PageFrame
      title={
        isHiddenSuper
          ? t('admin.backupPageTitle')
          : isAdmin
            ? t('admin.backupPageTitleSimple')
            : t('admin.autoBackupPageTitle')
      }
      subtitle={
        isHiddenSuper
          ? t('admin.backupPageSubtitle')
          : isAdmin
            ? t('admin.backupPageSubtitleSimple')
            : canRestore
              ? t('admin.autoBackupPageSubtitleStandalone')
              : t('admin.autoBackupPageSubtitle')
      }
      command={
        <CommandBar>
          <Button icon={Icons.back}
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
          <Section title={t('admin.autoBackupTitle')} hint={t('admin.autoBackupHint')}>
            <div className="mb-1 text-[13px] font-semibold text-ink">
              {t('admin.autoBackupFolderLabel')}
            </div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <div
                className="desk-control flex h-7 min-w-0 flex-1 items-center truncate px-2 font-mono text-[13px]"
                dir="ltr"
                title={resolvedDir || undefined}
              >
                {resolvedDir || '—'}
              </div>
              <Button
                icon={Icons.folder}
                variant="secondary"
                className="shrink-0 whitespace-nowrap"
                disabled={backupBusy}
                onClick={() => void onBrowseRoot()}
              >
                {t('admin.autoBackupBrowse')}
              </Button>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-desk pt-2">
              <label className="flex items-center gap-2 text-[13px] font-medium">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--accent)]"
                  checked={settings.autoOnOpen}
                  disabled={!settings.rootPath.trim()}
                  onChange={(e) => patchSettings({ autoOnOpen: e.target.checked })}
                />
                {t('admin.autoBackupOnOpen')}
              </label>
              <label className="flex items-center gap-2 text-[13px] font-medium">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--accent)]"
                  checked={settings.autoOnClose}
                  disabled={!settings.rootPath.trim()}
                  onChange={(e) => patchSettings({ autoOnClose: e.target.checked })}
                />
                {t('admin.autoBackupOnClose')}
              </label>
            </div>
          </Section>

          <Section title={t('admin.backupNowTitle')}>
            <div className="flex flex-wrap gap-2">
              <Button icon={Icons.backup}
                variant="primary"
                title={t('admin.backupSaveHint')}
                disabled={backupBusy || !settings.rootPath.trim()}
                onClick={() => void onCopyNow()}
              >
                {t('admin.autoBackupCopyNow')}
              </Button>
              <Button icon={Icons.save}
                variant="secondary"
                title={t('admin.backupSaveAsHint')}
                disabled={backupBusy}
                onClick={() => void onBackupSaveAs()}
              >
                {t('admin.backupSaveAs')}
              </Button>
            </div>
            {!settings.rootPath.trim() ? (
              <p className="mt-2 text-[13px] text-[var(--warning)]">{t('admin.autoBackupNoRoot')}</p>
            ) : null}
          </Section>

          {canRestore ? (
            <Section
              title={t('admin.backupRestore')}
              hint={t('admin.backupHint')}
              actions={
                <Button icon={Icons.restore} variant="secondary" disabled={backupBusy} onClick={() => setRestoreOpen(true)}>
                  {t('admin.backupRestore')}
                </Button>
              }
            />
          ) : null}

          {isHiddenSuper ? (
            <Section title={t('admin.sqlcipherTitle')} hint={t('admin.sqlcipherHint')}>
              {keyringInfo ? (
                <p className="mt-1 text-[13px] font-medium text-admin-600">{keyringInfo}</p>
              ) : null}
              <div className="mt-3 border-t border-desk pt-2">
                <h3 className="mb-1 font-semibold">{t('admin.fieldCryptoTitle')}</h3>
                <p className="mb-1 text-[13px] text-ink-secondary">{t('admin.fieldCryptoHint')}</p>
                <p className="mb-2 text-[13px] font-medium text-admin-600">
                  {t(fieldCryptoOn ? 'admin.fieldCryptoStatusOn' : 'admin.fieldCryptoStatusOff')}
                  {fieldCryptoMismatch ? ` · ${t('admin.fieldCryptoMismatch')}` : ''}
                </p>
                {fieldCryptoProgress ? (
                  <p className="mb-2 text-[13px] text-ink-muted">{fieldCryptoProgress}</p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button icon={Icons.encrypt}
                    variant={fieldCryptoOn ? 'secondary' : 'primary'}
                    disabled={migrateBusy || fieldCryptoOn}
                    onClick={() => setFieldCryptoConfirm(true)}
                  >
                    {t('admin.fieldCryptoEnable')}
                  </Button>
                  <Button icon={Icons.decrypt}
                    variant={!fieldCryptoOn ? 'secondary' : 'warning'}
                    disabled={migrateBusy || !fieldCryptoOn}
                    onClick={() => setFieldCryptoConfirm(false)}
                  >
                    {t('admin.fieldCryptoDisable')}
                  </Button>
                  {fieldCryptoMismatch ? (
                    <Button icon={Icons.repair}
                      variant="secondary"
                      disabled={migrateBusy}
                      onClick={() => void onHealFieldCrypto()}
                    >
                      {t('admin.fieldCryptoHeal')}
                    </Button>
                  ) : null}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button icon={Icons.test}
                  variant="secondary"
                  disabled={e2eeTestBusy}
                  onClick={() => void onE2eeSelfTest()}
                >
                  {t('admin.e2eeTest')}
                </Button>
              </div>
              <p className="mt-1 text-[13px] text-ink-muted">{t('admin.e2eeDecryptHint')}</p>
              {showAdvanced ? (
                <div className="mt-2">
                  <Button icon={Icons.encrypt}
                    variant="secondary"
                    disabled={migrateBusy || fieldCryptoOn}
                    onClick={() => void onMigrateFields()}
                  >
                    {t('admin.migrateE2ee')}
                  </Button>
                  <p className="mt-1 text-[13px] text-ink-muted">{t('admin.migrateE2eeHint')}</p>
                </div>
              ) : null}
            </Section>
          ) : null}

          {isHiddenSuper ? (
            <Section
              danger
              title={t('admin.factoryResetTitle')}
              hint={t('admin.factoryResetHint')}
              actions={
                <Button icon={Icons.danger} variant="danger" disabled={backupBusy} onClick={() => setFactoryOpen(true)}>
                  {t('admin.factoryResetBtn')}
                </Button>
              }
            />
          ) : null}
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
              {t('admin.backupRestore')}
            </Button>
          </>
        }
      >
        <p className="text-xs text-ink-secondary">{t('admin.restoreConfirmBody')}</p>
      </Dialog>

      <ConfirmDialog
        open={factoryOpen}
        title={t('admin.factoryResetConfirmTitle')}
        message={t('admin.factoryResetConfirmBody')}
        danger
        confirmLabel={t('admin.factoryResetBtn')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setFactoryOpen(false)}
        onConfirm={() => void onFactoryResetConfirm()}
      />

      <ConfirmDialog
        open={fieldCryptoConfirm != null}
        title={
          fieldCryptoConfirm
            ? t('admin.fieldCryptoEnableTitle')
            : t('admin.fieldCryptoDisableTitle')
        }
        message={
          fieldCryptoConfirm
            ? t('admin.fieldCryptoEnableBody')
            : t('admin.fieldCryptoDisableBody')
        }
        danger={fieldCryptoConfirm === false}
        confirmLabel={
          fieldCryptoConfirm ? t('admin.fieldCryptoEnable') : t('admin.fieldCryptoDisable')
        }
        cancelLabel={t('common.cancel')}
        onCancel={() => setFieldCryptoConfirm(null)}
        onConfirm={() => void onConfirmFieldCryptoSwitch()}
      />
    </PageFrame>
  );
}
