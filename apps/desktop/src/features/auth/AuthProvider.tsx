import {
  createElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import i18n from '../../locales/i18n';
import { isHiddenSuperUsername, showRegulatoryPayrollPages } from '../../config/env';
import { openLocalDb, queryAll } from '../../db/client';
import { verifyPassword } from './password';
import {
  AuthContext,
  IDLE_MS,
  NAV_KEY,
  SESSION_KEY,
  type AppPage,
  type AuthUser,
  type NavState,
  type RoleCode,
} from './types';

function pageAllowed(roles: RoleCode[], page: AppPage): boolean {
  if (page === 'home') return true;
  if (page === 'personnel' || page === 'personnel-detail') {
    return roles.some((r) => r === 'admin' || r === 'personnel' || r === 'accountant');
  }
  // RH (personnel) can view pending pay changes read-only; admin/accountant confirm.
  if (page === 'payroll-pending') {
    return roles.some((r) => r === 'admin' || r === 'accountant' || r === 'personnel');
  }
  if (page === 'payroll-declarations' || page === 'payroll-matrices') {
    if (!showRegulatoryPayrollPages()) return false;
    return roles.some((r) => r === 'admin' || r === 'accountant');
  }
  if (
    page === 'payroll' ||
    page === 'payroll-slip' ||
    page === 'payroll-rendement' ||
    page === 'payroll-decomptes' ||
    page === 'payroll-tresor' ||
    page === 'payroll-rappels'
  ) {
    return roles.some((r) => r === 'admin' || r === 'accountant');
  }
  if (page === 'references') {
    return roles.some((r) => r === 'admin' || r === 'accountant');
  }
  if (page === 'reports') {
    return roles.some((r) => r === 'admin' || r === 'accountant' || r === 'personnel');
  }
  // Any role: local auto-backup settings (restore stays admin-gated in the page).
  if (page === 'admin-backup') {
    return roles.some((r) => r === 'admin' || r === 'accountant' || r === 'personnel');
  }
  if (
    page === 'admin' ||
    page === 'admin-users' ||
    page === 'admin-settings' ||
    page === 'admin-org'
  ) {
    return roles.includes('admin');
  }
  return false;
}

function readStoredNav(): NavState {
  try {
    const raw = sessionStorage.getItem(NAV_KEY);
    if (!raw) return { page: 'home' };
    const parsed = JSON.parse(raw) as NavState;
    if (parsed?.page) return parsed;
  } catch {
    /* ignore */
  }
  return { page: 'home' };
}

/** Merge navigation so payroll month + focused worker survive round-trips. */
function mergeNav(prev: NavState, next: NavState): NavState {
  const out: NavState = { ...next };

  // Keep payroll month unless caller clears or replaces it
  if (next.runId === null) {
    delete out.runId;
  } else if (!next.runId && prev.runId && (next.page === 'payroll' || next.page === 'payroll-slip')) {
    out.runId = prev.runId;
  }
  // Sticky focused worker for payroll + personnel list
  if (
    next.page === 'payroll' ||
    next.page === 'payroll-slip' ||
    next.page === 'personnel' ||
    next.page === 'personnel-detail'
  ) {
    if (next.workerId === null) {
      delete out.workerId;
    } else if (next.workerId === undefined && prev.workerId) {
      out.workerId = prev.workerId;
    }
  }
  // Payslip id only on slip page; explicit null clears (e.g. month with no slip yet)
  if (next.page !== 'payroll-slip' || next.payslipId === null) {
    delete out.payslipId;
  }
  return out;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [locked, setLocked] = useState(false);
  const [nav, setNav] = useState<NavState>(() =>
    typeof sessionStorage !== 'undefined' ? readStoredNav() : { page: 'home' },
  );
  const [dbReady, setDbReady] = useState(false);
  const lastTouch = useRef(Date.now());
  const pendingPassword = useRef<string | null>(null);

  useEffect(() => {
    void (async () => {
      await openLocalDb();
      try {
        const { ensureLocalFieldCryptoSetting } = await import('../../crypto/localFieldCryptoMode');
        await ensureLocalFieldCryptoSetting();
      } catch (e) {
        console.warn('[OjorDesk] local field crypto seed failed', e);
      }
      setDbReady(true);
      try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as AuthUser;
        if (parsed?.id && parsed.username) {
          setUser(parsed);
          void import('../sync').then((m) => m.startSyncWorker()).catch(() => {});
        }
      } catch {
        /* ignore */
      }
    })();
  }, []);

  const persist = useCallback((u: AuthUser | null) => {
    if (!u) {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(NAV_KEY);
    } else sessionStorage.setItem(SESSION_KEY, JSON.stringify(u));
  }, []);

  const persistNav = useCallback((n: NavState) => {
    try {
      sessionStorage.setItem(NAV_KEY, JSON.stringify(n));
    } catch {
      /* ignore */
    }
  }, []);

  const touch = useCallback(() => {
    lastTouch.current = Date.now();
  }, []);

  const lock = useCallback(() => {
    if (user) setLocked(true);
  }, [user]);

  useEffect(() => {
    if (!user || locked) return;
    const id = window.setInterval(() => {
      if (Date.now() - lastTouch.current >= IDLE_MS) setLocked(true);
    }, 30_000);
    const onActivity = () => {
      lastTouch.current = Date.now();
    };
    window.addEventListener('pointerdown', onActivity);
    window.addEventListener('keydown', onActivity);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
    };
  }, [user, locked]);

  const login = useCallback(
    async (username: string, password: string): Promise<string | null> => {
      if (!dbReady) return 'auth.dbNotReady';
      const rows = await queryAll<{
        id: string;
        username: string;
        password_hash: string;
        display_name: string;
        is_active: number;
      }>(
        `SELECT id, username, password_hash, display_name, is_active
         FROM users WHERE username = ? AND is_deleted = 0 LIMIT 1`,
        [username.trim()],
      );
      const row = rows[0];
      if (!row || !row.is_active) return 'auth.invalidCredentials';
      if (!verifyPassword(password, row.password_hash)) return 'auth.invalidCredentials';
      const roleRows = await queryAll<{ code: string }>(
        `SELECT r.code FROM user_roles ur
         JOIN roles r ON r.id = ur.role_id
         WHERE ur.user_id = ? AND ur.is_deleted = 0 AND r.is_deleted = 0`,
        [row.id],
      );
      const roles = roleRows
        .map((r) => r.code as RoleCode)
        .filter((c) => c === 'admin' || c === 'accountant' || c === 'personnel');
      if (roles.length === 0) return 'auth.noRole';
      const u: AuthUser = {
        id: row.id,
        username: row.username,
        displayName: row.display_name || row.username,
        roles,
      };
      pendingPassword.current = password;
      setUser(u);
      persist(u);
      setLocked(false);
      setNav({ page: 'home' });
      persistNav({ page: 'home' });
      touch();
      void import('../sync').then((m) => m.startSyncWorker()).catch(() => {});
      return null;
    },
    [dbReady, persist, persistNav, touch],
  );

  const logout = useCallback(() => {
    void (async () => {
      try {
        const { runAutoBackupOnClose } = await import('../admin/dbBackup');
        await runAutoBackupOnClose();
      } catch {
        /* soft-fail — never block logout */
      }
      void import('../sync').then((m) => m.stopSyncWorker()).catch(() => {});
      setUser(null);
      persist(null);
      setLocked(false);
      pendingPassword.current = null;
      setNav({ page: 'home' });
      persistNav({ page: 'home' });
    })();
  }, [persist, persistNav]);

  const unlock = useCallback(
    async (password: string) => {
      if (!user) return false;
      const rows = await queryAll<{ password_hash: string }>(
        `SELECT password_hash FROM users WHERE id = ? LIMIT 1`,
        [user.id],
      );
      const hash = rows[0]?.password_hash;
      if (!hash || !verifyPassword(password, hash)) return false;
      pendingPassword.current = password;
      setLocked(false);
      touch();
      return true;
    },
    [user, touch],
  );

  const go = useCallback(
    (next: NavState) => {
      if (!user) return;
      if (!pageAllowed(user.roles, next.page)) return;
      setNav((prev) => {
        const merged = mergeNav(prev, next);
        persistNav(merged);
        return merged;
      });
      touch();
    },
    [user, touch, persistNav],
  );

  const hasRole = useCallback(
    (...roles: RoleCode[]) => !!user && roles.some((r) => user.roles.includes(r)),
    [user],
  );

  const canAccess = useCallback(
    (page: AppPage) => !!user && pageAllowed(user.roles, page),
    [user],
  );

  const isHiddenSuper = Boolean(user && isHiddenSuperUsername(user.username));

  const value = useMemo(
    () => ({
      user,
      locked,
      nav,
      dbReady,
      isHiddenSuper,
      login,
      logout,
      unlock,
      lock,
      go,
      hasRole,
      canAccess,
      touch,
    }),
    [
      user,
      locked,
      nav,
      dbReady,
      isHiddenSuper,
      login,
      logout,
      unlock,
      lock,
      go,
      hasRole,
      canAccess,
      touch,
    ],
  );

  if (!dbReady) {
    return createElement(
      'div',
      { className: 'flex min-h-screen items-center justify-center text-admin-500' },
      i18n.t('auth.loadingDb'),
    );
  }

  return createElement(AuthContext.Provider, { value }, children);
}
