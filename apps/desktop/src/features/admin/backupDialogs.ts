import { useEffect, useState } from 'react';

export type BackupDialogKind = 'backup' | 'restore' | null;

let kind: BackupDialogKind = null;
const listeners = new Set<(next: BackupDialogKind) => void>();

function emit() {
  for (const listener of listeners) listener(kind);
}

export function openBackupDialog() {
  kind = 'backup';
  emit();
}

export function openRestoreDialog() {
  kind = 'restore';
  emit();
}

export function closeBackupDialogs() {
  kind = null;
  emit();
}

export function useBackupDialogKind(): BackupDialogKind {
  const [value, setValue] = useState<BackupDialogKind>(kind);
  useEffect(() => {
    listeners.add(setValue);
    setValue(kind);
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  return value;
}
