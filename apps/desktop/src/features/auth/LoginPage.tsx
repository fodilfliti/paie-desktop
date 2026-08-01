import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import logoUrl from '../../assets/ojordesk-logo.svg';
import { Button, TextField } from '../../components/ui';
import { useAuth } from './types';

/** Preprod: show admin seed creds on login. Remove before real prod. */
const SHOW_PREPROD_ADMIN_CREDS = true;
const PREPROD_ADMIN_USER = 'admin';
const PREPROD_ADMIN_PASS = 'CHANGE_ME_admin';

export function LoginPage() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const [username, setUsername] = useState(
    SHOW_PREPROD_ADMIN_CREDS ? PREPROD_ADMIN_USER : '',
  );
  const [password, setPassword] = useState(
    SHOW_PREPROD_ADMIN_CREDS ? PREPROD_ADMIN_PASS : '',
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const err = await login(username, password);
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
            <div className="text-[11px] text-white/75">{t('app.subtitle')}</div>
          </div>
        </div>
        <div className="space-y-2.5 bg-desk-chrome px-3 py-3">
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
          {error && <p className="text-xs font-semibold text-danger">{error}</p>}
          <Button type="submit" variant="primary" disabled={busy} className="!h-8 w-full">
            {busy ? t('common.loading') : t('auth.login')}
          </Button>
          {SHOW_PREPROD_ADMIN_CREDS ? (
            <p className="text-center text-[10px] text-ink-muted">{t('auth.demoHint')}</p>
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
          <p className="text-[11px] text-white/75">{user?.displayName}</p>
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
            <Button type="submit" variant="primary" className="flex-1">
              {t('auth.unlock')}
            </Button>
            <Button type="button" variant="secondary" onClick={logout}>
              {t('auth.logout')}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
