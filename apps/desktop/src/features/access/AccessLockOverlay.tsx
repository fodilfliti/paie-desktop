/**
 * Full-screen remote lockdown (AR/FR) for normal roles.
 * Hidden super bypasses this overlay (see AccessGateHost).
 */
import { useTranslation } from 'react-i18next';
import logoUrl from '../../assets/ojordesk-logo.svg';
import { Button, Icons } from '../../components/ui';
import { useAuth } from '../auth/types';
import type { AccessCheckResult } from './accessApi';

export function AccessLockOverlay({ result }: { result: AccessCheckResult }) {
  const { t } = useTranslation();
  const { logout } = useAuth();

  const title = result.institutionLocked
    ? t('access.lockInstitutionTitle')
    : t('access.lockTitle');
  const detail = result.lockUntil
    ? t('access.lockUntil', { date: result.lockUntil.slice(0, 10) })
    : result.reason
      ? t('access.lockReason', { reason: result.reason })
      : t('access.lockContact');

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-desk/95 px-4">
      <div className="w-full max-w-md rounded-sm border border-strong bg-desk-raised shadow-dialog">
        <div className="flex items-center gap-2 border-b border-desk bg-titlebar px-3 py-2.5 text-titlebar">
          <img src={logoUrl} alt="" className="h-8 w-8 rounded-sm bg-white/10 p-0.5" />
          <div>
            <div className="text-sm font-semibold text-titlebar">{t('app.name')}</div>
            <div className="text-[13px] text-white/75">{title}</div>
          </div>
        </div>
        <div className="space-y-3 bg-desk-chrome px-3 py-4">
          <p className="text-sm font-semibold text-danger">{title}</p>
          <p className="text-xs leading-relaxed text-ink-secondary">{detail}</p>
          <p className="text-[13px] text-ink-muted">{t('access.lockHint')}</p>
          {result.unreachable ? (
            <p className="rounded border border-amber-600/35 bg-amber-50 px-2 py-1.5 text-[13px] text-amber-900">
              {t('access.unreachableStayBlocked')}
            </p>
          ) : null}
          <Button icon={Icons.quit} variant="primary" className="!h-8 w-full" onClick={() => logout()}>
            {t('access.quit')}
          </Button>
        </div>
      </div>
    </div>
  );
}
