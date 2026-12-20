import { useTranslation } from 'react-i18next';
import { Button, Icons } from '../../components/ui';
import { useAuth } from '../auth/types';
import { usePendingPayCount } from './usePendingPayCount';

/** Yellow notice when RH edits are not yet confirmed for payroll. Renders nothing at 0. */
export function PendingPayBanner({ refreshKey }: { refreshKey?: unknown }) {
  const { t } = useTranslation();
  const { go } = useAuth();
  const count = usePendingPayCount(refreshKey);
  if (count === 0) return null;
  return (
    <p className="mb-2 flex flex-wrap items-center gap-2 rounded-sm border border-strong bg-[var(--warning-soft)] px-2 py-1.5 text-[13px] font-medium text-[var(--warning)]">
      <span className="flex-1">
        {count === 1 ? t('payPending.bannerOne') : t('payPending.banner', { count })}
      </span>
      <Button icon={Icons.pending} variant="warning" onClick={() => go({ page: 'payroll-pending' })}>
        {t('payPending.bannerOpen')}
      </Button>
    </p>
  );
}
