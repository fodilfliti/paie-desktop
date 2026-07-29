/**
 * Local SQLite backup / restore (Tauri only).
 * Uses Rust `VACUUM INTO` / close+copy so the live connection stays consistent.
 */
import { invoke } from '@tauri-apps/api/core';

function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function defaultBackupName(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `ojordesk-backup-${y}${m}${day}.db`;
}

/** @returns path written, or null if cancelled / not Tauri. */
export async function backupDatabaseToFile(): Promise<string | null> {
  if (!isTauri()) return null;
  const { save } = await import('@tauri-apps/plugin-dialog');
  const path = await save({
    defaultPath: defaultBackupName(),
    filters: [{ name: 'SQLite', extensions: ['db'] }],
  });
  if (path == null) return null;
  await invoke('db_backup', { destPath: path });
  return path;
}

/** @returns true if restored; false if cancelled / not Tauri. */
export async function restoreDatabaseFromFile(): Promise<boolean> {
  if (!isTauri()) return false;
  const { open } = await import('@tauri-apps/plugin-dialog');
  const path = await open({
    multiple: false,
    filters: [{ name: 'SQLite', extensions: ['db'] }],
  });
  if (path == null || Array.isArray(path)) return false;
  await invoke('db_restore', { sourcePath: path });
  return true;
}

export function backupAvailable(): boolean {
  return isTauri();
}
