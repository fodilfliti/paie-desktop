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
  DETAIL_WINDOW_LABEL,
  EV_ACTIVITY,
  EV_NAVIGATE_MAIN,
  EV_SESSION,
  MAIN_WINDOW_LABEL,
  closeCurrentDetailWindow,
  currentDetailKind,
  detailKindOfPage,
  detailPageOf,
  emitToWindow,
  isTauriRuntime,
  listenHere,
  navFromDetailHash,
  type SessionEventPayload,
} from '../windows/detailEvents';
import { consumeSessionHandoff, openDetailWindow } from '../windows/detailWindows';
import {
  AuthContext,
  IDLE_MS,
  NAV_KEY,
  REMEMBER_KEY,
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
  // التذكيرات (rappels): admin only — hidden from accountant and personnel.
  if (page === 'payroll-rappels') {
    return roles.includes('admin');
  }
  if (
    page === 'payroll' ||
    page === 'payroll-slip' ||
    page === 'payroll-rendement' ||
    page === 'payroll-decomptes' ||
    page === 'payroll-tresor'
  ) {
    return roles.some((r) => r === 'admin' || r === 'accountant');
  }
  if (page === 'references') {
    return roles.some((r) => r === 'admin' || r === 'accountant');
  }
  if (page === 'reports') {
    return roles.some((r) => r === 'admin' || r === 'accountant' || r === 'personnel');
  }
  // Any role: local auto-backup settings + payroll guide. Restore is admin-gated except standalone.
  if (page === 'admin-backup' || page === 'payroll-guide') {
    return roles.some((r) => r === 'admin' || r === 'accountant' || r === 'personnel');
  }
  if (
    page === 'admin' ||
    page === 'admin-users' ||
    page === 'admin-settings' ||
    page === 'admin-org' ||
    page === 'admin-payroll-params'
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

function sendToDetailWindows(payload: SessionEventPayload): void {
  for (const label of Object.values(DETAIL_WINDOW_LABEL)) {
    void emitToWindow(label, EV_SESSION, payload);
  }
}

const ACTIVITY_FORWARD_MS = 30_000;

/**
 * `mode="detail"`: worker / payslip window. Session comes from the main window
 * (one-shot handoff), no sync worker, no own idle timer — activity is forwarded
 * to main, and lock / logout follow main.
 */
export function AuthProvider({
  children,
  mode = 'main',
}: {
  children: ReactNode;
  mode?: 'main' | 'detail';
}) {
  const isDetail = mode === 'detail';
  const detailKind = isDetail ? currentDetailKind() : null;
  const [user, setUser] = useState<AuthUser | null>(null);
  const [locked, setLocked] = useState(false);
  const [remembered, setRemembered] = useState(false);
  const [nav, setNav] = useState<NavState>(() => {
    if (isDetail) {
      const fromHash = navFromDetailHash();
      if (fromHash) return fromHash;
    }
    return typeof sessionStorage !== 'undefined' ? readStoredNav() : { page: 'home' };
  });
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
      if (isDetail) {
        const handed = consumeSessionHandoff();
        if (handed) {
          try {
            sessionStorage.setItem(SESSION_KEY, handed);
          } catch {
            /* ignore */
          }
        }
      }
      setDbReady(true);
      try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as AuthUser;
          if (parsed?.id && parsed.username) {
            setUser(parsed);
            if (!isDetail) {
              try {
                if (localStorage.getItem(REMEMBER_KEY)) setRemembered(true);
              } catch {
                /* ignore */
              }
              void import('../sync').then((m) => m.startSyncWorker()).catch(() => {});
            }
            return;
          }
        }
        // Restore remembered session across restarts (main window only), verifying user is still active.
        if (!isDetail) {
          const remRaw = localStorage.getItem(REMEMBER_KEY);
          if (!remRaw) return;
          const rem = JSON.parse(remRaw) as { id?: string };
          if (!rem?.id) return;
          const rows = await queryAll<{
            id: string;
            username: string;
            display_name: string;
            is_active: number;
          }>(
            `SELECT id, username, display_name, is_active
             FROM users WHERE id = ? AND is_deleted = 0 LIMIT 1`,
            [rem.id],
          );
          const row = rows[0];
          if (!row || !row.is_active) {
            localStorage.removeItem(REMEMBER_KEY);
            return;
          }
          const roleRows = await queryAll<{ code: string }>(
            `SELECT r.code FROM user_roles ur
             JOIN roles r ON r.id = ur.role_id
             WHERE ur.user_id = ? AND ur.is_deleted = 0 AND r.is_deleted = 0`,
            [row.id],
          );
          const roles = roleRows
            .map((r) => r.code as RoleCode)
            .filter((c) => c === 'admin' || c === 'accountant' || c === 'personnel');
          if (roles.length === 0) {
            localStorage.removeItem(REMEMBER_KEY);
            return;
          }
          const restored: AuthUser = {
            id: row.id,
            username: row.username,
            displayName: row.display_name || row.username,
            roles,
          };
          setUser(restored);
          setRemembered(true);
          sessionStorage.setItem(SESSION_KEY, JSON.stringify(restored));
          void import('../sync').then((m) => m.startSyncWorker()).catch(() => {});
        }
      } catch {
        /* ignore */
      }
    })();
  }, [isDetail]);

  const persist = useCallback((u: AuthUser | null, rememberMe?: boolean) => {
    if (!u) {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(NAV_KEY);
      try {
        localStorage.removeItem(REMEMBER_KEY);
      } catch {
        /* ignore */
      }
    } else {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(u));
      try {
        if (rememberMe) {
          localStorage.setItem(REMEMBER_KEY, JSON.stringify({ id: u.id }));
        } else if (rememberMe === false) {
          localStorage.removeItem(REMEMBER_KEY);
        }
      } catch {
        /* ignore */
      }
    }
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
    if (!isDetail || !user || locked) return;
    let lastSent = 0;
    const onActivity = () => {
      const now = Date.now();
      if (now - lastSent < ACTIVITY_FORWARD_MS) return;
      lastSent = now;
      void emitToWindow(MAIN_WINDOW_LABEL, EV_ACTIVITY, {});
    };
    window.addEventListener('pointerdown', onActivity);
    window.addEventListener('keydown', onActivity);
    return () => {
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
    };
  }, [isDetail, user, locked]);

  // Main: tell detail windows when the session locks / unlocks.
  const prevLocked = useRef(false);
  useEffect(() => {
    if (isDetail) return;
    if (locked !== prevLocked.current) {
      sendToDetailWindows({ kind: locked ? 'lock' : 'unlock' });
      prevLocked.current = locked;
    }
  }, [isDetail, locked]);

  useEffect(() => {
    // When "Remember me" is active, only lock when the user explicitly clicks Lock.
    if (isDetail || !user || locked || remembered) return;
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
  }, [isDetail, user, locked, remembered]);

  const login = useCallback(
    async (username: string, password: string, rememberMe = false): Promise<string | null> => {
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
      setRemembered(rememberMe);
      persist(u, rememberMe);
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
    if (isDetail) {
      void emitToWindow(MAIN_WINDOW_LABEL, EV_SESSION, { kind: 'logout' });
      void closeCurrentDetailWindow();
      return;
    }
    sendToDetailWindows({ kind: 'logout' });
    void (async () => {
      try {
        const { runAutoBackupOnClose } = await import('../admin/dbBackup');
        await runAutoBackupOnClose();
      } catch {
        /* soft-fail — never block logout */
      }
      void import('../sync').then((m) => m.stopSyncWorker()).catch(() => {});
      setUser(null);
      setRemembered(false);
      persist(null);
      setLocked(false);
      pendingPassword.current = null;
      setNav({ page: 'home' });
      persistNav({ page: 'home' });
    })();
  }, [isDetail, persist, persistNav]);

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
      if (isDetail) void emitToWindow(MAIN_WINDOW_LABEL, EV_SESSION, { kind: 'unlock' });
      return true;
    },
    [isDetail, user, touch],
  );

  const go = useCallback(
    (next: NavState) => {
      if (!user) return;
      if (!pageAllowed(user.roles, next.page)) return;
      // Detail windows are pinned to one page; anything else is shown by main.
      if (detailKind && next.page !== detailPageOf(detailKind)) {
        void emitToWindow(MAIN_WINDOW_LABEL, EV_NAVIGATE_MAIN, next).then(() =>
          closeCurrentDetailWindow(),
        );
        return;
      }
      const applyNav = () => {
        setNav((prev) => {
          const merged = mergeNav(prev, next);
          persistNav(merged);
          return merged;
        });
        touch();
      };
      // Trésor dossier always opens in its own window (menu, home tile, payroll button).
      if (!isDetail && isTauriRuntime() && detailKindOfPage(next.page) === 'tresor') {
        touch();
        void openDetailWindow('tresor', next).then((ok) => {
          if (!ok) applyNav();
        });
        return;
      }
      applyNav();
    },
    [user, touch, persistNav, detailKind, isDetail],
  );

  const goRef = useRef(go);
  goRef.current = go;
  const logoutRef = useRef(logout);
  logoutRef.current = logout;

  useEffect(() => {
    const unlisteners: Promise<() => void>[] = [];
    if (isDetail) {
      unlisteners.push(
        listenHere<SessionEventPayload>(EV_SESSION, (p) => {
          if (p.kind === 'lock') setLocked(true);
          else if (p.kind === 'unlock') setLocked(false);
          else if (p.kind === 'logout') void closeCurrentDetailWindow();
        }),
      );
    } else {
      unlisteners.push(
        listenHere(EV_ACTIVITY, () => {
          lastTouch.current = Date.now();
        }),
        listenHere<SessionEventPayload>(EV_SESSION, (p) => {
          if (p.kind === 'unlock') {
            lastTouch.current = Date.now();
            setLocked(false);
          } else if (p.kind === 'logout') logoutRef.current();
        }),
        listenHere<NavState>(EV_NAVIGATE_MAIN, (next) => {
          goRef.current(next);
          void import('@tauri-apps/api/window')
            .then((m) => m.getCurrentWindow().setFocus())
            .catch(() => {});
        }),
      );
    }
    return () => {
      for (const p of unlisteners) void p.then((off) => off()).catch(() => {});
    };
  }, [isDetail]);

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
