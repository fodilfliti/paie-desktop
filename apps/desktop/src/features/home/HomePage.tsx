import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_SETTING_KEYS, parseDeployMode, type DeployMode } from '@paie/shared';
import { Icons, ICON_SIZE, PageFrame, type LucideIcon } from '../../components/ui';
import { desktopBootstrap } from '../../config/env';
import { queryAll } from '../../db/client';
import { useAuth, type AppPage } from '../auth/types';
import { openBackupDialog, openRestoreDialog } from '../admin/backupDialogs';
import {
  loadAccountantCanEditPersonnel,
  useAccountantPersonnelEditFlag,
} from '../auth/personnelEditAccess';
import { usePendingPayCount } from '../payroll/usePendingPayCount';
import { usePayrollReport } from '../payroll/PayrollReportProvider';
import { AdminHomePanel } from './AdminHomePanel';
import { AccountantHomePanel } from './AccountantHomePanel';
import { PersonnelHomePanel } from './PersonnelHomePanel';
import {
  loadAccountantHomeStats,
  loadAdminHomeStats,
  loadPersonnelHomeStats,
  loadSharedHomeStats,
  type AccountantHomeStats,
  type AdminHomeStats,
  type PersonnelHomeStats,
  type SharedHomeStats,
} from './homeStats';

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
  badge,
  icon: Icon,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  badge?: number;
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
      <span className="flex shrink-0 items-center gap-1.5">
        {badge && badge > 0 ? (
          <span className="rounded-sm bg-[var(--warning-soft)] px-1.5 py-0.5 font-mono text-[13px] font-bold text-[var(--warning)]">
            {badge}
          </span>
        ) : null}
        <ArrowIcon
          size={14}
          aria-hidden
          className="text-ink-muted transition-transform group-hover:text-navy ltr:rotate-180"
        />
      </span>
    </button>
  );
}

export function HomePage() {
  const { t } = useTranslation();
  const { user, go, hasRole, canAccess } = useAuth();
  const acctFlag = useAccountantPersonnelEditFlag();
  const pendingCount = usePendingPayCount();
  const { openPersonnelReport } = usePayrollReport();
  const [shared, setShared] = useState<SharedHomeStats | null>(null);
  const [adminStats, setAdminStats] = useState<AdminHomeStats | null>(null);
  const [acctStats, setAcctStats] = useState<AccountantHomeStats | null>(null);
  const [hrStats, setHrStats] = useState<PersonnelHomeStats | null>(null);
  const [deployMode, setDeployMode] = useState<DeployMode>(desktopBootstrap.deployMode);

  const showAdmin = hasRole('admin');
  const showAcct = hasRole('accountant');
  const showHr = hasRole('personnel');
  const isPayRole = hasRole('admin', 'accountant');

  useEffect(() => {
    void (async () => {
      try {
        const rows = await queryAll<{ value_plain: string | null }>(
          `SELECT value_plain FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
          [APP_SETTING_KEYS.deployMode],
        );
        if (rows[0]?.value_plain) {
          setDeployMode(parseDeployMode(rows[0].value_plain, desktopBootstrap.deployMode));
        }
      } catch {
        /* home still works without the mode */
      }
    })();
  }, []);

  useEffect(() => {
    void (async () => {
      setShared(await loadSharedHomeStats());
      const flag = await loadAccountantCanEditPersonnel();
      if (showAdmin) setAdminStats(await loadAdminHomeStats());
      if (showAcct || showAdmin) setAcctStats(await loadAccountantHomeStats(flag));
      if (showHr) setHrStats(await loadPersonnelHomeStats());
    })();
  }, [showAdmin, showAcct, showHr, acctFlag]);

  const navTo = (page: AppPage) => go({ page });

  const quickActions: Array<{
    id: string;
    title: string;
    hint?: string;
    badge?: number;
    icon: LucideIcon;
    page?: AppPage;
    onClick?: () => void;
  }> = [
    {
      id: 'personnel',
      title: t('home.workers'),
      hint: t('menu.openWorkers'),
      icon: Icons.workers,
      page: 'personnel',
    },
    ...(showHr
      ? [
          {
            id: 'hr-prints',
            title: t('home.hrPrints'),
            icon: Icons.print,
            onClick: () => openPersonnelReport('print-list-tit'),
          },
        ]
      : []),
    ...(isPayRole
      ? [
          {
            id: 'payroll',
            title: t('home.payroll'),
            hint: t('menu.openPayroll'),
            icon: Icons.payroll,
            page: 'payroll' as AppPage,
          },
          {
            id: 'tresor',
            title: t('menu.openTresorDossier'),
            icon: Icons.tresor,
            page: 'payroll-tresor' as AppPage,
          },
        ]
      : []),
    ...(canAccess('payroll-pending')
      ? [
          {
            id: 'pending',
            title: canAccess('payroll') ? t('menu.openPayPending') : t('menu.openPayPendingHr'),
            badge: pendingCount,
            icon: Icons.pending,
            page: 'payroll-pending' as AppPage,
          },
        ]
      : []),
    ...(canAccess('admin-backup')
      ? [
          {
            id: 'backup',
            title: t('menu.backupSecurity'),
            icon: Icons.backup,
            onClick: () => openBackupDialog(),
          },
        ]
      : []),
    ...(canAccess('admin-restore') && (showAdmin || deployMode === 'standalone')
      ? [
          {
            id: 'restore',
            title: t('menu.restoreDatabase'),
            icon: Icons.restore,
            onClick: () => openRestoreDialog(),
          },
        ]
      : []),
    ...(isPayRole
      ? [
          {
            id: 'references',
            title: t('home.references'),
            hint:
              shared?.pointValue != null
                ? `${shared.pointValue} ${t('home.currencyDa')}`
                : undefined,
            icon: Icons.references,
            page: 'references' as AppPage,
          },
        ]
      : []),
    ...(showAdmin
      ? [
          {
            id: 'sync',
            title: t('home.syncSettings'),
            icon: Icons.network,
            page: 'admin-settings' as AppPage,
          },
          {
            id: 'org',
            title: t('admin.orgPageTitle'),
            icon: Icons.org,
            page: 'admin-org' as AppPage,
          },
          {
            id: 'admin',
            title: t('home.admin'),
            icon: Icons.admin,
            page: 'admin' as AppPage,
          },
        ]
      : []),
  ];

  const panelsCount =
    (showAdmin && adminStats ? 1 : 0) +
    (showAcct && acctStats ? 1 : 0) +
    (showHr && hrStats ? 1 : 0);

  return (
    <PageFrame
      title={t('home.title')}
      subtitle={t('home.welcome', { name: user?.displayName ?? '' })}
    >
      <div className="min-h-0 flex-1 space-y-4 overflow-auto p-3 text-xs">
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <StatCard
            icon={Icons.workers}
            label={t('home.activeWorkers')}
            value={shared ? shared.activeWorkers : '—'}
            onClick={() => navTo('personnel')}
          />
          {isPayRole ? (
            <StatCard
              icon={Icons.month}
              label={
                acctStats
                  ? t('home.payslipsMonth', {
                      year: acctStats.currentYear,
                      month: acctStats.currentMonth,
                    })
                  : t('home.payroll')
              }
              value={acctStats ? acctStats.payslipsThisMonth : '—'}
              sub={
                acctStats
                  ? `${t('home.runsOpen')}: ${acctStats.runsOpen}`
                  : undefined
              }
              onClick={() => navTo('payroll')}
            />
          ) : (
            <StatCard
              icon={Icons.month}
              label={t('home.absencesMonth')}
              value={hrStats ? hrStats.absencesThisMonth : '—'}
              onClick={() => navTo('personnel')}
            />
          )}
          <StatCard
            icon={Icons.pending}
            label={canAccess('payroll') ? t('menu.openPayPending') : t('menu.openPayPendingHr')}
            value={pendingCount}
            tone={pendingCount > 0 ? 'warn' : 'default'}
            onClick={() => navTo('payroll-pending')}
          />
          {isPayRole ? (
            <StatCard
              icon={Icons.pointValue}
              label={t('home.references')}
              value={
                shared?.pointValue != null
                  ? `${shared.pointValue} ${t('home.currencyDa')}`
                  : '—'
              }
              onClick={() => navTo('references')}
            />
          ) : (
            <StatCard
              icon={Icons.list}
              label={t('home.openLeaves')}
              value={hrStats ? hrStats.openLeaves : '—'}
              onClick={() => navTo('personnel')}
            />
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {quickActions.map((a) => (
            <ActionTile
              key={a.id}
              title={a.title}
              hint={a.hint}
              badge={a.badge}
              icon={a.icon}
              onClick={() => (a.onClick ? a.onClick() : a.page && navTo(a.page))}
            />
          ))}
        </div>

        <div
          className={`grid grid-cols-1 gap-4 ${panelsCount > 1 ? 'lg:grid-cols-2' : ''}`}
        >
          {showAdmin && adminStats ? <AdminHomePanel stats={adminStats} /> : null}
          {showAcct && acctStats ? <AccountantHomePanel stats={acctStats} /> : null}
          {showHr && hrStats ? <PersonnelHomePanel stats={hrStats} /> : null}
        </div>
      </div>
    </PageFrame>
  );
}
