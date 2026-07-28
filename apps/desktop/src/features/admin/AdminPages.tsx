import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  APP_SETTING_KEYS,
  DEPLOY_MODES,
  parseDeployMode,
  type DeployMode,
} from '@paie/shared';
import {
  Button,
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
import { desktopBootstrap } from '../../config/env';
import { queryAll, runSql } from '../../db/client';
import { LegacyImportPanel } from '../admin/legacy-import/LegacyImportPanel';
import { hashPassword } from '../auth/password';
import { useAuth } from '../auth/types';

const ROLE_IDS = {
  admin: '11111111-1111-4111-8111-111111111101',
  accountant: '11111111-1111-4111-8111-111111111102',
  personnel: '11111111-1111-4111-8111-111111111103',
} as const;

type RolePick = keyof typeof ROLE_IDS;

export function AdminHomePage() {
  const { t } = useTranslation();
  const { go } = useAuth();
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
        <LegacyImportPanel />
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
  const { go } = useAuth();
  const [mode, setMode] = useState<DeployMode>(desktopBootstrap.deployMode);
  const [syncUrl, setSyncUrl] = useState(desktopBootstrap.syncBaseUrl);
  const [sqlcipherNote, setSqlcipherNote] = useState('');
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');
  const [loadedMode, setLoadedMode] = useState<DeployMode>(desktopBootstrap.deployMode);
  const [loadedUrl, setLoadedUrl] = useState(desktopBootstrap.syncBaseUrl);

  useEffect(() => {
    void (async () => {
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
      }
      setMode(m);
      setSyncUrl(u);
      setLoadedMode(m);
      setLoadedUrl(u);
    })();
  }, []);

  async function upsertSetting(key: string, value: string) {
    const existing = await queryAll<{ id: string }>(
      `SELECT id FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
      [key],
    );
    const now = new Date().toISOString();
    if (existing[0]) {
      await runSql(`UPDATE app_settings SET value_plain=?, updated_at=? WHERE id=?`, [
        value,
        now,
        existing[0].id,
      ]);
    } else {
      await runSql(
        `INSERT INTO app_settings (id, key, value_plain, created_at, updated_at, is_deleted, is_synced)
         VALUES (?, ?, ?, ?, ?, 0, 0)`,
        [crypto.randomUUID(), key, value, now, now],
      );
    }
  }

  async function save() {
    try {
      await upsertSetting(APP_SETTING_KEYS.deployMode, mode);
      await upsertSetting(APP_SETTING_KEYS.syncBaseUrl, syncUrl);
      setLoadedMode(mode);
      setLoadedUrl(syncUrl);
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
          <TextField
            label={t('admin.syncUrl')}
            type="url"
            value={syncUrl}
            onChange={(e) => setSyncUrl(e.target.value)}
            placeholder="https://…"
          />
          <div className="border border-dashed border-desk p-2">
            <h2 className="mb-1 font-semibold">{t('admin.sqlcipherTitle')}</h2>
            <Button
              variant="secondary"
              onClick={() => {
                void upsertSetting('sqlcipher_planned', '1');
                setSqlcipherNote(t('admin.sqlcipherDone'));
              }}
            >
              {t('admin.sqlcipherMark')}
            </Button>
            {sqlcipherNote && <p className="mt-1 text-admin-600">{sqlcipherNote}</p>}
          </div>
        </div>
      </div>
    </PageFrame>
  );
}
