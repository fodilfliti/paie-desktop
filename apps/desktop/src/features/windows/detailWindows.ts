/**
 * Open the worker dossier / payslip in their own reusable Tauri windows
 * (one window per kind, owned by `main`). Falls back to in-page navigation
 * outside Tauri.
 */
import { SESSION_KEY, type NavState } from '../auth/types';
import {
  DETAIL_WINDOW_LABEL,
  EV_DETAIL_LOAD,
  MAIN_WINDOW_LABEL,
  detailHash,
  detailPageOf,
  emitToWindow,
  isTauriRuntime,
  type DetailKind,
} from './detailEvents';

export const SESSION_HANDOFF_KEY = 'ojordesk.session.handoff';
const HANDOFF_TTL_MS = 15_000;

interface SessionHandoff {
  session: string;
  exp: number;
}

/** sessionStorage is per window in Tauri — hand the login to the new window once. */
function writeSessionHandoff(): void {
  try {
    const session = sessionStorage.getItem(SESSION_KEY);
    if (!session) return;
    const h: SessionHandoff = { session, exp: Date.now() + HANDOFF_TTL_MS };
    localStorage.setItem(SESSION_HANDOFF_KEY, JSON.stringify(h));
  } catch {
    /* ignore */
  }
}

/** Child side: read + delete the handoff. Returns the raw session JSON or null. */
export function consumeSessionHandoff(): string | null {
  try {
    const raw = localStorage.getItem(SESSION_HANDOFF_KEY);
    localStorage.removeItem(SESSION_HANDOFF_KEY);
    if (!raw) return null;
    const h = JSON.parse(raw) as SessionHandoff;
    if (!h?.session || typeof h.exp !== 'number' || h.exp < Date.now()) return null;
    return h.session;
  } catch {
    return null;
  }
}

const DEFAULT_TITLE: Record<DetailKind, string> = {
  worker: 'ملف العامل',
  'worker-quick': 'تعديل بيانات العامل',
  slip: 'تفاصيل الأجر',
  tresor: 'دوسية الخزينة',
};

const WINDOW_SIZE: Record<DetailKind, { width: number; height: number }> = {
  worker: { width: 1100, height: 850 },
  'worker-quick': { width: 520, height: 820 },
  slip: { width: 1100, height: 850 },
  tresor: { width: 1280, height: 900 },
};

/** Open (or focus) the window for `kind`. Resolves false when windows are unavailable. */
export async function openDetailWindow(kind: DetailKind, nav: NavState): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  const label = DETAIL_WINDOW_LABEL[kind];
  try {
    const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow');
    const existing = await WebviewWindow.getByLabel(label);
    if (existing) {
      await emitToWindow(label, EV_DETAIL_LOAD, nav);
      try {
        if (await existing.isMinimized()) await existing.unminimize();
      } catch {
        /* ignore */
      }
      await existing.setFocus();
      return true;
    }

    writeSessionHandoff();
    const u = new URL(window.location.href);
    u.search = '';
    u.hash = detailHash(kind, nav);
    const w = new WebviewWindow(label, {
      url: u.toString(),
      title: DEFAULT_TITLE[kind],
      parent: MAIN_WINDOW_LABEL,
      ...WINDOW_SIZE[kind],
      minWidth: 760,
      minHeight: 520,
      resizable: true,
      center: true,
      focus: true,
    });
    return await new Promise<boolean>((resolve) => {
      w.once('tauri://created', () => resolve(true));
      w.once('tauri://error', (e) => {
        console.warn('[OjorDesk] detail window failed', label, e);
        resolve(false);
      });
      setTimeout(() => resolve(true), 2000);
    });
  } catch (e) {
    console.warn('[OjorDesk] detail window failed', label, e);
    return false;
  }
}

type Go = (nav: NavState) => void;

/** Worker dossier window; falls back to `go()` when windows are unavailable. */
export async function openWorkerWindow(
  go: Go,
  workerId: string,
  tab?: NavState['workerTab'],
): Promise<void> {
  const nav: NavState = { page: detailPageOf('worker'), workerId };
  if (tab) nav.workerTab = tab;
  if (await openDetailWindow('worker', nav)) return;
  go(nav);
}

/** Sidebar-style worker quick-edit window (opened from payments list). */
export async function openWorkerQuickWindow(
  go: Go,
  params: { workerId: string; runId?: string | null },
): Promise<void> {
  const nav: NavState = {
    page: detailPageOf('worker-quick'),
    workerId: params.workerId,
    runId: params.runId ?? undefined,
  };
  if (await openDetailWindow('worker-quick', nav)) return;
  go({ page: 'personnel', workerId: params.workerId });
}

/** Payslip window (month + worker); falls back to `go()`. */
export async function openSlipWindow(
  go: Go,
  params: { runId?: string | null; payslipId: string | null; workerId: string | null },
): Promise<void> {
  const nav: NavState = {
    page: detailPageOf('slip'),
    runId: params.runId ?? undefined,
    payslipId: params.payslipId,
    workerId: params.workerId ?? undefined,
  };
  if (await openDetailWindow('slip', nav)) return;
  go(nav);
}
