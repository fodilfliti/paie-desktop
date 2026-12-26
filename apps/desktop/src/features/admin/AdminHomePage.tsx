/**
 * Administration dashboard: status cards, shortcuts, then sync devices.
 * Legacy import stays below, and only for the advanced admin account.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icons, ICON_SIZE, PageFrame, type LucideIcon } from '../../components/ui';
import { showAdvancedAdminTools } from '../../config/env';
import { queryAll } from '../../db/client';
import { useAuth } from '../auth/types';
import { AdminHomePanel } from '../home/AdminHomePanel';
import { loadAdminHomeStats, type AdminHomeStats } from '../home/homeStats';
import { usePendingPayCount } from '../payroll/usePendingPayCount';
import { LegacyImportPanel } from './legacy-import/LegacyImportPanel';
import { openBackupDialog, openRestoreDialog } from './backupDialogs';

function StatCard({
  label,
  value,
  sub,
  tone = 'default',
  icon: Icon,
  onClick,
}: {
  icon?: LucideIcon;
  label: string;
  value: string | number;
  sub?: string;
  tone?: 'default' | 'warn';
  onClick?: () => void;
}) {
  const base =
    tone === 'warn'
      ? 'border-desk border-t-[var(--warning)] bg-[var(--warning-soft)] text-[var(--warning)]'
      : 'border-desk border-t-[var(--accent)] bg-desk-raised text-ink';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-start rounded-sm border border-t-[3px] px-3.5 py-2.5 text-start transition-colors hover:bg-[var(--control-hover)] ${base}`}
    >
      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink-secondary">
        {Icon ? <Icon size={ICON_SIZE.card} aria-hidden className="shrink-0 opacity-75" /> : null}
        {label}
      </span>
      <span className="mt-1.5 font-mono text-2xl font-bold leading-none tabular-nums text-navy">
        {value}
      </span>
      {sub ? <span className="mt-1 text-[12px] text-ink-muted">{sub}</span> : null}
    </button>
  );
}

function ActionTile({
  title,
  hint,
  icon: Icon,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  onClick: () => void;
}) {
  const ArrowIcon = Icons.prev;
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center justify-between gap-2 rounded-sm border border-strong bg-desk-raised px-3 py-2.5 text-start shadow-sm transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-[var(--accent)] text-[var(--text-on-accent)] transition-colors group-hover:bg-[var(--accent-hover)]">
          <Icon size={ICON_SIZE.tile} aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold text-navy">{title}</span>
          {hint ? <span className="block truncate text-[12px] text-ink-muted">{hint}</span> : null}
        </span>
      </span>
      <ArrowIcon
        size={14}
        aria-hidden
        className="shrink-0 text-ink-muted transition-transform group-hover:text-navy ltr:rotate-180"
      />
    </button>
  );
}

export function AdminHomePage() {
  const { t } = useTranslation();
  const { go, user } = useAuth();
  const showAdvanced = showAdvancedAdminTools(user?.username);
  const pendingPay = usePendingPayCount();
  const [stats, setStats] = useState<AdminHomeStats | null>(null);
  const [accountCount, setAccountCount] = useState<number | null>(null);

  useEffect(() => {
    void (async () => {
      setStats(await loadAdminHomeStats());
      try {
        const rows = await queryAll<{ n: number }>(
          `SELECT COUNT(*) AS n FROM users WHERE is_deleted=0 AND is_active=1`,
        );
        setAccountCount(Number(rows[0]?.n ?? 0));
      } catch {
        setAccountCount(0);
      }
    })();
  }, []);

  const modeLabel = stats
    ? t(`admin.deployModeLabel_${stats.deployMode}`, { defaultValue: stats.deployMode })
    : '—';

  return (
    <PageFrame title={t('admin.title')} subtitle={t('admin.subtitle')}>
      <div className="min-h-0 flex-1 space-y-4 overflow-auto p-3 text-xs">
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <StatCard
            icon={Icons.users}
            label={t('admin.appLogins')}
            value={accountCount ?? '—'}
            sub={t('admin.dashAccountsHint')}
            onClick={() => go({ page: 'admin-users' })}
          />
          <StatCard
            icon={Icons.network}
            label={t('home.deployMode')}
            value={modeLabel}
            sub={stats?.lastSyncAt || t('home.neverSynced')}
            onClick={() => go({ page: 'admin-settings' })}
          />
          <StatCard
            icon={Icons.pending}
            label={t('menu.openPayPending')}
            value={pendingPay}
            tone={pendingPay > 0 ? 'warn' : 'default'}
            onClick={() => go({ page: 'payroll-pending' })}
          />
          <StatCard
            icon={Icons.network}
            label={t('home.conflictsUnread')}
            value={stats?.unreadConflicts ?? '—'}
            tone={(stats?.unreadConflicts ?? 0) > 0 ? 'warn' : 'default'}
            sub={`${t('home.outboxPending')}: ${stats?.pendingOutbox ?? '—'}`}
            onClick={() => go({ page: 'admin-settings' })}
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <ActionTile
            icon={Icons.users}
            title={t('admin.appLogins')}
            hint={t('admin.dashUsersHint')}
            onClick={() => go({ page: 'admin-users' })}
          />
          <ActionTile
            icon={Icons.network}
            title={t('admin.deploy')}
            hint={t('admin.dashDeployHint')}
            onClick={() => go({ page: 'admin-settings' })}
          />
          <ActionTile
            icon={Icons.backup}
            title={t('admin.backupNav')}
            hint={t('admin.dashBackupHint')}
            onClick={() => openBackupDialog()}
          />
          <ActionTile
            icon={Icons.restore}
            title={t('menu.restoreDatabase')}
            hint={t('admin.dashRestoreHint')}
            onClick={() => openRestoreDialog()}
          />
          <ActionTile
            icon={Icons.org}
            title={t('admin.orgNav')}
            hint={t('admin.dashOrgHint')}
            onClick={() => go({ page: 'admin-org' })}
          />
          <ActionTile
            icon={Icons.payroll}
            title={t('admin.payrollParamsNav')}
            hint={t('admin.dashPayrollHint')}
            onClick={() => go({ page: 'admin-payroll-params' })}
          />
        </div>

        {stats ? <AdminHomePanel stats={stats} /> : null}

        {showAdvanced ? <LegacyImportPanel /> : null}
      </div>
    </PageFrame>
  );
}
