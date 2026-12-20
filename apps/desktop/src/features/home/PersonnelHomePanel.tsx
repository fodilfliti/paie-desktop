import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth/types';
import type { PersonnelHomeStats } from './homeStats';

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

export function PersonnelHomePanel({ stats }: { stats: PersonnelHomeStats }) {
  const { t } = useTranslation();
  const { go } = useAuth();
  const openWorkers = () => go({ page: 'personnel' });

  return (
    <section className="space-y-2 rounded-sm border border-desk bg-desk p-2.5">
      <h2 className="text-xs font-semibold text-navy">{t('home.panelPersonnel')}</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <MetricTile
          label={t('home.activeWorkers')}
          value={stats.activeWorkers}
          tone="ok"
          onClick={openWorkers}
        />
        <MetricTile
          label={t('home.createdLast30d')}
          value={stats.createdLast30d}
          tone={stats.createdLast30d > 0 ? 'ok' : 'idle'}
          onClick={openWorkers}
        />
        <MetricTile
          label={t('home.absencesMonth')}
          value={stats.absencesThisMonth}
          tone={stats.absencesThisMonth > 0 ? 'warn' : 'ok'}
          onClick={openWorkers}
        />
        <MetricTile
          label={t('home.openLeaves')}
          value={stats.openLeaves}
          tone={stats.openLeaves > 0 ? 'warn' : 'ok'}
          onClick={openWorkers}
        />
        <MetricTile
          label={t('home.openSick')}
          value={stats.openSickLeaves}
          tone={stats.openSickLeaves > 0 ? 'warn' : 'ok'}
          onClick={openWorkers}
        />
      </div>
    </section>
  );
}
