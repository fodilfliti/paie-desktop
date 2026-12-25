/**
 * Local SQLite backup / restore (Tauri only).
 * Uses Rust `VACUUM INTO` / close+copy so the live connection stays consistent.
 *
 * Auto backup (epic B): only on open (≤1×/day) and/or close — never mid-work.
 * Destination preference is localStorage (per PC; not synced).
 */
import { invoke } from '@tauri-apps/api/core';

const BACKUP_FOLDER = 'OjorDesk-Backup';
const CLOSED_MONTHS_SUBFOLDER = 'mois-clotures';
const RETAIN_DATED = 14;
const CLOSE_TIMEOUT_MS = 8_000;

const LS_ROOT = 'ojordesk.backup.rootPath';
const LS_AUTO_OPEN = 'ojordesk.backup.autoOnOpen';
const LS_AUTO_CLOSE = 'ojordesk.backup.autoOnClose';
const LS_LAST_OPEN_DAY = 'ojordesk.backup.lastOpenDay';

function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function todayStamp(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Dated name used for folder + auto backups. */
export function datedBackupName(day = todayStamp()): string {
  return `ojordesk-${day}.db`;
}

function joinPath(root: string, ...parts: string[]): string {
  const base = root.replace(/[/\\]+$/, '');
  const sep = root.includes('/') && !root.includes('\\') ? '/' : '\\';
  return [base, ...parts].join(sep);
}

function folderName(path: string): string {
  const norm = path.replace(/[/\\]+$/, '');
  const parts = norm.split(/[/\\]/);
  return parts[parts.length - 1] ?? '';
}

/** Resolve `OjorDesk-Backup` under a chosen root (or use root if already that folder). */
export function resolveBackupDir(rootPath: string): string {
  const trimmed = rootPath.trim();
  if (!trimmed) return '';
  if (folderName(trimmed).toLowerCase() === BACKUP_FOLDER.toLowerCase()) {
    return trimmed.replace(/[/\\]+$/, '');
  }
  return joinPath(trimmed, BACKUP_FOLDER);
}

export type BackupSettings = {
  rootPath: string;
  autoOnOpen: boolean;
  autoOnClose: boolean;
  lastOpenDay: string;
};

export function loadBackupSettings(): BackupSettings {
  if (typeof localStorage === 'undefined') {
    return { rootPath: '', autoOnOpen: false, autoOnClose: true, lastOpenDay: '' };
  }
  const autoOpenRaw = localStorage.getItem(LS_AUTO_OPEN);
  const autoCloseRaw = localStorage.getItem(LS_AUTO_CLOSE);
  return {
    rootPath: localStorage.getItem(LS_ROOT) ?? '',
    autoOnOpen: autoOpenRaw == null ? false : autoOpenRaw === '1',
    autoOnClose: autoCloseRaw == null ? true : autoCloseRaw === '1',
    lastOpenDay: localStorage.getItem(LS_LAST_OPEN_DAY) ?? '',
  };
}

export function saveBackupSettings(patch: Partial<BackupSettings>): BackupSettings {
  const cur = loadBackupSettings();
  const next: BackupSettings = { ...cur, ...patch };
  if (typeof localStorage !== 'undefined') {
    if (patch.rootPath !== undefined) localStorage.setItem(LS_ROOT, next.rootPath);
    if (patch.autoOnOpen !== undefined) {
      localStorage.setItem(LS_AUTO_OPEN, next.autoOnOpen ? '1' : '0');
    }
    if (patch.autoOnClose !== undefined) {
      localStorage.setItem(LS_AUTO_CLOSE, next.autoOnClose ? '1' : '0');
    }
    if (patch.lastOpenDay !== undefined) {
      localStorage.setItem(LS_LAST_OPEN_DAY, next.lastOpenDay);
    }
  }
  return next;
}

export type BackupProbe = {
  documents: string | null;
  drives: string[];
};

export async function probeBackupTargets(): Promise<BackupProbe> {
  if (!isTauri()) return { documents: null, drives: [] };
  return invoke<BackupProbe>('backup_probe_targets');
}

async function pruneDated(dir: string): Promise<void> {
  try {
    await invoke('backup_prune_dated', { dir, keep: RETAIN_DATED });
  } catch {
    /* soft */
  }
}

/**
 * Copy live DB into configured `OjorDesk-Backup` as `ojordesk-YYYY-MM-DD.db`.
 * Same-day overwrite. Soft-throws on failure.
 */
export async function backupToConfiguredFolder(): Promise<string> {
  if (!isTauri()) throw new Error('not-tauri');
  const { rootPath } = loadBackupSettings();
  if (!rootPath.trim()) throw new Error('no-root');
  const dir = resolveBackupDir(rootPath);
  const dest = joinPath(dir, datedBackupName());
  await invoke('db_backup', { destPath: dest });
  await pruneDated(dir);
  return dest;
}

/**
 * Archive a permanent DB snapshot when a payroll month is closed (all calculations finished).
 * Saved under `<backupDir>/mois-clotures/ojordesk-mois-cloture-YYYY-MM_le-YYYY-MM-DD.db`.
 * Never pruned by the 14-day daily backup rotation.
 */
export async function backupClosedMonthDb(
  year: number,
  month: number,
): Promise<{ path: string; filename: string } | null> {
  if (!isTauri()) return null;
  let { rootPath } = loadBackupSettings();
  if (!rootPath.trim()) {
    const probe = await probeBackupTargets();
    rootPath = probe.documents ?? '';
  }
  if (!rootPath.trim()) return null;
  const dir = joinPath(resolveBackupDir(rootPath), CLOSED_MONTHS_SUBFOLDER);
  const mm = String(month).padStart(2, '0');
  const filename = `ojordesk-mois-cloture-${year}-${mm}_le-${todayStamp()}.db`;
  const dest = joinPath(dir, filename);
  await invoke('db_backup', { destPath: dest });
  return { path: dest, filename };
}

/** @returns path written, or null if cancelled / not Tauri. */
export async function backupDatabaseToFile(): Promise<string | null> {
  if (!isTauri()) return null;
  const { save } = await import('@tauri-apps/plugin-dialog');
  const settings = loadBackupSettings();
  const suggestedDir = settings.rootPath ? resolveBackupDir(settings.rootPath) : undefined;
  const path = await save({
    defaultPath: suggestedDir
      ? joinPath(suggestedDir, datedBackupName())
      : datedBackupName(),
    filters: [{ name: 'SQLite', extensions: ['db'] }],
  });
  if (path == null) return null;
  await invoke('db_backup', { destPath: path });
  return path;
}

/** Folder picker; returns absolute path or null. */
export async function pickBackupRootFolder(): Promise<string | null> {
  if (!isTauri()) return null;
  const { open } = await import('@tauri-apps/plugin-dialog');
  const path = await open({ directory: true, multiple: false });
  if (path == null || Array.isArray(path)) return null;
  return path;
}

export type AutoBackupResult =
  | { status: 'ok'; path: string }
  | { status: 'skipped'; reason: 'disabled' | 'no-root' | 'already-today' | 'not-tauri' }
  | { status: 'error'; error: string };

export type AutoBackupPhase = 'open' | 'close' | null;

const busyListeners = new Set<(phase: AutoBackupPhase) => void>();
let currentBusyPhase: AutoBackupPhase = null;

function setBusyPhase(phase: AutoBackupPhase): void {
  currentBusyPhase = phase;
  for (const fn of busyListeners) fn(phase);
}

/** Subscribe to active open/close auto-backup progress (null when idle). */
export function subscribeAutoBackupBusy(
  cb: (phase: AutoBackupPhase) => void,
): () => void {
  busyListeners.add(cb);
  cb(currentBusyPhase);
  return () => {
    busyListeners.delete(cb);
  };
}

export async function runAutoBackupOnOpen(): Promise<AutoBackupResult> {
  if (!isTauri()) return { status: 'skipped', reason: 'not-tauri' };
  const s = loadBackupSettings();
  if (!s.autoOnOpen) return { status: 'skipped', reason: 'disabled' };
  if (!s.rootPath.trim()) return { status: 'skipped', reason: 'no-root' };
  const day = todayStamp();
  if (s.lastOpenDay === day) return { status: 'skipped', reason: 'already-today' };
  setBusyPhase('open');
  try {
    const path = await backupToConfiguredFolder();
    saveBackupSettings({ lastOpenDay: day });
    return { status: 'ok', path };
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : String(e) };
  } finally {
    setBusyPhase(null);
  }
}

export async function runAutoBackupOnClose(): Promise<AutoBackupResult> {
  if (!isTauri()) return { status: 'skipped', reason: 'not-tauri' };
  const s = loadBackupSettings();
  if (!s.autoOnClose) return { status: 'skipped', reason: 'disabled' };
  if (!s.rootPath.trim()) return { status: 'skipped', reason: 'no-root' };
  setBusyPhase('close');
  try {
    const path = await Promise.race([
      backupToConfiguredFolder(),
      new Promise<string>((_, rej) =>
        window.setTimeout(() => rej(new Error('timeout')), CLOSE_TIMEOUT_MS),
      ),
    ]);
    return { status: 'ok', path };
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : String(e) };
  } finally {
    setBusyPhase(null);
  }
}

let closeHookInstalled = false;

/** Register once: on window close, optional auto backup then destroy. */
export async function installAutoBackupCloseHook(
  onResult?: (result: AutoBackupResult) => void,
): Promise<void> {
  if (!isTauri() || closeHookInstalled) return;
  closeHookInstalled = true;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  const win = getCurrentWindow();
  await win.onCloseRequested(async (event) => {
    const s = loadBackupSettings();
    if (!s.autoOnClose || !s.rootPath.trim()) return;
    event.preventDefault();
    const result = await runAutoBackupOnClose();
    onResult?.(result);
    try {
      await win.destroy();
    } catch {
      /* already closing */
    }
  });
}

export type AccountMergeReport = { keptOwn: number; addedOwn: number; skippedDeleted: number };

/**
 * Restore a DB file. The PC's own accounts are kept: same username → this PC's password/roles;
 * accounts only on this PC are added. A safety copy of the previous DB is written first.
 * @returns merge report; null if cancelled / not Tauri.
 */
export async function restoreDatabaseFromFile(): Promise<AccountMergeReport | null> {
  if (!isTauri()) return null;
  const { open } = await import('@tauri-apps/plugin-dialog');
  const path = await open({
    multiple: false,
    filters: [{ name: 'SQLite', extensions: ['db'] }],
  });
  if (path == null || Array.isArray(path)) return null;
  const report = await invoke<AccountMergeReport>('db_restore', { sourcePath: path });
  try {
    const { resetLocalFieldCryptoCache } = await import('../../crypto/localFieldCryptoMode');
    resetLocalFieldCryptoCache();
    const { healLocalFieldCryptoAfterRestore } = await import('../../crypto/migrateFieldCrypto');
    await healLocalFieldCryptoAfterRestore();
  } catch (e) {
    console.warn('[OjorDesk] post-restore field-crypto heal failed', e);
  }
  return report;
}

/**
 * Delete live DB (safety copy kept). Reloads so migrations recreate a fresh schema.
 * @returns true if reset invoked; false if not Tauri.
 */
export async function factoryResetDatabase(): Promise<boolean> {
  if (!isTauri()) return false;
  await invoke('db_factory_reset');
  window.location.reload();
  return true;
}

export function backupAvailable(): boolean {
  return isTauri();
}
