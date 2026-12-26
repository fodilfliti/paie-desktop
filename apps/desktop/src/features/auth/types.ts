import { createContext, useContext } from 'react';

export type RoleCode = 'admin' | 'accountant' | 'personnel';

export type AppPage =
  | 'home'
  | 'personnel'
  | 'personnel-detail'
  | 'payroll'
  | 'payroll-slip'
  | 'payroll-rendement'
  | 'payroll-decomptes'
  | 'payroll-tresor'
  | 'payroll-declarations'
  | 'payroll-matrices'
  | 'payroll-rappels'
  | 'payroll-pending'
  | 'payroll-guide'
  | 'references'
  | 'reports'
  | 'admin'
  | 'admin-users'
  | 'admin-settings'
  | 'admin-backup'
  | 'admin-restore'
  | 'admin-org'
  | 'admin-payroll-params';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  roles: RoleCode[];
}

export type RefTab = 'categories' | 'grades' | 'banks' | 'services' | 'ps' | 'posts' | 'point';

export interface NavState {
  page: AppPage;
  /** Focused worker (personnel / payroll). `null` clears sticky focus. */
  workerId?: string | null;
  runId?: string | null;
  /** Payslip under view. `null` clears (month opened with no slip yet). */
  payslipId?: string | null;
  /** Target tab when opening a worker's detail page from the sidebar. */
  workerTab?: 'identity' | 'career' | 'dependents' | 'absences' | 'leaves' | 'sick';
  /** Target tab when opening References page from menu shortcuts. */
  refTab?: RefTab;
  /** Optional immediate action on References page (e.g. open "new" dialog). */
  refAction?: 'new';
  /** Monotonic token so repeated menu clicks re-trigger `refAction`. */
  refNonce?: number;
}

export interface AuthContextValue {
  user: AuthUser | null;
  locked: boolean;
  nav: NavState;
  dbReady: boolean;
  /** True when logged-in username is the hidden super (`ojor_super`). */
  isHiddenSuper: boolean;
  login: (username: string, password: string, rememberMe?: boolean) => Promise<string | null>;
  logout: () => void;
  unlock: (password: string) => Promise<boolean>;
  lock: () => void;
  go: (nav: NavState) => void;
  hasRole: (...roles: RoleCode[]) => boolean;
  canAccess: (page: AppPage) => boolean;
  touch: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside provider');
  return ctx;
}

export const SESSION_KEY = 'ojordesk.session.v1';
export const REMEMBER_KEY = 'ojordesk.remember.v1';
export const NAV_KEY = 'ojordesk.nav.v1';
export const IDLE_MS = 15 * 60 * 1000;
