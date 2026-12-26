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

function todayStamp(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Clock part of a file name, e.g. 17H25min. */
function clockStamp(d = new Date(), withSeconds = false): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (!withSeconds) return `${hh}H${mm}min`;
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}H${mm}min${ss}s`;
}

/** Date + readable hour and minute, e.g. 2026-12-26-17H25min. */
function dateTimeStamp(d = new Date()): string {
  return `${todayStamp(d)}-${clockStamp(d)}`;
}

/** Auto backup name: one file per day, e.g. ojordesk-2026-12-26.db */
export function dailyBackupName(day = todayStamp()): string {
  return `ojordesk-${day}.db`;
}

/** Manual button backup name, e.g. ojordesk-2026-12-26-17H25min.db */
export function datedBackupName(stamp = dateTimeStamp()): string {
  return `ojordesk-${stamp}.db`;
}

/** Local PC clock, so the hour in the file name matches the Windows clock. */
async function localDateTimeStamp(withSeconds = false): Promise<string> {
  if (!isTauri()) {
    return withSeconds ? `${todayStamp()}-${clockStamp(new Date(), true)}` : dateTimeStamp();
  }
  try {
    return await invoke<string>('local_backup_stamp', { withSeconds });
  } catch {
    return withSeconds ? `${todayStamp()}-${clockStamp(new Date(), true)}` : dateTimeStamp();
  }
}

async function localDatedBackupName(): Promise<string> {
  return datedBackupName(await localDateTimeStamp());
}

async function localDailyBackupName(): Promise<string> {
  const stamp = await localDateTimeStamp();
  return dailyBackupName(stamp.slice(0, 10));
}

/** Calendar year folder for backups taken in that year, e.g. 2027. */
export function backupYearStamp(day = todayStamp()): string {
  return day.slice(0, 4);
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

function parentPath(path: string): string {
  const norm = path.replace(/[/\\]+$/, '');
  const cut = Math.max(norm.lastIndexOf('\\'), norm.lastIndexOf('/'));
  return cut > 0 ? norm.slice(0, cut) : '';
}

function isYearFolderName(name: string): boolean {
  return /^\d{4}$/.test(name);
}

/**
 * Main backup folder the clerk chooses, e.g. `C:\Users\...\Documents\OjorDesk-Backup`.
 * If they pick Documents, `OjorDesk-Backup` is added. If they pick a year folder
 * or `mois-clotures`, the path walks back up to `OjorDesk-Backup`.
 */
export function resolveBackupDir(rootPath: string): string {
  let current = rootPath.trim().replace(/[/\\]+$/, '');
  if (!current) return '';
  for (;;) {
    const name = folderName(current);
    const parent = parentPath(current);
    if (!parent) break;
    if (name.toLowerCase() === CLOSED_MONTHS_SUBFOLDER) {
      current = parent;
      continue;
    }
    if (
      isYearFolderName(name) &&
      folderName(parent).toLowerCase() === BACKUP_FOLDER.toLowerCase()
    ) {
      current = parent;
      continue;
    }
    break;
  }
  if (folderName(current).toLowerCase() === BACKUP_FOLDER.toLowerCase()) {
    return current;
  }
  return joinPath(current, BACKUP_FOLDER);
}

/** `OjorDesk-Backup\2027` — copies taken in 2027 stay in that year folder. */
export function resolveYearBackupDir(rootPath: string, year = backupYearStamp()): string {
  const base = resolveBackupDir(rootPath);
  if (!base) return '';
  return joinPath(base, year);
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
 * Auto copy: `OjorDesk-Backup\{year}\ojordesk-YYYY-MM-DD.db`.
 * Same day overwrite — only the latest automatic copy of that day is kept.
 */
export async function backupAutoToConfiguredFolder(): Promise<string> {
  if (!isTauri()) throw new Error('not-tauri');
  const { rootPath } = loadBackupSettings();
  if (!rootPath.trim()) throw new Error('no-root');
  const dir = resolveYearBackupDir(rootPath);
  const dest = joinPath(dir, await localDailyBackupName());
  await invoke('db_backup', { destPath: dest });
  await pruneDated(resolveBackupDir(rootPath));
  return dest;
}

/**
 * Manual copy from the backup buttons: `ojordesk-YYYY-MM-DD-17H25min.db`.
 * Hour and minute stay in the name so two saves on the same day are easy to tell apart.
 */
export async function backupToConfiguredFolder(): Promise<string> {
  if (!isTauri()) throw new Error('not-tauri');
  const { rootPath } = loadBackupSettings();
  if (!rootPath.trim()) throw new Error('no-root');
  const dir = resolveYearBackupDir(rootPath);
  const dest = joinPath(dir, await localDatedBackupName());
  await invoke('db_backup', { destPath: dest });
  return dest;
}

/**
 * Archive a permanent DB snapshot when a payroll month is closed (all calculations finished).
 * Folder year is the payroll year (`payroll_runs.year`), not the Windows calendar day.
 * Example: close January 2027 while the PC date is still December 2026 → `...\OjorDesk-Backup\2027\mois-clotures\`.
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
  const dir = joinPath(resolveYearBackupDir(rootPath, String(year)), CLOSED_MONTHS_SUBFOLDER);
  const mm = String(month).padStart(2, '0');
  const filename = `ojordesk-mois-cloture-${year}-${mm}_le-${await localDateTimeStamp()}.db`;
  const dest = joinPath(dir, filename);
  await invoke('db_backup', { destPath: dest });
  return { path: dest, filename };
}

/** @returns path written, or null if cancelled / not Tauri. */
export async function backupDatabaseToFile(): Promise<string | null> {
  if (!isTauri()) return null;
  const { save } = await import('@tauri-apps/plugin-dialog');
  const settings = loadBackupSettings();
  const suggestedDir = settings.rootPath ? resolveYearBackupDir(settings.rootPath) : undefined;
  const suggestedName = await localDatedBackupName();
  const path = await save({
    defaultPath: suggestedDir
      ? joinPath(suggestedDir, suggestedName)
      : suggestedName,
    filters: [{ name: 'SQLite', extensions: ['db'] }],
  });
  if (path == null) return null;
  const dest = path.toLowerCase().endsWith('.db') ? path : `${path}.db`;
  await invoke('db_backup', { destPath: dest });
  return dest;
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
    const path = await backupAutoToConfiguredFolder();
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
      backupAutoToConfiguredFolder(),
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

export type AccountMergeReport = {
  keptOwn: number;
  addedOwn: number;
  skippedDeleted: number;
  safetyCopyPath: string;
};

function restoreCopyStamp(d = new Date()): string {
  return `${todayStamp(d)}-${clockStamp(d, true)}`;
}

/** File written by the program before restore, e.g. ojordesk-before-restore-2026-12-26-17H25min43s.db */
export function restoreCopyFileName(stamp = restoreCopyStamp()): string {
  return `ojordesk-before-restore-${stamp}.db`;
}

async function localRestoreCopyFileName(): Promise<string> {
  return restoreCopyFileName(await localDateTimeStamp(true));
}

/**
 * Where restore will save this PC's current data.
 * Uses the backup year folder (Documents if no folder was chosen), else the app data folder.
 */
export async function resolveRestoreCopyPath(fileName?: string): Promise<string | null> {
  if (!isTauri()) return null;
  const name = fileName ?? (await localRestoreCopyFileName());
  let rootPath = loadBackupSettings().rootPath;
  if (!rootPath.trim()) {
    const probe = await probeBackupTargets();
    rootPath = probe.documents ?? '';
  }
  if (rootPath.trim()) {
    return joinPath(resolveYearBackupDir(rootPath), name);
  }
  const dir = await invoke<string>('db_app_data_dir');
  return joinPath(dir, name);
}

/**
 * Restore a DB file. The PC's own accounts are kept: same username → this PC's password/roles;
 * accounts only on this PC are added. The program writes a copy of this PC's current DB first.
 * @returns merge report; null if cancelled / not Tauri.
 */
export async function restoreDatabaseFromFile(
  safetyPath?: string | null,
): Promise<AccountMergeReport | null> {
  if (!isTauri()) return null;
  const { open } = await import('@tauri-apps/plugin-dialog');
  const path = await open({
    multiple: false,
    filters: [{ name: 'SQLite', extensions: ['db'] }],
  });
  if (path == null || Array.isArray(path)) return null;
  const dest = (safetyPath ?? (await resolveRestoreCopyPath()))?.trim() || undefined;
  const report = await invoke<AccountMergeReport>('db_restore', {
    sourcePath: path,
    safetyPath: dest,
  });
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
