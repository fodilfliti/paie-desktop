/**
 * Backup page — any role: destination + auto flags + copy now.
 * Restore / factory / crypto tools: admin / hidden super only.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  CommandBar,
  CommandSep,
  ConfirmDialog,
  Dialog,
  PageFrame,
  StatusMsg,
  Icons,
} from '../../components/ui';
import { showAdvancedAdminTools } from '../../config/env';
import { useAuth } from '../auth/types';
import {
  backupAvailable,
  loadBackupSettings,
  probeBackupTargets,
  resolveBackupDir,
  saveBackupSettings,
  type BackupProbe,
  type BackupSettings,
} from './dbBackup';

export function AdminBackupPage() {
  const { t } = useTranslation();
  const { go, user, hasRole, isHiddenSuper } = useAuth();
  const isAdmin = hasRole('admin');
  const showAdvanced = showAdvancedAdminTools(user?.username);
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');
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
  const [probe, setProbe] = useState<BackupProbe>({ documents: null, drives: [] });

  useEffect(() => {
    void probeBackupTargets().then(setProbe).catch(() => {});
  }, []);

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
    if (!isAdmin) return;
    setRestoreOpen(false);
    setBackupBusy(true);
    try {
      const { restoreDatabaseFromFile } = await import('./dbBackup');
      if (!backupAvailable()) {
        setMsg(t('admin.backupBrowserOnly'));
        setMsgTone('error');
        return;
      }
      const ok = await restoreDatabaseFromFile();
      if (!ok) {
        setMsg(t('common.cancel'));
        setMsgTone('ok');
        return;
      }
      setMsg(t('admin.restoreOk'));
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
          <StatusMsg tone={msgTone}>{msg}</StatusMsg>
        </CommandBar>
      }
    >
      <div className="min-h-0 flex-1 overflow-auto p-3 text-xs">
        <div className="max-w-lg space-y-4">
          <div className="border border-desk bg-desk-raised p-3">
            <h2 className="mb-2 font-semibold text-navy">{t('admin.backupNowTitle')}</h2>
            <div className="space-y-2.5">
              <div>
                <p className="mb-0.5 text-[13px] font-semibold">{t('admin.backupSaveTitle')}</p>
                <p className="mb-1.5 text-[13px] text-ink-muted">{t('admin.backupSaveHint')}</p>
                <Button icon={Icons.backup}
                  variant="primary"
                  disabled={backupBusy || !settings.rootPath.trim()}
                  onClick={() => void onCopyNow()}
                >
                  {t('admin.autoBackupCopyNow')}
                </Button>
              </div>
              <div className="border-t border-desk pt-2.5">
                <p className="mb-0.5 text-[13px] font-semibold">{t('admin.backupSaveAsTitle')}</p>
                <p className="mb-1.5 text-[13px] text-ink-muted">{t('admin.backupSaveAsHint')}</p>
                <Button icon={Icons.save}
                  variant="secondary"
                  disabled={backupBusy}
                  onClick={() => void onBackupSaveAs()}
                >
                  {t('admin.backupSaveAs')}
                </Button>
              </div>
            </div>
          </div>

          <div className="border border-dashed border-desk p-3">
            <h2 className="mb-1 font-semibold">{t('admin.autoBackupTitle')}</h2>
            <p className="mb-2 text-[13px] text-ink-secondary">{t('admin.autoBackupHint')}</p>
            <p className="mb-2 text-[13px] font-medium text-ink">
              {resolvedDir
                ? t('admin.autoBackupCurrent', { path: resolvedDir })
                : t('admin.autoBackupNoRoot')}
            </p>
            <div className="mb-2 flex flex-wrap gap-2">
              {probe.documents ? (
                <Button icon={Icons.folder}
                  variant="secondary"
                  disabled={backupBusy}
                  onClick={() => chooseRoot(probe.documents!)}
                >
                  {t('admin.autoBackupDocuments')}
                </Button>
              ) : null}
              {probe.drives.map((drive) => (
                <Button icon={Icons.drive}
                  key={drive}
                  variant="secondary"
                  disabled={backupBusy}
                  onClick={() => chooseRoot(drive)}
                >
                  {t('admin.autoBackupDrive', { drive })}
                </Button>
              ))}
              <Button icon={Icons.folder} variant="ghost" disabled={backupBusy} onClick={() => void onBrowseRoot()}>
                {t('admin.autoBackupBrowse')}
              </Button>
            </div>
            <label className="mb-1 flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={settings.autoOnOpen}
                onChange={(e) => patchSettings({ autoOnOpen: e.target.checked })}
              />
              {t('admin.autoBackupOnOpen')}
            </label>
            <label className="mb-2 flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={settings.autoOnClose}
                onChange={(e) => patchSettings({ autoOnClose: e.target.checked })}
              />
              {t('admin.autoBackupOnClose')}
            </label>
            <p className="mt-2 text-[13px] text-ink-muted">{t('admin.autoBackupKeyringNote')}</p>
            <p className="mt-1 text-[13px] text-ink-muted">{t('admin.upgradeHint')}</p>
          </div>

          {isAdmin ? (
            <div className="border border-dashed border-desk p-2">
              <h2 className="mb-1 font-semibold">{t('admin.backupRestore')}</h2>
              <p className="mb-2 text-[13px] text-ink-secondary">{t('admin.backupHint')}</p>
              <Button icon={Icons.restore} variant="ghost" disabled={backupBusy} onClick={() => setRestoreOpen(true)}>
                {t('admin.backupRestore')}
              </Button>
            </div>
          ) : null}

          {isHiddenSuper ? (
            <div className="border border-dashed border-desk p-2">
              <h2 className="mb-1 font-semibold">{t('admin.sqlcipherTitle')}</h2>
              <p className="text-[13px] text-ink-secondary">{t('admin.sqlcipherHint')}</p>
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
            </div>
          ) : null}

          {isHiddenSuper ? (
            <div className="border border-dashed border-desk p-2">
              <h2 className="mb-1 font-semibold text-danger">{t('admin.factoryResetTitle')}</h2>
              <p className="mb-2 text-[13px] text-ink-secondary">{t('admin.factoryResetHint')}</p>
              <Button icon={Icons.danger} variant="danger" disabled={backupBusy} onClick={() => setFactoryOpen(true)}>
                {t('admin.factoryResetBtn')}
              </Button>
            </div>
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
