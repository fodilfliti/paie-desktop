import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  APP_SETTING_KEYS,
  DEPLOY_MODES,
  isLiveSyncMode,
  parseDeployMode,
  type DeployMode,
} from '@paie/shared';
import {
  Button,
  Checkbox,
  CommandBar,
  CommandSep,
  DataGrid,
  Dialog,
  FilterCount,
  FilterSearch,
  GridFilterBar,
  PageFrame,
  Section,
  Select,
  useFlashMsg,
  TextField,
  Icons,
} from '../../components/ui';
import {
  desktopBootstrap,
  canOverrideDeployModeInUi,
  showAdvancedAdminTools,
} from '../../config/env';
import { queryAll, runSql } from '../../db/client';
import { LegacyImportPanel } from '../admin/legacy-import/LegacyImportPanel';
import { hashPassword } from '../auth/password';
import { useAuth } from '../auth/types';
import { matchesWorkerSearch } from '../../lib/workerSearch';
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
  SyncConflictReviewPanel,
  type SyncProgress,
} from '../sync';
import { AdminAccessPanel } from '../access';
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
          <Button icon={Icons.users} variant="primary" onClick={() => go({ page: 'admin-users' })}>
            {t('admin.appLogins')}
          </Button>
          <Button icon={Icons.network} variant="secondary" onClick={() => go({ page: 'admin-settings' })}>
            {t('admin.deploy')}
          </Button>
          <Button icon={Icons.backup} variant="secondary" onClick={() => go({ page: 'admin-backup' })}>
            {t('admin.backupNav')}
          </Button>
          <Button icon={Icons.restore} variant="secondary" onClick={() => go({ page: 'admin-restore' })}>
            {t('menu.restoreDatabase')}
          </Button>
          <Button icon={Icons.org} variant="secondary" onClick={() => go({ page: 'admin-org' })}>
            {t('admin.orgNav')}
          </Button>
          <Button icon={Icons.payroll} variant="secondary" onClick={() => go({ page: 'admin-payroll-params' })}>
            {t('admin.payrollParamsNav')}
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

type AdminUserRow = {
  id: string;
  username: string;
  display_name: string;
  is_active: number;
  role_code: RolePick;
};

function isProtectedSuperadmin(uname: string): boolean {
  const hidden = desktopBootstrap.hiddenAdminUsername.trim().toLowerCase();
  const u = uname.trim().toLowerCase();
  return Boolean((hidden && u === hidden) || u === 'superadmin');
}

function normalizeRolePick(raw: string | null | undefined): RolePick {
  if (raw === 'admin' || raw === 'accountant' || raw === 'personnel') return raw;
  return 'personnel';
}

export function AdminUsersPage() {
  const { t } = useTranslation();
  const { go, user: currentUser } = useAuth();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<RolePick>('personnel');
  const { setMsg, setMsgTone } = useFlashMsg();
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPwd, setResetPwd] = useState('');
  const [resetErr, setResetErr] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<AdminUserRow | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editRole, setEditRole] = useState<RolePick>('personnel');
  const [editErr, setEditErr] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null);
  const [userSearch, setUserSearch] = useState('');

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
    const rows = await queryAll<{
      id: string;
      username: string;
      display_name: string;
      is_active: number;
      role_code: string | null;
    }>(
      `SELECT u.id, u.username, u.display_name, u.is_active,
              (SELECT r.code
                 FROM user_roles ur
                 JOIN roles r ON r.id = ur.role_id AND r.is_deleted = 0
                WHERE ur.user_id = u.id AND ur.is_deleted = 0
                ORDER BY CASE r.code WHEN 'admin' THEN 1 WHEN 'accountant' THEN 2 ELSE 3 END
                LIMIT 1) AS role_code
         FROM users u
        WHERE u.is_deleted = 0
        ORDER BY u.username`,
    );
    setUsers(
      rows.map((r) => ({
        ...r,
        role_code: normalizeRolePick(r.role_code),
      })),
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
    const uname = username.trim();
    if (uname.toLowerCase() === desktopBootstrap.hiddenAdminUsername.trim().toLowerCase()) {
      flash(t('admin.userLocalOnlyBlocked'), 'error');
      return;
    }
    const existing = await queryAll<{ id: string }>(
      `SELECT id FROM users WHERE username=? AND is_deleted=0 LIMIT 1`,
      [uname],
    );
    if (existing[0]) {
      flash(t('admin.userExists'), 'error');
      return;
    }
    const id = crypto.randomUUID();
    const roleLinkId = crypto.randomUUID();
    const now = new Date().toISOString();
    const hash = hashPassword(password);
    try {
      await runSql(
        `INSERT INTO users (id, username, password_hash, display_name, is_active, created_at, updated_at, is_deleted, is_synced)
         VALUES (?, ?, ?, ?, 1, ?, ?, 0, 0)`,
        [id, uname, hash, uname, now, now],
      );
      await runSql(
        `INSERT INTO user_roles (id, user_id, role_id, created_at, updated_at, is_deleted, is_synced)
         VALUES (?, ?, ?, ?, ?, 0, 0)`,
        [roleLinkId, id, ROLE_IDS[role], now, now],
      );
      scheduleAfterMutation('users', id);
      scheduleAfterMutation('user_roles', roleLinkId);
      clearForm();
      setCreateOpen(false);
      flash(t('admin.userCreated'));
      await reload();
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    }
  }

  async function applyReset() {
    if (!resetId) return;
    const target = users.find((u) => u.id === resetId);
    if (target && isProtectedSuperadmin(target.username)) {
      flash(t('admin.userLocalOnlyBlocked'), 'error');
      closeReset();
      return;
    }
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
    const now = new Date().toISOString();
    await runSql(`UPDATE users SET password_hash=?, updated_at=?, is_synced=0 WHERE id=?`, [
      hash,
      now,
      resetId,
    ]);
    scheduleAfterMutation('users', resetId);
    setResetId(null);
    setResetPwd('');
    flash(t('admin.saved'));
  }

  async function toggleActive(userId: string, currentlyActive: number) {
    const row = users.find((u) => u.id === userId);
    if (row && isProtectedSuperadmin(row.username)) {
      flash(t('admin.userLocalOnlyBlocked'), 'error');
      return;
    }
    if (currentlyActive && currentUser?.id === userId) {
      flash(t('admin.cannotDeleteSelf'), 'error');
      return;
    }
    const now = new Date().toISOString();
    const next = currentlyActive ? 0 : 1;
    await runSql(`UPDATE users SET is_active=?, updated_at=?, is_synced=0 WHERE id=?`, [
      next,
      now,
      userId,
    ]);
    scheduleAfterMutation('users', userId);
    flash(t('admin.saved'));
    await reload();
  }

  function openEdit(u: AdminUserRow) {
    if (isProtectedSuperadmin(u.username)) {
      flash(t('admin.userLocalOnlyBlocked'), 'error');
      return;
    }
    setEditTarget(u);
    setEditUsername(u.username);
    setEditDisplayName(u.display_name || u.username);
    setEditRole(u.role_code);
    setEditErr(null);
  }

  function closeEdit() {
    setEditTarget(null);
    setEditErr(null);
  }

  async function saveEdit() {
    if (!editTarget) return;
    if (isProtectedSuperadmin(editTarget.username)) {
      flash(t('admin.userLocalOnlyBlocked'), 'error');
      closeEdit();
      return;
    }
    const nextUsername = editUsername.trim();
    const nextDisplay = editDisplayName.trim() || nextUsername;
    if (!nextUsername) {
      setEditErr(t('admin.usernameRequired'));
      return;
    }
    if (isProtectedSuperadmin(nextUsername)) {
      setEditErr(t('admin.userLocalOnlyBlocked'));
      return;
    }
    const dup = users.find(
      (u) => u.id !== editTarget.id && u.username.toLowerCase() === nextUsername.toLowerCase(),
    );
    if (dup) {
      setEditErr(t('admin.usernameExists'));
      return;
    }
    const now = new Date().toISOString();
    try {
      await runSql(
        `UPDATE users SET username=?, display_name=?, updated_at=?, is_synced=0 WHERE id=?`,
        [nextUsername, nextDisplay, now, editTarget.id],
      );
      scheduleAfterMutation('users', editTarget.id);

      const existingLinks = await queryAll<{ id: string; role_id: string }>(
        `SELECT id, role_id FROM user_roles WHERE user_id=? AND is_deleted=0`,
        [editTarget.id],
      );
      const targetRoleId = ROLE_IDS[editRole];
      const alreadyHasExact =
        existingLinks.length === 1 && existingLinks[0]?.role_id === targetRoleId;
      if (!alreadyHasExact) {
        for (const link of existingLinks) {
          await runSql(
            `UPDATE user_roles SET is_deleted=1, updated_at=?, is_synced=0 WHERE id=?`,
            [now, link.id],
          );
          scheduleAfterMutation('user_roles', link.id);
        }
        const newLinkId = crypto.randomUUID();
        await runSql(
          `INSERT INTO user_roles (id, user_id, role_id, created_at, updated_at, is_deleted, is_synced)
           VALUES (?, ?, ?, ?, ?, 0, 0)`,
          [newLinkId, editTarget.id, targetRoleId, now, now],
        );
        scheduleAfterMutation('user_roles', newLinkId);
      }

      closeEdit();
      flash(t('admin.saved'));
      await reload();
    } catch (e) {
      setEditErr(e instanceof Error ? e.message : String(e));
    }
  }

  async function confirmDeleteUser() {
    if (!deleteTarget) return;
    if (isProtectedSuperadmin(deleteTarget.username)) {
      flash(t('admin.userLocalOnlyBlocked'), 'error');
      setDeleteTarget(null);
      return;
    }
    if (currentUser?.id === deleteTarget.id) {
      flash(t('admin.cannotDeleteSelf'), 'error');
      setDeleteTarget(null);
      return;
    }
    const now = new Date().toISOString();
    const links = await queryAll<{ id: string }>(
      `SELECT id FROM user_roles WHERE user_id=? AND is_deleted=0`,
      [deleteTarget.id],
    );
    for (const link of links) {
      await runSql(
        `UPDATE user_roles SET is_deleted=1, updated_at=?, is_synced=0 WHERE id=?`,
        [now, link.id],
      );
      scheduleAfterMutation('user_roles', link.id);
    }
    await runSql(
      `UPDATE users SET is_deleted=1, is_active=0, updated_at=?, is_synced=0 WHERE id=?`,
      [now, deleteTarget.id],
    );
    scheduleAfterMutation('users', deleteTarget.id);
    setDeleteTarget(null);
    flash(t('admin.userDeleted'));
    await reload();
  }

  function roleLabel(code: RolePick): string {
    if (code === 'admin') return t('admin.roleAdmin');
    if (code === 'accountant') return t('admin.roleAccountant');
    return t('admin.rolePersonnel');
  }

  function closeReset() {
    setResetId(null);
    setResetPwd('');
    setResetErr(null);
  }

  const displayUsers = users.filter((u) =>
    matchesWorkerSearch(userSearch, u.username, u.display_name),
  );

  return (
    <PageFrame
      title={t('admin.usersTitle')}
      subtitle={t('admin.usersHint')}
      command={
        <CommandBar>
          <Button icon={Icons.back} variant="ghost" onClick={() => go({ page: 'admin' })}>
            {t('admin.title')}
          </Button>
          <CommandSep />
          <Button
            icon={Icons.addWorker}
            variant="primary"
            onClick={() => {
              clearForm();
              setCreateOpen(true);
            }}
          >
            {t('admin.create')}
          </Button>
        </CommandBar>
      }
    >
      <DataGrid
        rows={displayUsers}
        rowNumbers
        toolbar={
          <GridFilterBar>
            <FilterSearch
              placeholder={t('admin.searchUser')}
              value={userSearch}
              onChange={setUserSearch}
            />
            <FilterCount
              label={t('common.rowsShown')}
              shown={displayUsers.length}
              total={users.length}
            />
          </GridFilterBar>
        }
        columns={[
          {
            key: 'u',
            header: t('auth.username'),
            cell: (u) => <span className="font-mono font-semibold text-navy">{u.username}</span>,
          },
          {
            key: 'd',
            header: t('personnel.colName'),
            cell: (u) => <span className="font-medium">{u.display_name}</span>,
          },
          {
            key: 'r',
            header: t('admin.role'),
            width: '150px',
            cell: (u) =>
              isProtectedSuperadmin(u.username) ? (
                <span className="inline-flex items-center rounded-sm border border-amber-700/30 bg-amber-50 px-2 py-0.5 text-[12px] font-semibold text-amber-900">
                  {t('admin.protectedSuperadmin')}
                </span>
              ) : (
                <span className="inline-flex items-center rounded-sm border border-desk bg-desk-chrome px-2 py-0.5 text-[12px] font-semibold text-navy">
                  {roleLabel(u.role_code)}
                </span>
              ),
          },
          {
            key: 'a',
            header: t('personnel.status'),
            width: '90px',
            cell: (u) => (
              <span
                className={`inline-flex items-center rounded-sm border px-2 py-0.5 text-[12px] font-semibold ${
                  u.is_active
                    ? 'border-emerald-700/30 bg-emerald-50 text-emerald-800'
                    : 'border-desk bg-desk-chrome text-ink-muted'
                }`}
              >
                {u.is_active ? t('common.yes') : t('common.no')}
              </span>
            ),
          },
          {
            key: 'x',
            header: t('common.actions'),
            width: '360px',
            stopRowClick: true,
            cell: (u) => {
              const isSuper = isProtectedSuperadmin(u.username);
              const isSelf = currentUser?.id === u.id;
              if (isSuper) {
                return (
                  <span className="text-[12px] text-ink-muted">
                    {t('admin.protectedSuperadmin')}
                  </span>
                );
              }
              return (
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Button
                    icon={Icons.edit}
                    variant="secondary"
                    onClick={() => openEdit(u)}
                  >
                    {t('admin.editUser')}
                  </Button>
                  <Button
                    icon={Icons.resetPassword}
                    variant="secondary"
                    onClick={() => {
                      setResetErr(null);
                      setResetPwd('');
                      setResetId(u.id);
                    }}
                  >
                    {t('admin.resetPassword')}
                  </Button>
                  <Button
                    icon={Icons.deactivate}
                    variant="ghost"
                    disabled={isSelf && Boolean(u.is_active)}
                    onClick={() => void toggleActive(u.id, u.is_active)}
                  >
                    {u.is_active ? t('admin.deactivateUser') : t('admin.activateUser')}
                  </Button>
                  <Button
                    icon={Icons.delete}
                    variant="danger"
                    disabled={isSelf}
                    onClick={() => setDeleteTarget(u)}
                  >
                    {t('admin.deleteUser')}
                  </Button>
                </span>
              );
            },
          },
        ]}
      />
      <Dialog
        open={createOpen}
        title={t('admin.create')}
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <Button icon={Icons.cancel} variant="secondary" onClick={() => setCreateOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button icon={Icons.addWorker} variant="primary" onClick={() => void createUser()}>
              {t('admin.create')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <TextField
            label={t('auth.username')}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            dir="ltr"
          />
          <TextField
            label={t('auth.password')}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            dir="ltr"
          />
          <Select
            label={t('admin.role')}
            value={role}
            onChange={(e) => setRole(e.target.value as RolePick)}
          >
            <option value="personnel">{t('admin.rolePersonnel')}</option>
            <option value="accountant">{t('admin.roleAccountant')}</option>
            <option value="admin">{t('admin.roleAdmin')}</option>
          </Select>
        </div>
      </Dialog>
      <Dialog
        open={!!editTarget}
        title={t('admin.editUserTitle')}
        onClose={closeEdit}
        footer={
          <>
            <Button icon={Icons.cancel} variant="secondary" onClick={closeEdit}>
              {t('common.cancel')}
            </Button>
            <Button icon={Icons.save} variant="primary" onClick={() => void saveEdit()}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <TextField
            label={t('auth.username')}
            value={editUsername}
            error={editErr}
            onChange={(e) => {
              setEditUsername(e.target.value);
              setEditErr(null);
            }}
            dir="ltr"
          />
          <TextField
            label={t('personnel.colName')}
            value={editDisplayName}
            onChange={(e) => setEditDisplayName(e.target.value)}
          />
          <Select
            label={t('admin.role')}
            value={editRole}
            onChange={(e) => setEditRole(e.target.value as RolePick)}
          >
            <option value="personnel">{t('admin.rolePersonnel')}</option>
            <option value="accountant">{t('admin.roleAccountant')}</option>
            <option value="admin">{t('admin.roleAdmin')}</option>
          </Select>
        </div>
      </Dialog>
      <Dialog
        open={!!deleteTarget}
        title={t('admin.deleteUserTitle')}
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <Button icon={Icons.cancel} variant="secondary" onClick={() => setDeleteTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button icon={Icons.delete} variant="danger" onClick={() => void confirmDeleteUser()}>
              {t('admin.deleteUser')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink">
          {t('admin.deleteUserConfirm', { username: deleteTarget?.username ?? '' })}
        </p>
      </Dialog>
      <Dialog
        open={!!resetId}
        title={t('admin.resetPassword')}
        onClose={closeReset}
        footer={
          <>
            <Button icon={Icons.cancel} variant="secondary" onClick={closeReset}>
              {t('common.cancel')}
            </Button>
            <Button icon={Icons.save} variant="primary" onClick={() => void applyReset()}>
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
  const { go, user, isHiddenSuper } = useAuth();
  const [mode, setMode] = useState<DeployMode>(desktopBootstrap.deployMode);
  const [syncUrl, setSyncUrl] = useState(desktopBootstrap.syncBaseUrl);
  const { setMsg, setMsgTone } = useFlashMsg();
  const [loadedMode, setLoadedMode] = useState<DeployMode>(desktopBootstrap.deployMode);
  const [loadedUrl, setLoadedUrl] = useState(desktopBootstrap.syncBaseUrl);
  const [syncBusy, setSyncBusy] = useState(false);
  const [lastSyncInfo, setLastSyncInfo] = useState('');
  const [pendingOutbox, setPendingOutbox] = useState(0);
  const [syncAuto, setSyncAuto] = useState(false);
  const [acctEditPersonnel, setAcctEditPersonnel] = useState(true);
  const [syncProgress, setSyncProgress] = useState<SyncProgress>(() => getSyncProgress());
  const [serverProbe, setServerProbe] = useState('');
  const [serverProbeTone, setServerProbeTone] = useState<'ok' | 'error' | 'info'>('info');
  const [firstUploadDone, setFirstUploadDone] = useState(false);
  const [deployHelpOpen, setDeployHelpOpen] = useState(false);
  const canEditMode = canOverrideDeployModeInUi(user?.username);
  const showSyncUrl = mode !== 'standalone';
  const liveSync = isLiveSyncMode(mode);
  const showCloudSync = mode === 'cloud_pending' || liveSync;
  const modeHintKey =
    (
      {
        standalone: 'admin.deployModeHint_standalone',
        cloud_pending: 'admin.deployModeHint_cloud_pending',
        cloud_active: 'admin.deployModeHint_cloud_active',
        lan_hub: 'admin.deployModeHint_lan_hub',
      } as const
    )[mode] ?? 'admin.deployModeHint_standalone';
  const modeLabelKey = (m: DeployMode) => `admin.deployModeLabel_${m}` as const;
  // Only the live running flag (snapshot ORs drain lock). Do NOT treat phase alone as
  // active — stale phase=push after finish kept Stop button stuck until remount.
  const syncActive = syncProgress.running;
  const syncCancelling = syncActive && syncProgress.message === 'cancel-requested';

  useEffect(() => {
    let wasRunning = false;
    let lastUpdatedAt = '';
    const apply = (p: SyncProgress) => {
      lastUpdatedAt = p.updatedAt;
      setSyncProgress(p);
    };
    const unsub = subscribeSyncProgress(apply);
    // Keep UI live for manual + auto drain; flush one more tick after lock clears
    // so Stop → Sync Now and bar/% update without leaving the page.
    const tick = window.setInterval(() => {
      const snap = getSyncProgress();
      const nowRunning = isSyncRunning() || snap.running;
      if (snap.updatedAt !== lastUpdatedAt || nowRunning || wasRunning) {
        apply(snap);
      }
      if (nowRunning || wasRunning) {
        void countPendingOutbox()
          .then((n) => setPendingOutbox(n))
          .catch(() => {});
      }
      if (wasRunning && !isSyncRunning()) {
        void (async () => {
          try {
            const rows = await queryAll<{ key: string; value_plain: string | null }>(
              `SELECT key, value_plain FROM app_settings
               WHERE key IN (?, ?) AND is_deleted=0`,
              [APP_SETTING_KEYS.lastSyncAt, APP_SETTING_KEYS.lastSyncError],
            );
            const lastAt = rows.find((r) => r.key === APP_SETTING_KEYS.lastSyncAt)?.value_plain;
            const lastErr = rows.find((r) => r.key === APP_SETTING_KEYS.lastSyncError)?.value_plain;
            if (lastAt || lastErr) {
              setLastSyncInfo([lastAt, lastErr].filter(Boolean).join(' · '));
              if (lastAt) setFirstUploadDone(true);
            }
          } catch {
            /* ignore */
          }
        })();
      }
      wasRunning = isSyncRunning();
    }, 250);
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
        if (r.key === APP_SETTING_KEYS.accountantCanEditPersonnel) {
          const raw = r.value_plain;
          setAcctEditPersonnel(
            raw == null || raw.trim() === ''
              ? true
              : ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase()),
          );
        }
      }
      setMode(m);
      setSyncUrl(u);
      setLoadedMode(m);
      setLoadedUrl(u);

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

      // Probe server whenever Admin opens settings in a live sync mode
      if (isLiveSyncMode(m) && u.trim()) {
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
      const modeChanged = mode !== loadedMode;
      const urlChanged = syncUrl.trim() !== loadedUrl.trim();
      if ((modeChanged || urlChanged) && !canEditMode) {
        setMsg(t('admin.deployModeLocked'));
        setMsgTone('error');
        setMode(loadedMode);
        setSyncUrl(loadedUrl);
        return;
      }

      const modeBecameActive = isLiveSyncMode(mode);

      if (modeBecameActive && syncUrl.trim() && (urlChanged || modeChanged)) {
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
        // Live modes: force auto sync so clients sync without toggling mode.
        await setSyncAutoEnabled(true);
        setSyncAuto(true);
        setLoadedMode(mode);
        setLoadedUrl(syncUrl);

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
          setMsg(
            isHiddenSuper
              ? t('admin.syncProbeEmptyHint')
              : t('admin.syncProbeEmptyHintLocked'),
          );
          setMsgTone('ok');
        }
        return;
      }

      await upsertSetting(APP_SETTING_KEYS.deployMode, mode);
      await upsertSetting(APP_SETTING_KEYS.syncBaseUrl, syncUrl);
      if (modeChanged || urlChanged) {
        if (isLiveSyncMode(mode)) {
          await setSyncAutoEnabled(true);
          setSyncAuto(true);
        } else if (mode === 'standalone') {
          await setSyncAutoEnabled(false);
          setSyncAuto(false);
        }
      }
      setLoadedMode(mode);
      setLoadedUrl(syncUrl);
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
    setMsg(t('common.discard'));
    setMsgTone('ok');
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
      setSyncProgress(getSyncProgress());
      try {
        setPendingOutbox(await countPendingOutbox());
      } catch {
        /* ignore */
      }
    }
  }

  async function onBootstrapConnect() {
    if (!isHiddenSuper) {
      setMsg(t('admin.syncBootstrapDenied'));
      setMsgTone('error');
      return;
    }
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
      setSyncProgress(getSyncProgress());
      try {
        setPendingOutbox(await countPendingOutbox());
      } catch {
        /* ignore */
      }
    }
  }

  async function onToggleSyncAuto(next: boolean) {
    if (!canEditMode) {
      setMsg(t('admin.deployModeLocked'));
      setMsgTone('error');
      return;
    }
    setSyncAuto(next);
    try {
      await setSyncAutoEnabled(next);
      setSyncProgress(getSyncProgress());
      setMsg(next ? t('admin.syncAutoOn') : t('admin.syncAutoOff'));
      setMsgTone('ok');
    } catch (e) {
      setSyncAuto(!next);
      setMsg(e instanceof Error ? e.message : String(e));
      setMsgTone('error');
    }
  }

  async function onToggleAcctEditPersonnel(next: boolean) {
    setAcctEditPersonnel(next);
    try {
      await upsertSetting(APP_SETTING_KEYS.accountantCanEditPersonnel, next ? 'true' : 'false');
      setMsg(next ? t('admin.acctEditPersonnelOn') : t('admin.acctEditPersonnelOff'));
      setMsgTone('ok');
    } catch (e) {
      setAcctEditPersonnel(!next);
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
      setSyncProgress(getSyncProgress());
      try {
        setPendingOutbox(await countPendingOutbox());
      } catch {
        /* ignore */
      }
    }
  }

  return (
    <PageFrame
      title={t('admin.settingsTitle')}
      subtitle={t('admin.envBootstrap', { mode: desktopBootstrap.deployMode })}
      command={
        <CommandBar>
          <Button icon={Icons.back} variant="ghost" onClick={() => go({ page: 'admin' })}>
            {t('admin.title')}
          </Button>
          <CommandSep />
          {canEditMode ? (
            <>
              <Button icon={Icons.save} variant="primary" onClick={() => void save()}>
                {t('common.save')}
              </Button>
              <Button icon={Icons.discard} variant="secondary" onClick={discard}>
                {t('common.discard')}
              </Button>
            </>
          ) : null}
        </CommandBar>
      }
    >
      <div className="min-h-0 flex-1 overflow-auto p-3 text-xs">
        <div className="max-w-3xl space-y-4">
          <div className="max-w-2xl space-y-3">
            <Section>
            <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1">
                  {canEditMode ? (
                    <Select
                      label={t('shell.statusMode')}
                      value={mode}
                      onChange={(e) => setMode(e.target.value as DeployMode)}
                    >
                      {DEPLOY_MODES.map((m) => (
                        <option key={m} value={m}>
                          {t(modeLabelKey(m))}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <div>
                      <div className="mb-1 text-[13px] font-medium text-ink">{t('shell.statusMode')}</div>
                      <div className="desk-control flex h-7 items-center px-2 text-[14px] font-semibold">
                        {t(modeLabelKey(mode))}
                      </div>
                      <p className="mt-1 text-[13px] text-ink-muted">{t('admin.deployModeLockedHint')}</p>
                    </div>
                  )}
                </div>
                {canEditMode ? (
                  <Button icon={Icons.help}
                    variant="ghost"
                    type="button"
                    className="mb-0.5 shrink-0"
                    onClick={() => setDeployHelpOpen(true)}
                  >
                    {t('admin.deployModeHelpBtn')}
                  </Button>
                ) : null}
              </div>
              <p className="text-[13px] leading-snug text-ink-secondary">{t(modeHintKey)}</p>
            </div>
            {showSyncUrl ? (
              canEditMode ? (
                <TextField
                  label={t('admin.syncUrl')}
                  type="url"
                  value={syncUrl}
                  onChange={(e) => setSyncUrl(e.target.value)}
                  placeholder="https://…"
                />
              ) : (
                <div>
                  <div className="mb-1 text-[13px] font-medium text-ink">{t('admin.syncUrl')}</div>
                  <div className="desk-control flex h-7 items-center overflow-hidden px-2 font-mono text-[13px]">
                    {syncUrl.trim() || '—'}
                  </div>
                  <p className="mt-1 text-[13px] text-ink-muted">{t('admin.syncUrlLockedHint')}</p>
                </div>
              )
            ) : (
              <p className="text-[13px] text-ink-muted">{t('admin.syncUrlHiddenStandalone')}</p>
            )}
            </div>
            </Section>
            {showCloudSync ? (
              <Section
                title={t('admin.syncTitle')}
                hint={t('admin.syncHint')}
                actions={
                  <>
                    {syncActive ? (
                      <Button icon={Icons.stop}
                        variant="secondary"
                        disabled={syncCancelling}
                        onClick={() => {
                          requestCancelSyncDrain();
                          setSyncProgress(getSyncProgress());
                          setMsg(t('admin.syncCancelRequested'));
                          setMsgTone('ok');
                        }}
                      >
                        {syncCancelling ? t('admin.syncStopping') : t('admin.syncStop')}
                      </Button>
                    ) : (
                      <Button icon={Icons.syncNow}
                        variant="primary"
                        disabled={syncBusy || !liveSync}
                        onClick={() => void onSyncNow()}
                      >
                        {t('admin.syncNow')}
                      </Button>
                    )}
                    {isHiddenSuper ? (
                      <Button icon={Icons.syncDownload}
                        variant="ghost"
                        disabled={syncBusy || syncActive}
                        onClick={() => void onBootstrapConnect()}
                      >
                        {t('admin.syncBootstrap')}
                      </Button>
                    ) : null}
                    <Button icon={Icons.rehydrate}
                      variant="ghost"
                      disabled={syncBusy || syncActive || !liveSync}
                      onClick={() => void onRehydrate()}
                    >
                      {t('admin.syncRehydrate')}
                    </Button>
                  </>
                }
              >
                {mode === 'cloud_pending' ? (
                  <p className="mb-2 rounded border border-amber-600/35 bg-amber-50 px-2 py-1.5 text-[13px] text-amber-900">
                    {t('admin.deployModeHint_cloud_pending')}
                  </p>
                ) : null}

                <div
                  className={`mb-2 rounded border px-2 py-1.5 text-[13px] ${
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
                            <div className="text-[13px] font-semibold text-ink-secondary">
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
                          {syncCancelling
                            ? t('admin.syncCancelRequested')
                            : t('admin.syncRunningHint')}
                        </p>
                      ) : null}
                    </div>
                  );
                })()}

                {lastSyncInfo ? (
                  <p className="mb-2 text-[13px] text-ink-muted">{lastSyncInfo}</p>
                ) : null}
                <div className="mb-2">
                  {canEditMode ? (
                    <>
                      <Checkbox
                        checked={syncAuto}
                        disabled={!liveSync}
                        onChange={(e) => void onToggleSyncAuto(e.target.checked)}
                        label={
                          firstUploadDone
                            ? t('admin.syncAutoLabel')
                            : t('admin.syncAutoLabelAfterFirst')
                        }
                      />
                      <p className="mt-1 text-[13px] text-ink-secondary">{t('admin.syncAutoHint')}</p>
                    </>
                  ) : (
                    <>
                      <p className="text-[13px] font-medium text-ink">
                        {t('admin.syncAutoLabel')}:{' '}
                        <strong>{syncAuto && liveSync ? t('common.on') : t('common.off')}</strong>
                      </p>
                      <p className="mt-1 text-[13px] text-ink-secondary">
                        {t('admin.syncAutoLockedHint')}
                      </p>
                    </>
                  )}
                </div>
              </Section>
            ) : null}
            <Section title={t('admin.acctPermsTitle')}>
              <Checkbox
                checked={acctEditPersonnel}
                onChange={(e) => void onToggleAcctEditPersonnel(e.target.checked)}
                label={t('admin.acctEditPersonnelLabel')}
              />
              <p className="mt-1 text-[13px] text-ink-secondary">{t('admin.acctEditPersonnelHint')}</p>
            </Section>
            <SyncConflictReviewPanel />
            <AdminAccessPanel />
          </div>

          <Dialog
            open={deployHelpOpen}
            title={t('admin.deployModeHelpTitle')}
            onClose={() => setDeployHelpOpen(false)}
            wide
            footer={
              <Button icon={Icons.ok} variant="primary" onClick={() => setDeployHelpOpen(false)}>
                {t('admin.deployModeHelpClose')}
              </Button>
            }
          >
            <p className="mb-3 text-ink-secondary whitespace-pre-line">
              {t('admin.deployModeHelpIntro')}
            </p>
            <div className="space-y-3">
              {DEPLOY_MODES.map((m) => (
                <section
                  key={m}
                  className={`rounded border px-2.5 py-2 ${
                    m === mode ? 'border-navy bg-navy/5' : 'border-desk bg-surface'
                  }`}
                >
                  <h3 className="mb-1 text-xs font-bold text-navy">{t(modeLabelKey(m))}</h3>
                  <p className="whitespace-pre-line text-[13px] leading-relaxed text-ink-secondary">
                    {t(`admin.deployModeHelp_${m}`)}
                  </p>
                </section>
              ))}
            </div>
          </Dialog>
        </div>
      </div>
    </PageFrame>
  );
}
