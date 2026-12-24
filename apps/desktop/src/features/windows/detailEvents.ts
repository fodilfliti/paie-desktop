/**
 * Cross-window events between the main shell and the detail windows
 * (worker dossier / payslip / Trésor dossier). Tauri only — every helper is a
 * no-op in the browser.
 */
import type { NavState } from '../auth/types';

export type DetailKind = 'worker' | 'worker-quick' | 'slip' | 'tresor';

export const DETAIL_WINDOW_LABEL: Record<DetailKind, string> = {
  worker: 'worker-detail',
  'worker-quick': 'worker-quick',
  slip: 'payroll-slip',
  tresor: 'tresor-dossier',
};

const DETAIL_PAGE: Record<DetailKind, NavState['page']> = {
  worker: 'personnel-detail',
  'worker-quick': 'personnel-detail',
  slip: 'payroll-slip',
  tresor: 'payroll-tresor',
};

export const MAIN_WINDOW_LABEL = 'main';

export const EV_DETAIL_LOAD = 'ojor:detail-load';
export const EV_DATA_CHANGED = 'ojor:data-changed';
export const EV_DETAIL_CLOSED = 'ojor:detail-closed';
export const EV_SESSION = 'ojor:session';
export const EV_ACTIVITY = 'ojor:activity';
export const EV_NAVIGATE_MAIN = 'ojor:navigate-main';

export type DataChangedScope = 'personnel' | 'payroll';

export interface DataChangedPayload {
  scope: DataChangedScope;
  table: string;
  entityId: string;
}

export interface DetailClosedPayload {
  kind: DetailKind;
}

export type SessionEventPayload =
  | { kind: 'lock' }
  | { kind: 'unlock' }
  | { kind: 'logout' };

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** Detail kind from the window hash (`#worker?...` / `#slip?...` / `#tresor`), else null. */
export function currentDetailKind(): DetailKind | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash;
  for (const kind of Object.keys(DETAIL_PAGE) as DetailKind[]) {
    if (hash === `#${kind}` || hash.startsWith(`#${kind}?`)) return kind;
  }
  return null;
}

/** Detail kind that owns `page`, if that page lives in its own window. */
export function detailKindOfPage(page: NavState['page']): DetailKind | null {
  const hit = (Object.keys(DETAIL_PAGE) as DetailKind[]).find((k) => DETAIL_PAGE[k] === page);
  return hit ?? null;
}

export function isDetailWindow(): boolean {
  return currentDetailKind() !== null;
}

/** Page each detail window is pinned to. */
export function detailPageOf(kind: DetailKind): NavState['page'] {
  return DETAIL_PAGE[kind];
}

/** Nav params encoded in the detail window hash. */
export function navFromDetailHash(): NavState | null {
  const kind = currentDetailKind();
  if (!kind) return null;
  const hash = window.location.hash;
  const q = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '';
  const p = new URLSearchParams(q);
  const nav: NavState = { page: detailPageOf(kind) };
  const workerId = p.get('workerId');
  if (workerId) nav.workerId = workerId;
  if (kind === 'worker') {
    const tab = p.get('tab');
    if (tab) nav.workerTab = tab as NavState['workerTab'];
  } else if (kind === 'worker-quick') {
    const runId = p.get('runId');
    if (runId) nav.runId = runId;
  } else if (kind === 'slip') {
    const runId = p.get('runId');
    const payslipId = p.get('payslipId');
    if (runId) nav.runId = runId;
    nav.payslipId = payslipId || null;
  }
  return nav;
}

export function detailHash(kind: DetailKind, nav: NavState): string {
  const p = new URLSearchParams();
  if (nav.workerId) p.set('workerId', nav.workerId);
  if (kind === 'worker') {
    if (nav.workerTab) p.set('tab', nav.workerTab);
  } else if (kind === 'worker-quick') {
    if (nav.runId) p.set('runId', nav.runId);
  } else if (kind === 'slip') {
    if (nav.runId) p.set('runId', nav.runId);
    if (nav.payslipId) p.set('payslipId', nav.payslipId);
  }
  const q = p.toString();
  return q ? `#${kind}?${q}` : `#${kind}`;
}

export async function emitToWindow<T>(label: string, event: string, payload: T): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    const { emitTo } = await import('@tauri-apps/api/event');
    await emitTo(label, event, payload);
  } catch (e) {
    console.warn('[OjorDesk] emitTo failed', label, event, e);
  }
}

export async function broadcast<T>(event: string, payload: T): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    const { emit } = await import('@tauri-apps/api/event');
    await emit(event, payload);
  } catch (e) {
    console.warn('[OjorDesk] emit failed', event, e);
  }
}

/** Listen for events addressed to this window (or broadcast). Returns unlisten. */
export async function listenHere<T>(
  event: string,
  handler: (payload: T) => void,
): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  try {
    const { getCurrentWebviewWindow } = await import('@tauri-apps/api/webviewWindow');
    return await getCurrentWebviewWindow().listen<T>(event, (e) => handler(e.payload));
  } catch (e) {
    console.warn('[OjorDesk] listen failed', event, e);
    return () => {};
  }
}

function scopeOfTable(table: string): DataChangedScope {
  if (table === 'payslips' || table === 'payslip_lines' || table.startsWith('payroll_')) {
    return 'payroll';
  }
  return 'personnel';
}

let pendingChange: DataChangedPayload | null = null;
let changeTimer: ReturnType<typeof setTimeout> | null = null;

/** Called after every local mutation; tells the main window to reload (debounced). */
export function notifyDataChanged(table: string, entityId: string): void {
  if (!isTauriRuntime() || !isDetailWindow()) return;
  pendingChange = { scope: scopeOfTable(table), table, entityId };
  if (changeTimer) clearTimeout(changeTimer);
  changeTimer = setTimeout(() => {
    const payload = pendingChange;
    pendingChange = null;
    changeTimer = null;
    if (payload) void emitToWindow(MAIN_WINDOW_LABEL, EV_DATA_CHANGED, payload);
  }, 300);
}

let dirtyChecker: (() => boolean) | null = null;
let dirtyMessageKey: string | null = null;
let beforeCloseHook: (() => Promise<void>) | null = null;

export function registerDetailBeforeClose(fn: (() => Promise<void>) | null): void {
  beforeCloseHook = fn;
}

export async function runDetailBeforeClose(): Promise<void> {
  if (!beforeCloseHook) return;
  try {
    await beforeCloseHook();
  } catch (e) {
    console.warn('[OjorDesk] beforeCloseHook failed', e);
  }
}

/**
 * Detail pages register a check for unsaved edits / running work (close / switch
 * guard). `messageKey` overrides the default "unsaved edits" prompt.
 */
export function registerDetailDirtyCheck(
  check: (() => boolean) | null,
  messageKey?: string,
): void {
  dirtyChecker = check;
  dirtyMessageKey = check ? (messageKey ?? null) : null;
}

/** i18n key for the close / switch prompt of the current detail page. */
export function detailDirtyMessageKey(): string {
  return dirtyMessageKey ?? 'common.unsavedConfirm';
}

export function isDetailDirty(): boolean {
  try {
    return dirtyChecker ? dirtyChecker() : false;
  } catch {
    return false;
  }
}

/** Ask before discarding unsaved edits. Resolves true when it is OK to continue. */
export async function confirmDiscardIfDirty(message: string): Promise<boolean> {
  if (!isDetailDirty()) return true;
  if (isTauriRuntime()) {
    try {
      const { ask } = await import('@tauri-apps/plugin-dialog');
      return await ask(message, { kind: 'warning' });
    } catch {
      /* fall through */
    }
  }
  return window.confirm(message);
}

export async function closeCurrentDetailWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().close();
}

export async function setDetailWindowTitle(title: string): Promise<void> {
  if (!isTauriRuntime() || !isDetailWindow()) return;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().setTitle(title);
  } catch {
    /* ignore */
  }
}
