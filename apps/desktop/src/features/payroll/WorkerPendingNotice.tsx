import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Icons } from '../../components/ui';
import { useAuth } from '../auth/types';
import {
  formatPlainPayValue,
  loadPendingForEmployee,
  type PendingPayChange,
} from './payChanges';

/**
 * Worker file (RH): which edited fields are still waiting for the comptable, with the value
 * payroll currently uses. Pass `refreshKey` (e.g. career rows) to re-check after saves.
 */
export function WorkerPendingNotice({
  employeeId,
  refreshKey,
}: {
  employeeId: string | undefined;
  refreshKey?: unknown;
}) {
  const { t, i18n } = useTranslation();
  const { go } = useAuth();
  const lang = i18n.language?.startsWith('fr') ? 'fr' : 'ar';
  const [pending, setPending] = useState<PendingPayChange | null>(null);

  useEffect(() => {
    if (!employeeId) {
      setPending(null);
      return;
    }
    let cancelled = false;
    const load = () =>
      void loadPendingForEmployee(employeeId).then((p) => {
        if (!cancelled) setPending(p);
      });
    load();
    const tick = window.setInterval(load, 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(tick);
    };
  }, [employeeId, refreshKey, lang]);

  if (!pending) return null;
  return (
    <div className="mb-2 rounded-sm border border-strong bg-[var(--warning-soft)] px-2 py-1.5 text-[13px] text-[var(--warning)]">
      <div className="mb-1 flex flex-wrap items-center gap-2 font-semibold">
        <span className="flex-1">{t('payPending.badge')}</span>
        <Button icon={Icons.pending} variant="warning" onClick={() => go({ page: 'payroll-pending' })}>
          {t('payPending.bannerOpen')}
        </Button>
      </div>
      <ul className="space-y-0.5 text-ink">
        {pending.diffs.map((d) => {
          const old =
            d.beforeText ?? formatPlainPayValue(d.key, d.before, t as (k: string) => string);
          return (
            <li key={d.key}>
              <span className="font-medium">{lang === 'fr' ? d.label_fr : d.label_ar}</span>
              {' — '}
              <span className="text-ink-muted">
                {t('payPending.confirmedValue', { value: old })}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
