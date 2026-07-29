import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  APP_SETTING_KEYS,
  DEPLOY_MODES,
  ORG_SETTING_KEYS,
  ORG_SETTING_KEY_LIST,
  orgHeaderDefaultsAsMap,
  orgHeaderToSettingsMap,
  parseDeployMode,
  resolveOrgHeader,
  type DeployMode,
  type OrgSettingKey,
} from '@paie/shared';
import {
  Button,
  Checkbox,
  CommandBar,
  CommandSep,
  DataGrid,
  Dialog,
  PageFrame,
  Select,
  StatusMsg,
  TextField,
  ToolbarField,
  ToolbarSelect,
} from '../../components/ui';
import { desktopBootstrap, showAdvancedAdminTools } from '../../config/env';
import { queryAll, runSql } from '../../db/client';
import { LegacyImportPanel } from '../admin/legacy-import/LegacyImportPanel';
import { hashPassword } from '../auth/password';
import { useAuth } from '../auth/types';
import {
  bootstrapFirstConnect,
  countPendingOutbox,
  getSyncProgress,
  isSyncRunning,
  mergeWithServer,
  probeSyncServer,
  rehydrateFromServer,
  requestCancelSyncDrain,
  resetStaleSyncProgress,
  runSyncCycle,
  scheduleAfterMutation,
  setSyncAutoEnabled,
  subscribeSyncProgress,
  type SyncProgress,
} from '../sync';

const ORG_FIELD_PAIRS: {
  ar: OrgSettingKey;
  fr: OrgSettingKey;
  labelKey:
    | 'admin.orgRepublic'
    | 'admin.orgMinistry'
    | 'admin.orgDirection'
    | 'admin.orgOffice'
    | 'admin.orgOfficeSecondary'
    | 'admin.orgPlace';
}[] = [
  { ar: ORG_SETTING_KEYS.republicAr, fr: ORG_SETTING_KEYS.republicFr, labelKey: 'admin.orgRepublic' },
  { ar: ORG_SETTING_KEYS.ministryAr, fr: ORG_SETTING_KEYS.ministryFr, labelKey: 'admin.orgMinistry' },
  {
    ar: ORG_SETTING_KEYS.directionAr,
    fr: ORG_SETTING_KEYS.directionFr,
    labelKey: 'admin.orgDirection',
  },
  { ar: ORG_SETTING_KEYS.officeAr, fr: ORG_SETTING_KEYS.officeFr, labelKey: 'admin.orgOffice' },
  {
    ar: ORG_SETTING_KEYS.officeSecondaryAr,
    fr: ORG_SETTING_KEYS.officeSecondaryFr,
    labelKey: 'admin.orgOfficeSecondary',
  },
  { ar: ORG_SETTING_KEYS.placeAr, fr: ORG_SETTING_KEYS.placeFr, labelKey: 'admin.orgPlace' },
];

const ROLE_IDS = {
  admin: '11111111-1111-4111-8111-111111111101',
  accountant: '11111111-1111-4111-8111-111111111102',
  personnel: '11111111-1111-4111-8111-111111111103',
} as const;

type RolePick = keyof typeof ROLE_IDS;

export function AdminHomePage() {
  const { t } = useTranslation();
  const { go, user } = useAuth();
  const showAdvanced = showAdvancedAdminTools(user?.username);
  return (
    <PageFrame
      title={t('admin.title')}
      subtitle={t('admin.subtitle')}
      command={
        <CommandBar>
          <Button variant="primary" onClick={() => go({ page: 'admin-users' })}>
            {t('admin.appLogins')}
          </Button>
          <Button variant="secondary" onClick={() => go({ page: 'admin-settings' })}>
            {t('admin.deploy')}
          </Button>
        </CommandBar>
      }
    >
      <div className="min-h-0 flex-1 overflow-auto">
        {showAdvanced ? (
          <LegacyImportPanel />
        ) : (
          <p className="p-3 text-xs text-ink-muted">{t('admin.advancedToolsHidden')}</p>
        )}
      </div>
    </PageFrame>
  );
}

export function AdminUsersPage() {
  const { t } = useTranslation();
  const { go } = useAuth();
  const [users, setUsers] = useState<
    { id: string; username: string; display_name: string; is_active: number }[]
  >([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<RolePick>('personnel');
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPwd, setResetPwd] = useState('');
  const [resetErr, setResetErr] = useState<string | null>(null);

  function flash(text: string, tone: 'ok' | 'error' = 'ok') {
    setMsg(text);
    setMsgTone(tone);
  }

  function clearForm() {
    setUsername('');
    setPassword('');
    setRole('personnel');
  }

  async function reload() {
    setUsers(
      await queryAll(
        `SELECT id, username, display_name, is_active FROM users WHERE is_deleted=0 ORDER BY username`,
      ),
    );
  }

  useEffect(() => {
    void reload();
  }, []);

  async function createUser() {
    if (!username.trim() || !password) {
      flash(t('admin.needUserPass'), 'error');
      return;
    }
    if (password.length < 6) {
      flash(t('admin.passwordShort'), 'error');
      return;
    }
    const existing = await queryAll<{ id: string }>(
      `SELECT id FROM users WHERE username=? AND is_deleted=0 LIMIT 1`,
      [username.trim()],
    );
    if (existing[0]) {
      flash(t('admin.userExists'), 'error');
      return;
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const hash = hashPassword(password);
    try {
      await runSql(
        `INSERT INTO users (id, username, password_hash, display_name, is_active, created_at, updated_at, is_deleted, is_synced)
         VALUES (?, ?, ?, ?, 1, ?, ?, 0, 0)`,
        [id, username.trim(), hash, username.trim(), now, now],
      );
      await runSql(
        `INSERT INTO user_roles (id, user_id, role_id, created_at, updated_at, is_deleted, is_synced)
         VALUES (?, ?, ?, ?, ?, 0, 0)`,
        [crypto.randomUUID(), id, ROLE_IDS[role], now, now],
      );
      clearForm();
      flash(t('admin.userCreated'));
      await reload();
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    }
  }

  async function applyReset() {
    if (!resetId) return;
    if (!resetPwd) {
      setResetErr(t('admin.needPassword'));
      return;
    }
    if (resetPwd.length < 6) {
      setResetErr(t('admin.passwordShort'));
      return;
    }
    setResetErr(null);
    const hash = hashPassword(resetPwd);
    await runSql(`UPDATE users SET password_hash=?, updated_at=? WHERE id=?`, [
      hash,
      new Date().toISOString(),
      resetId,
    ]);
    setResetId(null);
    setResetPwd('');
    flash(t('admin.saved'));
  }

  function closeReset() {
    setResetId(null);
    setResetPwd('');
    setResetErr(null);
  }

  return (
    <PageFrame
      title={t('admin.usersTitle')}
      subtitle={t('admin.usersHint')}
      command={
        <CommandBar>
          <Button variant="ghost" onClick={() => go({ page: 'admin' })}>
            ← {t('admin.title')}
          </Button>
          <CommandSep />
          <ToolbarField
            className="!w-32"
            placeholder={t('auth.username')}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <ToolbarField
            className="!w-36"
            type="password"
            placeholder={t('auth.password')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <ToolbarSelect
            className="!w-32"
            value={role}
            onChange={(e) => setRole(e.target.value as RolePick)}
            title={t('admin.role')}
          >
            <option value="personnel">{t('admin.rolePersonnel')}</option>
            <option value="accountant">{t('admin.roleAccountant')}</option>
            <option value="admin">{t('admin.roleAdmin')}</option>
          </ToolbarSelect>
          <Button variant="primary" onClick={() => void createUser()}>
            {t('admin.create')}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              clearForm();
              setMsg('');
              setMsgTone('ok');
            }}
          >
            {t('admin.clearForm')}
          </Button>
          <StatusMsg tone={msgTone}>{msg}</StatusMsg>
        </CommandBar>
      }
    >
      <DataGrid
        rows={users}
        columns={[
          { key: 'u', header: t('auth.username'), cell: (u) => <strong>{u.username}</strong> },
          { key: 'd', header: t('personnel.colName'), cell: (u) => u.display_name },
          {
            key: 'a',
            header: t('personnel.status'),
            width: '70px',
            cell: (u) => (u.is_active ? t('common.yes') : t('common.no')),
          },
          {
            key: 'x',
            header: t('common.actions'),
            width: '130px',
            stopRowClick: true,
            cell: (u) => (
              <Button
                variant="link"
                onClick={() => {
                  setResetErr(null);
                  setResetPwd('');
                  setResetId(u.id);
                }}
              >
                {t('admin.resetPassword')}
              </Button>
            ),
          },
        ]}
      />
      <Dialog
        open={!!resetId}
        title={t('admin.resetPassword')}
        onClose={closeReset}
        footer={
          <>
            <Button variant="secondary" onClick={closeReset}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" onClick={() => void applyReset()}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <TextField
          label={t('auth.password')}
          type="password"
          value={resetPwd}
          error={resetErr}
          onChange={(e) => {
            setResetPwd(e.target.value);
            setResetErr(null);
          }}
        />
      </Dialog>
    </PageFrame>
  );
}

export function AdminSettingsPage() {
  const { t } = useTranslation();
  const { go, user } = useAuth();
  const [mode, setMode] = useState<DeployMode>(desktopBootstrap.deployMode);
  const [syncUrl, setSyncUrl] = useState(desktopBootstrap.syncBaseUrl);
  const [keyringInfo, setKeyringInfo] = useState<string>('');
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');
  const [loadedMode, setLoadedMode] = useState<DeployMode>(desktopBootstrap.deployMode);
  const [loadedUrl, setLoadedUrl] = useState(desktopBootstrap.syncBaseUrl);
  const [orgDraft, setOrgDraft] = useState<Record<OrgSettingKey, string>>(orgHeaderDefaultsAsMap);
  const [loadedOrg, setLoadedOrg] = useState<Record<OrgSettingKey, string>>(orgHeaderDefaultsAsMap);
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [migrateBusy, setMigrateBusy] = useState(false);
  const [e2eeTestBusy, setE2eeTestBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [lastSyncInfo, setLastSyncInfo] = useState('');
  const [pendingOutbox, setPendingOutbox] = useState(0);
  const [syncAuto, setSyncAuto] = useState(false);
  const [syncProgress, setSyncProgress] = useState<SyncProgress>(() => getSyncProgress());
  const [serverProbe, setServerProbe] = useState('');
  const [serverProbeTone, setServerProbeTone] = useState<'ok' | 'error' | 'info'>('info');
  const [firstUploadDone, setFirstUploadDone] = useState(false);
  const showSyncUrl = mode !== 'standalone';
  const showAdvanced = showAdvancedAdminTools(user?.username);
  const showCloudSync = mode === 'cloud_pending' || mode === 'cloud_active';
  const syncActive =
    syncProgress.running ||
    isSyncRunning() ||
    syncProgress.phase === 'push' ||
    syncProgress.phase === 'pull' ||
    syncProgress.phase === 'enqueue';

  useEffect(() => {
    const unsub = subscribeSyncProgress(setSyncProgress);
    // Remount while drain runs: re-read lock + progress so buttons stay correct
    const tick = window.setInterval(() => {
      if (isSyncRunning()) setSyncProgress(getSyncProgress());
    }, 400);
    return () => {
      unsub();
      window.clearInterval(tick);
    };
  }, []);

  useEffect(() => {
    void (async () => {
      resetStaleSyncProgress();
      setSyncProgress(getSyncProgress());

      const rows = await queryAll<{ key: string; value_plain: string | null }>(
        `SELECT key, value_plain FROM app_settings WHERE is_deleted=0`,
      );
      let m = desktopBootstrap.deployMode;
      let u = desktopBootstrap.syncBaseUrl;
      const map: Record<string, string | null> = {};
      for (const r of rows) {
        if (r.key === APP_SETTING_KEYS.deployMode && r.value_plain) {
          m = parseDeployMode(r.value_plain);
        }
        if (r.key === APP_SETTING_KEYS.syncBaseUrl && r.value_plain != null) {
          u = r.value_plain;
        }
        if (r.key === APP_SETTING_KEYS.syncAuto && r.value_plain != null) {
          setSyncAuto(['1', 'true', 'yes', 'on'].includes(r.value_plain.trim().toLowerCase()));
        }
        if (ORG_SETTING_KEY_LIST.includes(r.key as OrgSettingKey)) {
          map[r.key] = r.value_plain;
        }
      }
      const orgMap = orgHeaderToSettingsMap(resolveOrgHeader(map));
      setMode(m);
      setSyncUrl(u);
      setLoadedMode(m);
      setLoadedUrl(u);
      setOrgDraft(orgMap);
      setLoadedOrg(orgMap);

      const lastAt = rows.find((r) => r.key === APP_SETTING_KEYS.lastSyncAt)?.value_plain;
      const lastErr = rows.find((r) => r.key === APP_SETTING_KEYS.lastSyncError)?.value_plain;
      if (lastAt || lastErr) {
        setLastSyncInfo([lastAt, lastErr].filter(Boolean).join(' · '));
        if (lastAt) setFirstUploadDone(true);
      }
      try {
        setPendingOutbox(await countPendingOutbox());
      } catch {
        setPendingOutbox(0);
      }

      // Probe server status only (must not reset drain progress UI)
      if (m === 'cloud_active' && u.trim()) {
        setServerProbe(t('admin.syncProbeChecking'));
        setServerProbeTone('info');
        const probe = await probeSyncServer(u.trim());
        if (!probe.ok) {
          setServerProbe(t('admin.syncProbeFail', { detail: probe.message }));
          setServerProbeTone('error');
        } else if (probe.status?.syncedBefore) {
          setServerProbe(
            t('admin.syncProbeHasData', { count: probe.status.recordCount }),
          );
          setServerProbeTone('ok');
        } else {
          setServerProbe(t('admin.syncProbeEmpty'));
          setServerProbeTone('info');
        }
        // Re-attach live drain progress after async probe (page remount)
        setSyncProgress(getSyncProgress());
      } else {
        setServerProbe('');
        setServerProbeTone('info');
      }

      const { loadKeyringStatus } = await import('../../secrets/keyring');
      const st = await loadKeyringStatus();
      if (!st) {
        setKeyringInfo(t('admin.keyringBrowser'));
      } else {
        const parts = [
          st.message,
          st.cipherVersion ? `cipher ${st.cipherVersion}` : null,
          st.dbKeyPresent ? t('admin.keyringDbOk') : t('admin.keyringDbMissing'),
          st.e2eeKeyPresent ? t('admin.keyringE2eeOk') : t('admin.keyringE2eeMissing'),
        ].filter(Boolean);
        setKeyringInfo(parts.join(' · '));
      }
    })();
  }, [t]);

  async function upsertSetting(key: string, value: string) {
    const existing = await queryAll<{ id: string }>(
      `SELECT id FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
      [key],
    );
    const now = new Date().toISOString();
    let settingId: string;
    if (existing[0]) {
      settingId = existing[0].id;
      await runSql(
        `UPDATE app_settings SET value_plain=?, updated_at=?, is_synced=0 WHERE id=?`,
        [value, now, settingId],
      );
    } else {
      settingId = crypto.randomUUID();
      await runSql(
        `INSERT INTO app_settings (id, key, value_plain, created_at, updated_at, is_deleted, is_synced)
         VALUES (?, ?, ?, ?, ?, 0, 0)`,
        [settingId, key, value, now, now],
      );
    }
    scheduleAfterMutation('app_settings', settingId);
  }

  async function save() {
    try {
      const urlChanged = syncUrl.trim() !== loadedUrl.trim();
      const modeBecameActive = mode === 'cloud_active';

      if (modeBecameActive && syncUrl.trim() && (urlChanged || mode !== loadedMode)) {
        const probe = await probeSyncServer(syncUrl.trim());
        if (!probe.ok) {
          setServerProbe(t('admin.syncProbeFail', { detail: probe.message }));
          setServerProbeTone('error');
          setMsg(t('admin.syncProbeFail', { detail: probe.message }));
          setMsgTone('error');
          return;
        }

        await upsertSetting(APP_SETTING_KEYS.deployMode, mode);
        await upsertSetting(APP_SETTING_KEYS.syncBaseUrl, syncUrl);
        for (const key of ORG_SETTING_KEY_LIST) {
          await upsertSetting(key, orgDraft[key] ?? '');
        }
        setLoadedMode(mode);
        setLoadedUrl(syncUrl);
        setLoadedOrg({ ...orgDraft });

        if (probe.status?.syncedBefore) {
          setServerProbe(
            t('admin.syncProbeHasData', { count: probe.status.recordCount }),
          );
          setServerProbeTone('ok');
          setMsg(t('admin.syncMergeStart'));
          setMsgTone('ok');
          setSyncBusy(true);
          try {
            const merge = await mergeWithServer();
            setMsg(
              merge.ok
                ? t('admin.syncMergeOk', { detail: merge.message })
                : t('admin.syncFail', { detail: merge.message }),
            );
            setMsgTone(merge.ok ? 'ok' : 'error');
            await refreshSyncMeta();
          } finally {
            setSyncBusy(false);
          }
        } else {
          setServerProbe(t('admin.syncProbeEmpty'));
          setServerProbeTone('info');
          setMsg(t('admin.syncProbeEmptyHint'));
          setMsgTone('ok');
        }
        return;
      }

      await upsertSetting(APP_SETTING_KEYS.deployMode, mode);
      await upsertSetting(APP_SETTING_KEYS.syncBaseUrl, syncUrl);
      for (const key of ORG_SETTING_KEY_LIST) {
        await upsertSetting(key, orgDraft[key] ?? '');
      }
      setLoadedMode(mode);
      setLoadedUrl(syncUrl);
      setLoadedOrg({ ...orgDraft });
      setServerProbe('');
      setServerProbeTone('info');
      setMsg(t('admin.saved'));
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    }
  }

  function discard() {
    setMode(loadedMode);
    setSyncUrl(loadedUrl);
    setOrgDraft({ ...loadedOrg });
    setMsg(t('common.discard'));
    setMsgTone('ok');
  }

  function setOrgField(key: OrgSettingKey, value: string) {
    setOrgDraft((prev) => ({ ...prev, [key]: value }));
  }

  async function onBackup() {
    setBackupBusy(true);
    try {
      const { backupAvailable, backupDatabaseToFile } = await import('./dbBackup');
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
    setRestoreOpen(false);
    setBackupBusy(true);
    try {
      const { backupAvailable, restoreDatabaseFromFile } = await import('./dbBackup');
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

  async function onMigrateFields() {
    setMigrateBusy(true);
    try {
      const { migrateDevFieldsToV1 } = await import('../../crypto/migrateFieldCrypto');
      const n = await migrateDevFieldsToV1();
      setMsg(t('admin.migrateE2eeOk', { count: n }));
      setMsgTone('ok');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setMigrateBusy(false);
    }
  }

  async function onE2eeSelfTest() {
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

  async function refreshSyncMeta() {
    try {
      setPendingOutbox(await countPendingOutbox());
      const rows = await queryAll<{ key: string; value_plain: string | null }>(
        `SELECT key, value_plain FROM app_settings WHERE key IN (?, ?) AND is_deleted=0`,
        [APP_SETTING_KEYS.lastSyncAt, APP_SETTING_KEYS.lastSyncError],
      );
      const map = Object.fromEntries(rows.map((r) => [r.key, r.value_plain]));
      setLastSyncInfo(
        [map[APP_SETTING_KEYS.lastSyncAt], map[APP_SETTING_KEYS.lastSyncError]]
          .filter(Boolean)
          .join(' · '),
      );
    } catch {
      /* ignore */
    }
  }

  async function onSyncNow() {
    setSyncBusy(true);
    try {
      const result = await runSyncCycle();
      setMsg(result.ok ? t('admin.syncOk', { detail: result.message }) : t('admin.syncFail', { detail: result.message }));
      setMsgTone(result.ok ? 'ok' : 'error');
      await refreshSyncMeta();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setSyncBusy(false);
    }
  }

  async function onBootstrapConnect() {
    setSyncBusy(true);
    try {
      const result = await bootstrapFirstConnect();
      setMsg(
        result.ok
          ? t('admin.syncBootstrapOk', { detail: result.message })
          : t('admin.syncFail', { detail: result.message }),
      );
      setMsgTone(result.ok ? 'ok' : 'error');
      if (result.ok) setFirstUploadDone(true);
      await refreshSyncMeta();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setSyncBusy(false);
    }
  }

  async function onToggleSyncAuto(next: boolean) {
    setSyncAuto(next);
    try {
      await setSyncAutoEnabled(next);
      setMsg(next ? t('admin.syncAutoOn') : t('admin.syncAutoOff'));
      setMsgTone('ok');
    } catch (e) {
      setSyncAuto(!next);
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    }
  }

  async function onRehydrate() {
    setSyncBusy(true);
    try {
      const result = await rehydrateFromServer();
      setMsg(
        result.ok
          ? t('admin.syncRehydrateOk', { detail: result.message })
          : t('admin.syncFail', { detail: result.message }),
      );
      setMsgTone(result.ok ? 'ok' : 'error');
      await refreshSyncMeta();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    } finally {
      setSyncBusy(false);
    }
  }

  return (
    <PageFrame
      title={t('admin.settingsTitle')}
      subtitle={t('admin.envBootstrap', { mode: desktopBootstrap.deployMode })}
      command={
        <CommandBar>
          <Button variant="ghost" onClick={() => go({ page: 'admin' })}>
            ← {t('admin.title')}
          </Button>
          <CommandSep />
          <Button variant="primary" onClick={() => void save()}>
            {t('common.save')}
          </Button>
          <Button variant="secondary" onClick={discard}>
            {t('common.discard')}
          </Button>
          <StatusMsg tone={msgTone}>{msg}</StatusMsg>
        </CommandBar>
      }
    >
      <div className="min-h-0 flex-1 overflow-auto p-3 text-xs">
        <div className="max-w-3xl space-y-4">
          <div className="max-w-md space-y-3">
            <Select
              label={t('shell.statusMode')}
              value={mode}
              onChange={(e) => setMode(e.target.value as DeployMode)}
            >
              {DEPLOY_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
            {showSyncUrl ? (
              <TextField
                label={t('admin.syncUrl')}
                type="url"
                value={syncUrl}
                onChange={(e) => setSyncUrl(e.target.value)}
                placeholder="https://…"
              />
            ) : (
              <p className="text-[11px] text-ink-muted">{t('admin.syncUrlHiddenStandalone')}</p>
            )}
            {showCloudSync ? (
              <div className="border border-dashed border-desk p-2">
                <h2 className="mb-1 font-semibold">{t('admin.syncTitle')}</h2>
                <p className="mb-2 text-[11px] text-ink-secondary">
                  {t('admin.syncHint', {
                    pending: syncProgress.pending || pendingOutbox,
                  })}
                </p>

                <div
                  className={`mb-2 rounded border px-2 py-1.5 text-[11px] ${
                    serverProbeTone === 'error'
                      ? 'border-danger/40 bg-danger/5 text-danger'
                      : serverProbeTone === 'ok'
                        ? 'border-success/40 bg-success/5 text-ink-secondary'
                        : 'border-desk bg-surface text-ink-secondary'
                  }`}
                >
                  <span className="font-semibold text-ink">{t('admin.syncServerStatus')}: </span>
                  {serverProbe || t('admin.syncProbeIdle')}
                </div>

                {(() => {
                  const pending = syncProgress.pending || pendingOutbox;
                  const sent = syncProgress.sent;
                  const rejected = syncProgress.rejected;
                  const pulled = syncProgress.pulled;
                  const total = Math.max(syncProgress.totalHint, sent + pending, 1);
                  const barPct = syncActive
                    ? Math.min(99, Math.round((sent / total) * 100))
                    : syncProgress.phase === 'done' && pending === 0
                      ? 100
                      : syncProgress.phase === 'error'
                        ? Math.min(100, Math.round((sent / total) * 100))
                        : sent > 0
                          ? Math.min(100, Math.round((sent / total) * 100))
                          : 0;
                  const phaseKey =
                    (
                      {
                        idle: 'admin.syncPhase_idle',
                        enqueue: 'admin.syncPhase_enqueue',
                        push: 'admin.syncPhase_push',
                        pull: 'admin.syncPhase_pull',
                        probe: 'admin.syncPhase_probe',
                        done: 'admin.syncPhase_done',
                        error: 'admin.syncPhase_error',
                      } as const
                    )[syncProgress.phase] ?? 'admin.syncPhase_idle';
                  const stats: {
                    label: string;
                    value: number;
                    box: string;
                    valueCls: string;
                  }[] = [
                    {
                      label: t('admin.syncStatPending'),
                      value: pending,
                      box: 'border-amber-600/40 bg-amber-50',
                      valueCls: 'text-amber-800',
                    },
                    {
                      label: t('admin.syncStatSent'),
                      value: sent,
                      box: 'border-emerald-700/35 bg-emerald-50',
                      valueCls: 'text-emerald-800',
                    },
                    {
                      label: t('admin.syncStatRejected'),
                      value: rejected,
                      box: 'border-rose-600/40 bg-rose-50',
                      valueCls: 'text-rose-800',
                    },
                    {
                      label: t('admin.syncStatPulled'),
                      value: pulled,
                      box: 'border-sky-700/35 bg-sky-50',
                      valueCls: 'text-sky-900',
                    },
                  ];
                  return (
                    <div className="mb-3 space-y-2 rounded border border-strong bg-surface p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-ink">
                          {t('admin.syncProgressTitle')}
                        </span>
                        <span
                          className={`rounded px-2 py-1 text-xs font-bold ${
                            syncActive
                              ? 'bg-navy text-white'
                              : syncProgress.phase === 'error'
                                ? 'bg-danger text-white'
                                : syncProgress.phase === 'done'
                                  ? 'bg-success text-white'
                                  : 'bg-desk text-ink'
                          }`}
                        >
                          {t(phaseKey)}
                          {syncActive || barPct > 0 ? ` · ${barPct}%` : ''}
                        </span>
                      </div>
                      <div className="h-3 overflow-hidden rounded border border-desk bg-desk">
                        <div
                          className={`h-full transition-[width] duration-300 ${
                            syncProgress.phase === 'error' ? 'bg-danger' : 'bg-navy'
                          }`}
                          style={{
                            width: `${barPct || (syncActive ? 6 : 0)}%`,
                          }}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {stats.map((s) => (
                          <div
                            key={s.label}
                            className={`rounded border px-2 py-2 text-center ${s.box}`}
                          >
                            <div className="text-[11px] font-semibold text-ink-secondary">
                              {s.label}
                            </div>
                            <div className={`mt-0.5 text-xl font-bold tabular-nums ${s.valueCls}`}>
                              {s.value}
                            </div>
                          </div>
                        ))}
                      </div>
                      {syncActive ? (
                        <p className="text-xs font-medium text-navy">
                          {t('admin.syncRunningHint')}
                        </p>
                      ) : null}
                    </div>
                  );
                })()}

                {lastSyncInfo ? (
                  <p className="mb-2 text-[11px] text-ink-muted">{lastSyncInfo}</p>
                ) : null}
                <div className="mb-2">
                  <Checkbox
                    checked={syncAuto}
                    disabled={mode !== 'cloud_active'}
                    onChange={(e) => void onToggleSyncAuto(e.target.checked)}
                    label={
                      firstUploadDone
                        ? t('admin.syncAutoLabel')
                        : t('admin.syncAutoLabelAfterFirst')
                    }
                  />
                  <p className="mt-1 text-[11px] text-ink-secondary">{t('admin.syncAutoHint')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {syncActive ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        requestCancelSyncDrain();
                        setMsg(t('admin.syncCancelRequested'));
                        setMsgTone('ok');
                      }}
                    >
                      {t('admin.syncStop')}
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      disabled={syncBusy || mode !== 'cloud_active'}
                      onClick={() => void onSyncNow()}
                    >
                      {t('admin.syncNow')}
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    disabled={syncBusy || syncActive}
                    onClick={() => void onBootstrapConnect()}
                  >
                    {t('admin.syncBootstrap')}
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={syncBusy || syncActive || mode !== 'cloud_active'}
                    onClick={() => void onRehydrate()}
                  >
                    {t('admin.syncRehydrate')}
                  </Button>
                </div>
              </div>
            ) : null}
            <div className="border border-dashed border-desk p-2">
              <h2 className="mb-1 font-semibold">{t('admin.backupTitle')}</h2>
              <p className="mb-2 text-[11px] text-ink-secondary">{t('admin.backupHint')}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  disabled={backupBusy}
                  onClick={() => void onBackup()}
                >
                  {t('admin.backupExport')}
                </Button>
                <Button
                  variant="ghost"
                  disabled={backupBusy}
                  onClick={() => setRestoreOpen(true)}
                >
                  {t('admin.backupRestore')}
                </Button>
              </div>
            </div>
            <div className="border border-dashed border-desk p-2">
              <h2 className="mb-1 font-semibold">{t('admin.sqlcipherTitle')}</h2>
              <p className="text-[11px] text-ink-secondary">{t('admin.sqlcipherHint')}</p>
              {keyringInfo && (
                <p className="mt-1 text-[11px] font-medium text-admin-600">{keyringInfo}</p>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  disabled={e2eeTestBusy}
                  onClick={() => void onE2eeSelfTest()}
                >
                  {t('admin.e2eeTest')}
                </Button>
              </div>
              <p className="mt-1 text-[11px] text-ink-muted">{t('admin.e2eeDecryptHint')}</p>
              {showAdvanced && (
                <div className="mt-2">
                  <Button
                    variant="secondary"
                    disabled={migrateBusy}
                    onClick={() => void onMigrateFields()}
                  >
                    {t('admin.migrateE2ee')}
                  </Button>
                  <p className="mt-1 text-[11px] text-ink-muted">{t('admin.migrateE2eeHint')}</p>
                </div>
              )}
            </div>
          </div>

          <Dialog
            open={restoreOpen}
            title={t('admin.restoreConfirmTitle')}
            onClose={() => setRestoreOpen(false)}
            footer={
              <>
                <Button variant="secondary" onClick={() => setRestoreOpen(false)}>
                  {t('common.cancel')}
                </Button>
                <Button variant="primary" onClick={() => void onRestoreConfirm()}>
                  {t('admin.backupRestore')}
                </Button>
              </>
            }
          >
            <p className="text-xs text-ink-secondary">{t('admin.restoreConfirmBody')}</p>
          </Dialog>

          <section className="border border-desk p-3">
            <h2 className="mb-0.5 text-sm font-semibold text-ink">{t('admin.orgHeaderTitle')}</h2>
            <p className="mb-3 text-[11px] text-ink-muted">{t('admin.orgHeaderHint')}</p>
            <div className="space-y-3">
              {ORG_FIELD_PAIRS.map((pair) => (
                <div key={pair.ar} className="grid gap-2 sm:grid-cols-2">
                  <label className="flex min-w-0 flex-col gap-0.5 text-xs text-ink-secondary">
                    <span className="font-medium leading-tight text-ink">
                      {t(pair.labelKey)} — {t('admin.orgAr')}
                    </span>
                    <textarea
                      className="desk-control min-h-[3.25rem] resize-y py-1.5 leading-snug"
                      dir="rtl"
                      rows={pair.labelKey === 'admin.orgPlace' ? 1 : 2}
                      value={orgDraft[pair.ar]}
                      onChange={(e) => setOrgField(pair.ar, e.target.value)}
                    />
                  </label>
                  <label className="flex min-w-0 flex-col gap-0.5 text-xs text-ink-secondary">
                    <span className="font-medium leading-tight text-ink">
                      {t(pair.labelKey)} — {t('admin.orgFr')}
                    </span>
                    <textarea
                      className="desk-control min-h-[3.25rem] resize-y py-1.5 leading-snug"
                      dir="ltr"
                      rows={pair.labelKey === 'admin.orgPlace' ? 1 : 2}
                      value={orgDraft[pair.fr]}
                      onChange={(e) => setOrgField(pair.fr, e.target.value)}
                    />
                  </label>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </PageFrame>
  );
}
