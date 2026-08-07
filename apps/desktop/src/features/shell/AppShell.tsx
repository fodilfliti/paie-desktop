import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_SETTING_KEYS, parseDeployMode, type DeployMode } from '@paie/shared';
import logoUrl from '../../assets/ojordesk-logo.svg';
import { desktopBootstrap, showAdvancedAdminTools } from '../../config/env';
import { queryAll } from '../../db/client';
import { setAppLanguage, type AppLanguage } from '../../locales/i18n';
import { AppTitleBar, MenuBar, type MenuGroup } from '../../components/ui/MenuBar';
import { Button, Dialog } from '../../components/ui';
import { useAuth, type AppPage } from '../auth/types';
import { useCanEditPersonnel } from '../auth/personnelEditAccess';
import { PAYROLL_REPORTS } from '../payroll/payrollReports';
import { RENDEMENT_REPORTS } from '../payroll/rendementReports';
import { usePayrollReport } from '../payroll/PayrollReportProvider';
import { countUnreviewedConflicts, isSyncRunning, subscribeSyncProgress } from '../sync';
import { openAccountantGuide } from '../help/openAccountantGuide';

export function AppShell({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { user, go, logout, hasRole, lock, canAccess, isHiddenSuper } = useAuth();
  const { openPayrollReport, openRendementReport, openPersonnelReport, personnelReports } =
    usePayrollReport();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [deployMode, setDeployMode] = useState<DeployMode>(desktopBootstrap.deployMode);
  const [lastSyncHint, setLastSyncHint] = useState('');
  const [conflictUnread, setConflictUnread] = useState(0);
  const lang: AppLanguage = i18n.language?.startsWith('fr') ? 'fr' : 'ar';
  const canPayrollReports = canAccess('payroll');
  const canRendementReports = canAccess('payroll-rendement');
  const canExportAscii = hasRole('accountant', 'admin');
  const canPersonnelReports = canAccess('personnel');
  const canEditPersonnel = useCanEditPersonnel();
  const isAdmin = hasRole('admin');
  const showAdvanced = showAdvancedAdminTools(user?.username);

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
        const syncRows = await queryAll<{ value_plain: string | null }>(
          `SELECT value_plain FROM app_settings WHERE key=? AND is_deleted=0 LIMIT 1`,
          [APP_SETTING_KEYS.lastSyncAt],
        );
        if (syncRows[0]?.value_plain) {
          setLastSyncHint(syncRows[0].value_plain.slice(0, 19));
        }
      } catch {
        /* DB not ready yet */
      }
    })();
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      setConflictUnread(0);
      return;
    }
    let cancelled = false;
    const refresh = () => {
      void countUnreviewedConflicts()
        .then((n) => {
          if (!cancelled) setConflictUnread(n);
        })
        .catch(() => {});
    };
    refresh();
    const tick = window.setInterval(refresh, 30_000);
    let wasRunning = isSyncRunning();
    const unsub = subscribeSyncProgress(() => {
      const now = isSyncRunning();
      if (wasRunning && !now) refresh();
      wasRunning = now;
    });
    return () => {
      cancelled = true;
      window.clearInterval(tick);
      unsub();
    };
  }, [isAdmin]);

  async function switchLang(next: AppLanguage) {
    await setAppLanguage(next);
  }

  function goPage(page: AppPage) {
    if (!canAccess(page)) return;
    go({ page });
  }

  /** Titlebar chips: selected = solid white; idle = transparent + light text (no grey fill). */
  function titlebarChip(selected: boolean): string {
    const base = '!h-6 !min-w-[1.75rem] !px-1.5 !text-[11px] !font-semibold !shadow-none';
    if (selected) {
      return `${base} !border-white !bg-white !text-navy hover:!bg-white hover:!text-navy`;
    }
    return `${base} !border-white/45 !bg-transparent !text-white hover:!border-white hover:!bg-white/15 hover:!text-white`;
  }

  const menus: MenuGroup[] = [
    {
      id: 'file',
      label: t('menu.file'),
      items: [
        { id: 'home', label: t('menu.home'), onClick: () => goPage('home') },
        ...(canAccess('admin-backup') && !isAdmin
          ? [
              {
                id: 'backup',
                label: t('menu.backupSecurity'),
                onClick: () => goPage('admin-backup'),
              },
            ]
          : []),
        { id: 'sep1', label: '', separator: true },
        { id: 'lock', label: t('menu.lockSession'), onClick: lock },
        { id: 'logout', label: t('menu.logout'), onClick: logout },
      ],
    },
    ...(canAccess('personnel')
      ? [
          {
            id: 'personnel',
            label: t('menu.personnel'),
            items: [
              {
                id: 'list',
                label: t('menu.openWorkers'),
                onClick: () => goPage('personnel'),
              },
              ...(canEditPersonnel
                ? [
                    {
                      id: 'new',
                      label: t('menu.newWorker'),
                      onClick: () => goPage('personnel'),
                    },
                  ]
                : []),
              ...(canPersonnelReports
                ? [
                    { id: 'sep-print', label: '', separator: true as const },
                    ...personnelReports.map((r) => ({
                      id: r.kind,
                      label: t(r.labelKey),
                      onClick: () => openPersonnelReport(r.kind),
                    })),
                  ]
                : []),
            ],
          } satisfies MenuGroup,
        ]
      : []),
    ...(canAccess('payroll')
      ? [
          {
            id: 'payroll',
            label: t('menu.payroll'),
            items: [
              {
                id: 'month',
                label: t('menu.openPayroll'),
                onClick: () => goPage('payroll'),
              },
              ...(canAccess('payroll-rendement')
                ? [
                    {
                      id: 'rendement',
                      label: t('menu.openRendement'),
                      onClick: () => goPage('payroll-rendement'),
                    },
                  ]
                : []),
              ...(canAccess('payroll-decomptes')
                ? [
                    {
                      id: 'decomptes',
                      label: t('menu.openDecomptes'),
                      onClick: () => goPage('payroll-decomptes'),
                    },
                  ]
                : []),
              ...(canAccess('payroll-tresor')
                ? [
                    {
                      id: 'tresor',
                      label: t('menu.openTresorDossier'),
                      onClick: () => goPage('payroll-tresor'),
                    },
                  ]
                : []),
              ...(canAccess('payroll-declarations')
                ? [
                    {
                      id: 'declarations',
                      label: t('menu.openDeclarations'),
                      onClick: () => goPage('payroll-declarations'),
                    },
                  ]
                : []),
              ...(canAccess('payroll-matrices')
                ? [
                    {
                      id: 'matrices',
                      label: t('menu.openMatrices'),
                      onClick: () => goPage('payroll-matrices'),
                    },
                  ]
                : []),
              ...(canAccess('payroll-rappels')
                ? [
                    {
                      id: 'rappels',
                      label: t('menu.openRappels'),
                      onClick: () => goPage('payroll-rappels'),
                    },
                  ]
                : []),
              ...(canPayrollReports
                ? [
                    { id: 'sep-print', label: '', separator: true as const },
                    ...PAYROLL_REPORTS.filter((r) => r.group === 'print').map((r) => ({
                      id: r.kind,
                      label: t(r.labelKey),
                      onClick: () => openPayrollReport(r.kind),
                    })),
                  ]
                : []),
              ...(canPayrollReports && canExportAscii
                ? [
                    { id: 'sep-export', label: '', separator: true as const },
                    ...PAYROLL_REPORTS.filter((r) => r.group === 'export').map((r) => ({
                      id: r.kind,
                      label: t(r.labelKey),
                      onClick: () => openPayrollReport(r.kind),
                    })),
                  ]
                : []),
              ...(canRendementReports
                ? [
                    { id: 'sep-pri', label: '', separator: true as const },
                    ...RENDEMENT_REPORTS.filter(
                      (r) => !(r.needsAccountant === true && !canExportAscii),
                    ).map((r) => ({
                      id: r.kind,
                      label: t(r.labelKey),
                      onClick: () => openRendementReport(r.kind),
                    })),
                  ]
                : []),
            ],
          } satisfies MenuGroup,
        ]
      : []),
    ...(canAccess('references')
      ? [
          {
            id: 'refs',
            label: t('menu.references'),
            items: [
              {
                id: 'open',
                label: t('menu.openReferences'),
                onClick: () => goPage('references'),
              },
            ],
          } satisfies MenuGroup,
        ]
      : []),
    ...(canAccess('reports')
      ? [
          {
            id: 'reports',
            label: t('menu.reports'),
            items: [
              {
                id: 'open',
                label: t('menu.openReports'),
                onClick: () => goPage('reports'),
              },
            ],
          } satisfies MenuGroup,
        ]
      : []),
    ...(isAdmin
      ? [
          {
            id: 'admin',
            label: t('menu.admin'),
            items: [
              {
                id: 'users',
                label: t('menu.appLogins'),
                onClick: () => goPage('admin-users'),
              },
              {
                id: 'settings',
                label: t('menu.deploySettings'),
                onClick: () => goPage('admin-settings'),
              },
              {
                id: 'backup',
                label: t('menu.backupSecurity'),
                onClick: () => goPage('admin-backup'),
              },
              {
                id: 'org',
                label: t('menu.orgHeader'),
                onClick: () => goPage('admin-org'),
              },
              ...(showAdvanced
                ? [
                    {
                      id: 'legacy',
                      label: t('menu.legacyPull'),
                      onClick: () => goPage('admin'),
                    },
                  ]
                : []),
              ...(isHiddenSuper
                ? [
                    { id: 'sep-super', label: '', separator: true as const },
                    {
                      id: 'super-mode',
                      label: t('menu.superModeControl'),
                      onClick: () => goPage('admin-settings'),
                    },
                  ]
                : []),
            ],
          } satisfies MenuGroup,
        ]
      : []),
    {
      id: 'view',
      label: t('menu.view'),
      items: [
        {
          id: 'ar',
          label: t('menu.langAr'),
          selected: lang === 'ar',
          onClick: () => void switchLang('ar'),
        },
        {
          id: 'fr',
          label: t('menu.langFr'),
          selected: lang === 'fr',
          onClick: () => void switchLang('fr'),
        },
      ],
    },
    {
      id: 'help',
      label: t('menu.help'),
      items: [
        {
          id: 'about',
          label: t('menu.about'),
          onClick: () => setAboutOpen(true),
        },
      ],
    },
  ];

  function roleLabel(code: string) {
    if (code === 'admin') return t('home.roleAdmin');
    if (code === 'accountant') return t('home.roleAccountant');
    if (code === 'personnel') return t('home.rolePersonnel');
    return code;
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-desk">
      <AppTitleBar
        title={
          <span className="inline-flex items-center gap-2">
            <img src={logoUrl} alt="" className="h-5 w-5 rounded-sm" />
            {t('app.name')}
          </span>
        }
        subtitle={user?.displayName}
        trailing={
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              className={titlebarChip(lang === 'ar')}
              aria-pressed={lang === 'ar'}
              title={t('menu.langAr')}
              onClick={() => void switchLang('ar')}
            >
              ع
            </Button>
            <Button
              variant="ghost"
              className={titlebarChip(lang === 'fr')}
              aria-pressed={lang === 'fr'}
              title={t('menu.langFr')}
              onClick={() => void switchLang('fr')}
            >
              FR
            </Button>
            <Button
              variant="ghost"
              className={titlebarChip(false)}
              title={t('auth.lock')}
              onClick={lock}
            >
              {t('auth.lock')}
            </Button>
          </div>
        }
      />
      <MenuBar menus={menus} />
      <main className="min-h-0 min-w-0 flex-1 overflow-hidden bg-desk">{children}</main>
      <footer className="flex h-status shrink-0 items-center gap-3 border-t border-strong bg-statusbar px-2 text-[10px] text-ink-secondary">
        <span>
          {t('shell.statusMode')}:{' '}
          <strong className="text-ink">{deployMode}</strong>
        </span>
        {lastSyncHint ? (
          <span>
            sync: <strong className="text-ink">{lastSyncHint}</strong>
          </span>
        ) : null}
        {isAdmin && conflictUnread > 0 ? (
          <button
            type="button"
            className="border-0 bg-transparent p-0 text-[10px] font-semibold text-danger underline-offset-2 hover:underline"
            title={t('shell.conflictHintTitle')}
            onClick={() => goPage('admin-settings')}
          >
            {t('shell.conflictUnread', { count: conflictUnread })}
          </button>
        ) : null}
        <span className="ms-auto">
          {t('shell.statusUser')}: <strong className="text-ink">{user?.username}</strong>
        </span>
        <span>
          {t('shell.statusRole')}:{' '}
          <strong className="text-ink">
            {(user?.roles ?? []).map(roleLabel).join(', ')}
          </strong>
        </span>
      </footer>
      <Dialog
        open={aboutOpen}
        title={t('menu.about')}
        onClose={() => setAboutOpen(false)}
        footer={
          <Button variant="primary" onClick={() => setAboutOpen(false)}>
            {t('common.ok')}
          </Button>
        }
      >
        <p className="text-sm font-semibold text-navy">{t('app.name')}</p>
        <p className="mt-1 text-xs text-admin-600">{t('app.subtitle')}</p>
        <div className="mt-4 border-t border-admin-200 pt-3">
          <p className="text-sm font-semibold text-ink">{t('about.guidesTitle')}</p>
          <p className="mt-1 text-xs text-admin-600">{t('about.guidesHint')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => openAccountantGuide('ar')}>
              {t('about.guideAr')}
            </Button>
            <Button variant="secondary" onClick={() => openAccountantGuide('fr')}>
              {t('about.guideFr')}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
