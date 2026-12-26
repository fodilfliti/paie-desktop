import { AdminBackupDialog } from './AdminBackupPage';
import { AdminRestoreDialog } from './AdminRestorePage';
import { useBackupDialogKind } from './backupDialogs';

/** Menu / home / admin shortcuts open backup and restore as dialogs. */
export function BackupRestoreDialogs() {
  const kind = useBackupDialogKind();
  return (
    <>
      <AdminBackupDialog open={kind === 'backup'} />
      <AdminRestoreDialog open={kind === 'restore'} />
    </>
  );
}
