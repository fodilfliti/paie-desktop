/**
 * Session-edge auto backup only (open once/day + close hook). Never mid-work.
 */
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useFlash } from '../../components/ui';
import { useAuth } from '../auth/types';

export function AutoBackupHost() {
  const { user, dbReady } = useAuth();
  const { flash } = useFlash();
  const { t } = useTranslation();
  const openAttempted = useRef(false);

  useEffect(() => {
    void import('./dbBackup').then((m) =>
      m.installAutoBackupCloseHook((result) => {
        if (result.status === 'error') {
          flash(t('admin.autoBackupFail', { detail: result.error }), 'error');
        }
      }),
    );
  }, [flash, t]);

  useEffect(() => {
    if (!user || !dbReady) {
      openAttempted.current = false;
      return;
    }
    if (openAttempted.current) return;
    openAttempted.current = true;
    void import('./dbBackup').then(async (m) => {
      const result = await m.runAutoBackupOnOpen();
      if (result.status === 'ok') {
        flash(t('admin.autoBackupOk', { path: result.path }), 'ok');
      } else if (result.status === 'error') {
        flash(t('admin.autoBackupFail', { detail: result.error }), 'error');
      }
    });
  }, [user, dbReady, flash, t]);

  return null;
}
