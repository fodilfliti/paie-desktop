import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthProvider } from '../auth/AuthProvider';
import { LockOverlay } from '../auth/LoginPage';
import { useAuth, type NavState } from '../auth/types';
import { Button, FlashProvider, Icons, PageErrorBoundary } from '../../components/ui';
import { PersonnelDetailPage } from '../personnel/PersonnelPages';
import { WorkerQuickEditPage } from '../personnel/WorkerQuickEditPage';
import { PayslipDetailPage } from '../payroll/PayrollPages';
import { PayrollReportProvider } from '../payroll/PayrollReportProvider';
import { TresorDossierPage } from '../payroll/TresorDossierPage';
import {
  EV_DETAIL_CLOSED,
  EV_DETAIL_LOAD,
  MAIN_WINDOW_LABEL,
  closeCurrentDetailWindow,
  confirmDiscardIfDirty,
  currentDetailKind,
  detailDirtyMessageKey,
  emitToWindow,
  isTauriRuntime,
  listenHere,
  runDetailBeforeClose,
  type DetailClosedPayload,
} from './detailEvents';

function DetailRouter() {
  const { t } = useTranslation();
  const { user, locked, nav, go } = useAuth();
  const kind = currentDetailKind() ?? 'worker';

  const goRef = useRef(go);
  goRef.current = go;
  const tRef = useRef(t);
  tRef.current = t;

  // Main reuses this window for another worker / slip.
  useEffect(() => {
    const off = listenHere<NavState>(EV_DETAIL_LOAD, (next) => {
      void (async () => {
        if (!(await confirmDiscardIfDirty(tRef.current(detailDirtyMessageKey())))) return;
        goRef.current(next);
      })();
    });
    return () => {
      void off.then((f) => f());
    };
  }, []);

  // Unsaved-edit guard, then tell main to refresh.
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let off: (() => void) | null = null;
    let cancelled = false;
    void import('@tauri-apps/api/window').then(async ({ getCurrentWindow }) => {
      const unlisten = await getCurrentWindow().onCloseRequested(async (e) => {
        if (!(await confirmDiscardIfDirty(tRef.current(detailDirtyMessageKey())))) {
          e.preventDefault();
          return;
        }
        await runDetailBeforeClose();
        await emitToWindow<DetailClosedPayload>(MAIN_WINDOW_LABEL, EV_DETAIL_CLOSED, { kind });
      });
      if (cancelled) unlisten();
      else off = unlisten;
    });
    return () => {
      cancelled = true;
      off?.();
    };
  }, [kind]);

  if (!user) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-ink-secondary">{t('common.sessionMissing')}</p>
        <Button icon={Icons.cancel} variant="secondary" onClick={() => void closeCurrentDetailWindow()}>
          {t('common.closeWindow')}
        </Button>
      </div>
    );
  }

  // Remount per worker so page state never leaks between workers; slip month
  // switches keep the same worker and stay in-page.
  const page =
    kind === 'worker' ? (
      <PersonnelDetailPage key={nav.workerId ?? ''} />
    ) : kind === 'worker-quick' ? (
      <WorkerQuickEditPage key={nav.workerId ?? ''} />
    ) : kind === 'slip' ? (
      <PayslipDetailPage key={nav.workerId ?? nav.payslipId ?? ''} />
    ) : (
      <TresorDossierPage />
    );

  return (
    <>
      <main className="flex h-full min-h-0 flex-col overflow-hidden bg-desk">
        <PageErrorBoundary
          resetKey={`${nav.workerId ?? ''}|${nav.payslipId ?? ''}`}
          onReset={() => void closeCurrentDetailWindow()}
        >
          {page}
        </PageErrorBoundary>
      </main>
      {locked && <LockOverlay />}
    </>
  );
}

/** Root of the `#worker` / `#slip` / `#tresor` windows (no shell, no sync, no auto-backup). */
export function DetailWindowApp() {
  return (
    <div className="h-full">
      <AuthProvider mode="detail">
        <FlashProvider>
          <PayrollReportProvider>
            <DetailRouter />
          </PayrollReportProvider>
        </FlashProvider>
      </AuthProvider>
    </div>
  );
}
