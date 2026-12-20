/**
 * After login and every Home enter: phone-home access check (live sync only).
 * Hidden super (`ojor_super`) bypasses the full-screen lock so they can unblock
 * from this PC (Admin → deploy / access panel). Normal roles stay locked.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth/types';
import {
  checkAccess,
  subscribeAccessCheck,
  type AccessCheckResult,
} from './accessApi';
import { AccessLockOverlay } from './AccessLockOverlay';

export function AccessGateHost() {
  const { user, nav, dbReady, isHiddenSuper, go } = useAuth();
  const { t } = useTranslation();
  const [result, setResult] = useState<AccessCheckResult | null>(null);

  useEffect(() => subscribeAccessCheck(setResult), []);

  // After login / session restore
  useEffect(() => {
    if (!user || !dbReady) {
      setResult(null);
      return;
    }
    void checkAccess({ force: true });
  }, [user, dbReady]);

  // Every navigation to Home
  useEffect(() => {
    if (!user || !dbReady) return;
    if (nav.page !== 'home') return;
    void checkAccess({ force: true });
  }, [user, dbReady, nav.page]);

  if (!user) return null;

  const blockedHard = Boolean(result?.blocked) && !isHiddenSuper;
  const blockedSoft = Boolean(result?.blocked) && isHiddenSuper;

  return (
    <>
      {blockedHard && result ? <AccessLockOverlay result={result} /> : null}
      {blockedSoft ? (
        <div
          className="fixed bottom-8 left-1/2 z-[90] flex max-w-lg -translate-x-1/2 flex-col gap-1 rounded border border-danger/40 bg-rose-50 px-3 py-2 text-center text-[13px] font-medium text-rose-950 shadow"
          role="status"
        >
          <span>{t('access.superBypassBanner')}</span>
          <button
            type="button"
            className="mx-auto text-[13px] font-bold text-navy underline"
            onClick={() => go({ page: 'admin-settings' })}
          >
            {t('access.superBypassOpen')}
          </button>
        </div>
      ) : null}
      {result && !result.blocked && result.unreachable && !result.skipped ? (
        <div
          className="pointer-events-none fixed bottom-8 left-1/2 z-[90] max-w-lg -translate-x-1/2 rounded border border-amber-600/40 bg-amber-50 px-3 py-1.5 text-center text-[13px] font-medium text-amber-950 shadow"
          role="status"
        >
          {t('access.unreachableBanner')}
        </div>
      ) : null}
    </>
  );
}
