/**
 * Session-edge auto backup only (open once/day + close hook). Never mid-work.
 * Shows a small wait modal while a backup copy is actively running so the user
 * knows why the app is pausing on open/close/logout.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icons, useFlash } from '../../components/ui';
import { useAuth } from '../auth/types';
import type { AutoBackupPhase } from './dbBackup';

export function AutoBackupHost() {
  const { user, dbReady } = useAuth();
  const { flash } = useFlash();
  const { t } = useTranslation();
  const openAttempted = useRef(false);
  const [busyPhase, setBusyPhase] = useState<AutoBackupPhase>(null);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    let alive = true;
    void import('./dbBackup').then((m) => {
      if (!alive) return;
      unsub = m.subscribeAutoBackupBusy(setBusyPhase);
      void m.installAutoBackupCloseHook((result) => {
        if (result.status === 'error') {
          flash(t('admin.autoBackupFail', { detail: result.error }), 'error');
        }
      });
    });
    return () => {
      alive = false;
      unsub?.();
    };
  }, [flash, t]);

  useEffect(() => {
    if (!user || !dbReady) {
      openAttempted.current = false;
      return;
    }
    if (openAttempted.current) return;
    openAttempted.current = true;
    // Defer so Home stats & UI finish rendering before any background copy runs.
    const timer = window.setTimeout(() => {
      void import('./dbBackup').then(async (m) => {
        const result = await m.runAutoBackupOnOpen();
        if (result.status === 'ok') {
          flash(t('admin.autoBackupOk', { path: result.path }), 'ok');
        } else if (result.status === 'error') {
          flash(t('admin.autoBackupFail', { detail: result.error }), 'error');
        }
      });
    }, 6_000);
    return () => window.clearTimeout(timer);
  }, [user, dbReady, flash, t]);

  if (!busyPhase) return null;

  const BackupIcon = Icons.backup;
  return (
    <div
      role="dialog"
      aria-modal
      aria-live="polite"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4"
    >
      <div className="w-full max-w-sm rounded-sm border border-strong bg-desk-raised p-4 shadow-dialog">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-navy-softBg text-navy">
            <BackupIcon size={18} className="animate-pulse" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-navy">
              {busyPhase === 'close'
                ? t('admin.autoBackupBusyCloseTitle')
                : t('admin.autoBackupBusyOpenTitle')}
            </p>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {t('admin.autoBackupBusyHint')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
