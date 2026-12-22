import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth/types';
import { showInNav } from '../../config/navVisibility';
import { usePendingPayCount } from '../payroll/usePendingPayCount';
import type { AccountantHomeStats } from './homeStats';

type Tone = 'ok' | 'warn' | 'idle';

const DOT: Record<Tone, string> = {
  ok: 'bg-[var(--success,#15803d)]',
  warn: 'bg-[var(--warning)]',
  idle: 'bg-ink-muted',
};

function MetricTile({
  label,
  value,
  tone,
  onClick,
}: {
  label: string;
  value: string | number;
  tone: Tone;
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'div';
  const warnStyle =
    tone === 'warn'
      ? 'border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--warning)]'
      : 'border-desk bg-desk-raised text-ink';
  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`flex min-w-0 flex-col rounded-sm border px-2.5 py-2 text-start transition-colors ${warnStyle} ${
        onClick ? 'hover:border-strong hover:bg-row-hover' : ''
      }`}
    >
      <span className="flex items-center gap-1.5 text-[11px] opacity-80">
        <span className={`inline-block size-2 shrink-0 rounded-full ${DOT[tone]}`} aria-hidden />
        <span className="truncate">{label}</span>
      </span>
      <span
        className="mt-1 truncate font-mono text-base font-bold leading-tight tabular-nums"
        title={String(value)}
      >
        {value}
      </span>
    </Tag>
  );
}

export function AccountantHomePanel({ stats }: { stats: AccountantHomeStats }) {
  const { t } = useTranslation();
  const { go } = useAuth();
  const pendingCount = usePendingPayCount();

  return (
    <section className="space-y-2 rounded-sm border border-[var(--accent-mid)] bg-[var(--accent-soft)] p-3">
      <h2 className="text-[13px] font-bold text-navy">{t('home.panelAccountant')}</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <MetricTile
          label={t('home.activeWorkers')}
          value={stats.activeWorkers}
          tone="ok"
          onClick={() => go({ page: 'personnel' })}
        />
        <MetricTile
          label={t('home.runsOpen')}
          value={stats.runsOpen}
          tone={stats.runsOpen > 0 ? 'warn' : 'ok'}
          onClick={() => go({ page: 'payroll' })}
        />
        <MetricTile label={t('home.runsClosed')} value={stats.runsClosed} tone="idle" />
        <MetricTile
          label={t('home.payslipsMonth', {
            year: stats.currentYear,
            month: stats.currentMonth,
          })}
          value={stats.payslipsThisMonth}
          tone="ok"
          onClick={() => go({ page: 'payroll' })}
        />
        <MetricTile
          label={t('home.payslipsMissing')}
          value={stats.missingPayslips}
          tone={stats.missingPayslips > 0 ? 'warn' : 'ok'}
          onClick={() => go({ page: 'payroll' })}
        />
        {showInNav('payroll-rendement') && (
          <MetricTile
            label={t('home.rendementOpen')}
            value={stats.rendementOpen}
            tone={stats.rendementOpen > 0 ? 'warn' : 'idle'}
            onClick={() => go({ page: 'payroll-rendement' })}
          />
        )}
        <MetricTile
          label={t('menu.openPayPending')}
          value={pendingCount}
          tone={pendingCount > 0 ? 'warn' : 'ok'}
          onClick={() => go({ page: 'payroll-pending' })}
        />
        <MetricTile
          label={t('home.personnelEditFlag')}
          value={stats.accountantCanEditPersonnel ? t('common.on') : t('common.off')}
          tone={stats.accountantCanEditPersonnel ? 'ok' : 'idle'}
        />
      </div>
    </section>
  );
}
