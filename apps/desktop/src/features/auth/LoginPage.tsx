import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import logoUrl from '../../assets/ojordesk-logo.svg';
import { Button, TextField, Icons } from '../../components/ui';
import { desktopBootstrap } from '../../config/env';
import { useAuth } from './types';

/** Dev only: quick account switcher + prefill on login. Omitted in production builds. */
const SHOW_DEV_ADMIN_CREDS = import.meta.env.DEV;

interface DevAccount {
  id: string;
  label: string;
  username: string;
  password: string;
}

const DEV_ACCOUNTS: DevAccount[] = SHOW_DEV_ADMIN_CREDS
  ? [
      { id: 'admin', label: 'Admin (admin)', username: 'admin', password: 'CHANGE_ME_admin' },
      {
        id: 'accountant',
        label: 'Accountant (accountant)',
        username: 'accountant',
        password: 'CHANGE_ME_accountant',
      },
      {
        id: 'personnel',
        label: 'Personnel (personnel)',
        username: 'personnel',
        password: 'CHANGE_ME_personnel',
      },
      ...(desktopBootstrap.hiddenAdminUsername && desktopBootstrap.hiddenAdminPassword
        ? [
            {
              id: 'super',
              label: `Superadmin (${desktopBootstrap.hiddenAdminUsername})`,
              username: desktopBootstrap.hiddenAdminUsername,
              password: desktopBootstrap.hiddenAdminPassword,
            },
          ]
        : []),
    ]
  : [];

export function LoginPage() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const [selectedDevId, setSelectedDevId] = useState(DEV_ACCOUNTS[0]?.id ?? '');
  const [username, setUsername] = useState(DEV_ACCOUNTS[0]?.username ?? '');
  const [password, setPassword] = useState(DEV_ACCOUNTS[0]?.password ?? '');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function onSelectDevAccount(id: string) {
    setSelectedDevId(id);
    const acc = DEV_ACCOUNTS.find((a) => a.id === id);
    if (acc) {
      setUsername(acc.username);
      setPassword(acc.password);
      setError(null);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const err = await login(username, password, rememberMe);
    if (err) setError(t(err));
    setBusy(false);
  }

  return (
    <div className="flex h-full min-h-screen items-center justify-center bg-desk px-4">
      <form
        onSubmit={(e) => void onSubmit(e)}
        className="w-full max-w-sm rounded-sm border border-strong bg-desk-raised shadow-dialog"
      >
        <div className="flex items-center gap-2 border-b border-desk bg-titlebar px-3 py-2.5 text-titlebar">
          <img src={logoUrl} alt="" className="h-8 w-8 rounded-sm bg-white/10 p-0.5" />
          <div>
            <div className="text-sm font-semibold text-titlebar">{t('app.name')}</div>
            <div className="text-[13px] text-white/75">{t('app.subtitle')}</div>
          </div>
        </div>
        <div className="space-y-2.5 bg-desk-chrome px-3 py-3">
          {SHOW_DEV_ADMIN_CREDS && DEV_ACCOUNTS.length > 0 ? (
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-ink-muted">
                Dev quick login
              </span>
              <select
                value={selectedDevId}
                onChange={(e) => onSelectDevAccount(e.target.value)}
                className="h-8 w-full rounded-sm border border-strong bg-desk-raised px-2 text-xs text-ink"
              >
                {DEV_ACCOUNTS.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <TextField
            label={t('auth.username')}
            value={username}
            autoComplete="username"
            onChange={(e) => setUsername(e.target.value)}
          />
          <TextField
            label={t('auth.password')}
            type="password"
            value={password}
            autoComplete="current-password"
            onChange={(e) => setPassword(e.target.value)}
          />
          <label className="flex cursor-pointer items-center gap-2 text-xs text-ink">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-3.5 w-3.5 rounded-sm border-strong accent-brand"
            />
            <span>{t('auth.rememberMe')}</span>
          </label>
          {error && <p className="text-xs font-semibold text-danger">{error}</p>}
          <Button icon={Icons.login} type="submit" variant="primary" disabled={busy} className="!h-8 w-full">
            {busy ? t('common.loading') : t('auth.login')}
          </Button>
          {SHOW_DEV_ADMIN_CREDS ? (
            <p className="text-center text-[12px] text-ink-muted">{t('auth.demoHint')}</p>
          ) : null}
        </div>
      </form>
    </div>
  );
}

export function LockOverlay() {
  const { t } = useTranslation();
  const { unlock, logout, user } = useAuth();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function onUnlock(e: React.FormEvent) {
    e.preventDefault();
    const ok = await unlock(password);
    if (!ok) setError(t('auth.invalidPassword'));
    else {
      setError(null);
      setPassword('');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <form
        onSubmit={(e) => void onUnlock(e)}
        className="w-full max-w-xs rounded-sm border border-strong bg-desk-raised shadow-dialog"
      >
        <div className="border-b border-desk bg-titlebar px-3 py-2 text-titlebar">
          <h2 className="text-sm font-semibold text-titlebar">{t('auth.locked')}</h2>
          <p className="text-[13px] text-white/75">{user?.displayName}</p>
        </div>
        <div className="space-y-2 bg-desk-chrome px-3 py-3">
          <TextField
            label={t('auth.password')}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && <p className="text-xs font-semibold text-danger">{error}</p>}
          <div className="flex gap-1.5">
            <Button icon={Icons.unlock} type="submit" variant="primary" className="flex-1">
              {t('auth.unlock')}
            </Button>
            <Button icon={Icons.logout} type="button" variant="secondary" onClick={logout}>
              {t('auth.logout')}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
