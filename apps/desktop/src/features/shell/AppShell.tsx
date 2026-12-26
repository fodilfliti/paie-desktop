import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_SETTING_KEYS, parseDeployMode, type DeployMode } from '@paie/shared';
import logoUrl from '../../assets/ojordesk-logo.svg';
import {
  desktopBootstrap,
  showAdvancedAdminTools,
  showCnasDetailReport,
} from '../../config/env';
import { queryAll } from '../../db/client';
import { setAppLanguage, type AppLanguage } from '../../locales/i18n';
import { AppTitleBar, MenuBar, type MenuGroup } from '../../components/ui/MenuBar';
import { Button, Dialog, Icons } from '../../components/ui';
import { useAuth, type AppPage } from '../auth/types';
import { PAYROLL_REPORTS } from '../payroll/payrollReports';
import { RENDEMENT_REPORTS } from '../payroll/rendementReports';
import { isHelpMenuVisible, showInNav } from '../../config/navVisibility';
import { useDevOptions } from '../../config/devOptions';
import { DevOptionsDialog } from './DevOptionsDialog';
import { PrinterPrefsPanel } from '../admin/PrinterPrefsPanel';

function reportMenuItem(
  id: string,
  label: string,
  code: string,
  onClick: () => void,
): { id: string; label: string; hint: string; onClick: () => void } {
  return { id, label, hint: code, onClick };
}
import { usePayrollReport } from '../payroll/PayrollReportProvider';
import { countUnreviewedConflicts, isSyncRunning, subscribeSyncProgress } from '../sync';
import { openAccountantGuide } from '../help/openAccountantGuide';

export function AppShell({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { user, go, logout, hasRole, lock, canAccess, isHiddenSuper } = useAuth();
  const { openPayrollReport, openRendementReport, openPersonnelReport, personnelReports } =
    usePayrollReport();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [devOptionsOpen, setDevOptionsOpen] = useState(false);
  const [printersOpen, setPrintersOpen] = useState(false);
  useDevOptions();
  const [deployMode, setDeployMode] = useState<DeployMode>(desktopBootstrap.deployMode);
  const [lastSyncHint, setLastSyncHint] = useState('');
  const [conflictUnread, setConflictUnread] = useState(0);
  const lang: AppLanguage = i18n.language?.startsWith('fr') ? 'fr' : 'ar';
  const canPayrollReports = canAccess('payroll');
  const canRendementReports =
    canAccess('payroll-rendement') && showInNav('payroll-rendement');
  const canExportAscii = hasRole('accountant', 'admin');
  const canPersonnelReports = canAccess('personnel') && !hasRole('accountant');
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
    const base = '!h-6 !min-w-[1.75rem] !px-1.5 !text-[13px] !font-semibold !shadow-none';
    if (selected) {
      return `${base} !border-white !bg-white !text-navy hover:!bg-white hover:!text-navy`;
    }
    return `${base} !border-white/45 !bg-transparent !text-white hover:!border-white hover:!bg-white/15 hover:!text-white`;
  }

  const menus: MenuGroup[] = [
    {
      id: 'home',
      label: t('menu.home'),
      icon: Icons.home,
      items: [],
      onClick: () => goPage('home'),
    },
    ...(canAccess('personnel')
      ? [
          {
            id: 'personnel',
            label: t('menu.personnel'),
            icon: Icons.workers,
            items: [
              {
                id: 'list',
                label: t('menu.openWorkers'),
                icon: Icons.workers,
                onClick: () => goPage('personnel'),
              },
              ...(canAccess('payroll-pending')
                ? [
                    {
                      id: 'pay-pending',
                      label: canAccess('payroll')
                        ? t('menu.openPayPending')
                        : t('menu.openPayPendingHr'),
                      icon: Icons.pending,
                      onClick: () => goPage('payroll-pending'),
                    },
                  ]
                : []),
              ...(canPersonnelReports
                ? (() => {
                    const byKind = new Map(
                      personnelReports
                        .filter((r) => r.entry !== 'worker')
                        .map((r) => [r.kind, r]),
                    );
                    const groups: {
                      id: string;
                      labelKey: string;
                      icon: typeof Icons.print;
                      kinds: (typeof personnelReports)[number]['kind'][];
                    }[] = [
                      {
                        id: 'personnel-reports-workforce',
                        labelKey: 'menu.personnelReportsWorkforce',
                        icon: Icons.workers,
                        kinds: ['print-list-tit', 'print-list-cont'],
                      },
                      {
                        id: 'personnel-reports-events',
                        labelKey: 'menu.personnelReportsEvents',
                        icon: Icons.absences,
                        kinds: ['print-list-absence', 'print-liste-maladie', 'print-liste-retraite'],
                      },
                      {
                        id: 'personnel-reports-class',
                        labelKey: 'menu.personnelReportsByClass',
                        icon: Icons.print,
                        kinds: ['print-list-service', 'print-list-grade', 'print-list-ps'],
                      },
                    ];
                    const groupItems: MenuGroup['items'] = [];
                    for (const grp of groups) {
                      const submenu = grp.kinds
                        .map((k) => byKind.get(k))
                        .filter((r): r is (typeof personnelReports)[number] => r != null)
                        .map((r) => ({
                          id: r.kind,
                          label: t(r.labelKey),
                          onClick: () => openPersonnelReport(r.kind),
                        }));
                      if (submenu.length === 0) continue;
                      groupItems.push({
                        id: grp.id,
                        label: t(grp.labelKey),
                        icon: grp.icon,
                        submenu,
                      });
                    }
                    if (groupItems.length === 0) return [];
                    return [
                      { id: 'sep-print', label: '', separator: true as const },
                      ...groupItems,
                    ];
                  })()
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
            icon: Icons.payroll,
            items: (() => {
              const pages: MenuGroup['items'] = [
                {
                  id: 'month',
                  label: t('menu.openPayroll'),
                  icon: Icons.month,
                  onClick: () => goPage('payroll'),
                },
                ...(canAccess('payroll-rendement') && showInNav('payroll-rendement')
                  ? [
                      {
                        id: 'rendement',
                        label: t('menu.openRendement'),
                        icon: Icons.rendement,
                        onClick: () => goPage('payroll-rendement'),
                      },
                    ]
                  : []),
                ...(canAccess('payroll-decomptes') && showInNav('payroll-decomptes')
                  ? [
                      {
                        id: 'decomptes',
                        label: t('menu.openDecomptes'),
                        icon: Icons.decomptes,
                        onClick: () => goPage('payroll-decomptes'),
                      },
                    ]
                  : []),
                {
                  id: 'pay-pending',
                  label: t('menu.openPayPending'),
                  icon: Icons.pending,
                  onClick: () => goPage('payroll-pending'),
                },
              ];
              const tresorDecl: MenuGroup['items'] = [
                ...(canAccess('payroll-tresor')
                  ? [
                      {
                        id: 'tresor',
                        label: t('menu.openTresorDossier'),
                        icon: Icons.tresor,
                        onClick: () => goPage('payroll-tresor'),
                      },
                    ]
                  : []),
                ...(canAccess('payroll-declarations')
                  ? [
                      {
                        id: 'declarations',
                        label: t('menu.openDeclarations'),
                        icon: Icons.declarations,
                        onClick: () => goPage('payroll-declarations'),
                      },
                    ]
                  : []),
              ];
              const matricesRappels: MenuGroup['items'] = [
                ...(canAccess('payroll-matrices')
                  ? [
                      {
                        id: 'matrices',
                        label: t('menu.openMatrices'),
                        icon: Icons.matrices,
                        onClick: () => goPage('payroll-matrices'),
                      },
                    ]
                  : []),
                ...(canAccess('payroll-rappels')
                  ? [
                      {
                        id: 'rappels',
                        label: t('menu.openRappels'),
                        icon: Icons.rappels,
                        onClick: () => goPage('payroll-rappels'),
                      },
                    ]
                  : []),
              ];

              /** Print cascade: slips → CNAS/COS → Trésor → rendement prints. */
              const printSlipKinds = new Set([
                'print-decompte',
                'print-bulletin',
                'print-bulletin-all',
                'print-mandat',
                'print-paie-list',
                'print-paie-global',
                'print-compte-emp',
                'print-allocation',
                'print-prelevements',
              ]);
              const printCnasKinds = new Set([
                'print-cnas',
                ...(showCnasDetailReport() ? (['print-cnas-detail'] as const) : []),
                'print-cos',
              ]);
              const printTresorKinds = new Set([
                'print-tresor-avis',
                'print-tresor-sosial',
                'print-tresor-cnas25',
              ]);
              const payrollPrint = PAYROLL_REPORTS.filter(
                (r) =>
                  r.group === 'print' &&
                  !r.dossierOnly &&
                  (r.kind !== 'print-cnas-detail' || showCnasDetailReport()),
              );
              const printSub: MenuGroup['items'] = [];
              if (canPayrollReports) {
                const slips = payrollPrint.filter((r) => printSlipKinds.has(r.kind));
                const cnas = payrollPrint.filter((r) => printCnasKinds.has(r.kind));
                const tresor = payrollPrint.filter((r) => printTresorKinds.has(r.kind));
                for (const r of slips) {
                  printSub.push(
                    reportMenuItem(r.kind, t(r.labelKey), r.code, () =>
                      openPayrollReport(r.kind),
                    ),
                  );
                }
                if (slips.length && cnas.length) {
                  printSub.push({ id: 'sep-print-cnas', label: '', separator: true });
                }
                for (const r of cnas) {
                  printSub.push(
                    reportMenuItem(r.kind, t(r.labelKey), r.code, () =>
                      openPayrollReport(r.kind),
                    ),
                  );
                }
                if ((slips.length || cnas.length) && tresor.length) {
                  printSub.push({ id: 'sep-print-tresor', label: '', separator: true });
                }
                for (const r of tresor) {
                  printSub.push(
                    reportMenuItem(r.kind, t(r.labelKey), r.code, () =>
                      openPayrollReport(r.kind),
                    ),
                  );
                }
              }
              if (canRendementReports) {
                const priPrint = RENDEMENT_REPORTS.filter((r) => r.group === 'print');
                if (priPrint.length && printSub.length) {
                  printSub.push({ id: 'sep-print-pri', label: '', separator: true });
                }
                for (const r of priPrint) {
                  printSub.push(
                    reportMenuItem(r.kind, t(r.labelKey), r.code, () =>
                      openRendementReport(r.kind),
                    ),
                  );
                }
              }

              const exportSub: MenuGroup['items'] = [];
              if (canRendementReports) {
                const priExport = RENDEMENT_REPORTS.filter(
                  (r) =>
                    r.group === 'export' &&
                    !(r.needsAccountant === true && !canExportAscii),
                );
                if (priExport.length && exportSub.length) {
                  exportSub.push({ id: 'sep-export-pri', label: '', separator: true });
                }
                for (const r of priExport) {
                  exportSub.push(
                    reportMenuItem(r.kind, t(r.labelKey), r.code, () =>
                      openRendementReport(r.kind),
                    ),
                  );
                }
              }

              const items: MenuGroup['items'] = [...pages];
              if (tresorDecl.length) {
                items.push({ id: 'sep-pages-tresor', label: '', separator: true });
                items.push(...tresorDecl);
              }
              if (matricesRappels.length) {
                items.push({ id: 'sep-pages-misc', label: '', separator: true });
                items.push(...matricesRappels);
              }
              if (printSub.length) {
                items.push({ id: 'sep-to-print', label: '', separator: true });
                items.push({
                  id: 'print-sub',
                  label: t('menu.printSub'),
                  icon: Icons.print,
                  submenu: printSub,
                });
              }
              if (exportSub.length) {
                items.push({
                  id: 'export-sub',
                  label: t('menu.exportSub'),
                  icon: Icons.export,
                  submenu: exportSub,
                });
              }
              items.push({ id: 'sep-guide', label: '', separator: true });
              items.push({
                id: 'payroll-guide',
                label: 'دليل حساب الراتب',
                icon: Icons.help,
                onClick: () => goPage('payroll-guide'),
              });
              return items;
            })(),
          } satisfies MenuGroup,
        ]
      : []),
    ...(canAccess('references')
      ? [
          {
            id: 'refs',
            label: t('menu.references'),
            icon: Icons.references,
            items: [
              {
                id: 'open',
                label: t('menu.openReferences'),
                icon: Icons.references,
                onClick: () => goPage('references'),
              },
              { id: 'sep-tabs', label: '', separator: true },
              {
                id: 'tab-point',
                label: t('references.tabPoint'),
                icon: Icons.pointValue,
                onClick: () => go({ page: 'references', refTab: 'point', refNonce: Date.now() }),
              },
              {
                id: 'tab-categories',
                label: t('references.tabCategories'),
                icon: Icons.categories,
                onClick: () =>
                  go({ page: 'references', refTab: 'categories', refNonce: Date.now() }),
              },
              {
                id: 'tab-grades',
                label: t('references.tabGrades'),
                icon: Icons.grades,
                onClick: () => go({ page: 'references', refTab: 'grades', refNonce: Date.now() }),
              },
              {
                id: 'tab-services',
                label: t('references.tabServices'),
                icon: Icons.services,
                onClick: () => go({ page: 'references', refTab: 'services', refNonce: Date.now() }),
              },
              {
                id: 'tab-banks',
                label: t('references.tabBanks'),
                icon: Icons.banks,
                onClick: () => go({ page: 'references', refTab: 'banks', refNonce: Date.now() }),
              },
              {
                id: 'tab-posts',
                label: t('references.tabPosts'),
                icon: Icons.posts,
                onClick: () => go({ page: 'references', refTab: 'posts', refNonce: Date.now() }),
              },
              {
                id: 'tab-ps',
                label: t('references.tabPs'),
                icon: Icons.posteSup,
                onClick: () => go({ page: 'references', refTab: 'ps', refNonce: Date.now() }),
              },
              ...(isAdmin
                ? [
                    { id: 'sep-add', label: '', separator: true as const },
                    {
                      id: 'add-point',
                      label: t('references.newPoint'),
                      icon: Icons.add,
                      onClick: () =>
                        go({
                          page: 'references',
                          refTab: 'point',
                          refAction: 'new',
                          refNonce: Date.now(),
                        }),
                    },
                    {
                      id: 'add-grade',
                      label: t('references.newGrade'),
                      icon: Icons.add,
                      onClick: () =>
                        go({
                          page: 'references',
                          refTab: 'grades',
                          refAction: 'new',
                          refNonce: Date.now(),
                        }),
                    },
                    {
                      id: 'add-service',
                      label: t('references.newService'),
                      icon: Icons.add,
                      onClick: () =>
                        go({
                          page: 'references',
                          refTab: 'services',
                          refAction: 'new',
                          refNonce: Date.now(),
                        }),
                    },
                    {
                      id: 'add-bank',
                      label: t('references.newBank'),
                      icon: Icons.add,
                      onClick: () =>
                        go({
                          page: 'references',
                          refTab: 'banks',
                          refAction: 'new',
                          refNonce: Date.now(),
                        }),
                    },
                    {
                      id: 'add-post',
                      label: t('references.newPost'),
                      icon: Icons.add,
                      onClick: () =>
                        go({
                          page: 'references',
                          refTab: 'posts',
                          refAction: 'new',
                          refNonce: Date.now(),
                        }),
                    },
                    {
                      id: 'add-ps',
                      label: t('references.newPs'),
                      icon: Icons.add,
                      onClick: () =>
                        go({
                          page: 'references',
                          refTab: 'ps',
                          refAction: 'new',
                          refNonce: Date.now(),
                        }),
                    },
                    {
                      id: 'add-category',
                      label: t('references.newCategory'),
                      icon: Icons.add,
                      onClick: () =>
                        go({
                          page: 'references',
                          refTab: 'categories',
                          refAction: 'new',
                          refNonce: Date.now(),
                        }),
                    },
                  ]
                : []),
            ],
          } satisfies MenuGroup,
        ]
      : []),
    ...(canAccess('reports') && showInNav('reports')
      ? [
          {
            id: 'reports',
            label: t('menu.reports'),
            icon: Icons.reports,
            items: [
              {
                id: 'open',
                label: t('menu.openReports'),
                icon: Icons.reports,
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
            icon: Icons.admin,
            items: [
              {
                id: 'users',
                label: t('menu.appLogins'),
                icon: Icons.users,
                onClick: () => goPage('admin-users'),
              },
              {
                id: 'settings',
                label: t('menu.deploySettings'),
                icon: Icons.network,
                onClick: () => goPage('admin-settings'),
              },
              {
                id: 'backup',
                label: t('menu.backupSecurity'),
                icon: Icons.backup,
                onClick: () => goPage('admin-backup'),
              },
              {
                id: 'restore',
                label: t('menu.restoreDatabase'),
                icon: Icons.restore,
                onClick: () => goPage('admin-restore'),
              },
              {
                id: 'org',
                label: t('menu.orgHeader'),
                icon: Icons.org,
                onClick: () => goPage('admin-org'),
              },
              {
                id: 'payroll-params',
                label: t('admin.payrollParamsNav'),
                icon: Icons.payroll,
                onClick: () => goPage('admin-payroll-params'),
              },
              ...(showAdvanced
                ? [
                    {
                      id: 'legacy',
                      label: t('menu.legacyPull'),
                      icon: Icons.legacy,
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
                      icon: Icons.security,
                      onClick: () => goPage('admin-settings'),
                    },
                  ]
                : []),
            ],
          } satisfies MenuGroup,
        ]
      : []),
    ...(canAccess('admin-backup') && !isAdmin
      ? [
          {
            id: 'backup',
            label: t('menu.backupSecurity'),
            icon: Icons.backup,
            items: [],
            onClick: () => goPage('admin-backup'),
          } satisfies MenuGroup,
        ]
      : []),
    ...(canAccess('admin-restore') && !isAdmin && deployMode === 'standalone'
      ? [
          {
            id: 'restore',
            label: t('menu.restoreDatabase'),
            icon: Icons.restore,
            items: [],
            onClick: () => goPage('admin-restore'),
          } satisfies MenuGroup,
        ]
      : []),
    ...(isHelpMenuVisible()
      ? [
          {
            id: 'help',
            label: t('menu.help'),
            icon: Icons.help,
            items: [
              {
                id: 'about',
                label: t('menu.about'),
                icon: Icons.about,
                onClick: () => setAboutOpen(true),
              },
            ],
          },
        ]
      : []),
    {
      id: 'printer-prefs',
      label: lang === 'fr' ? 'Imprimantes' : 'الطابعات',
      icon: Icons.print,
      items: [],
      onClick: () => setPrintersOpen(true),
    } satisfies MenuGroup,
    ...(import.meta.env.DEV || isHiddenSuper || isAdmin
      ? [
          {
            id: 'dev-options',
            label: lang === 'fr' ? 'Options Dev' : 'خيارات المطور',
            icon: Icons.test,
            items: [],
            onClick: () => setDevOptionsOpen(true),
          } satisfies MenuGroup,
        ]
      : []),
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
        trailing={
          <div className="flex items-center gap-1">
            <select
              aria-label={t('menu.view')}
              value={lang}
              onChange={(e) => void switchLang(e.target.value as AppLanguage)}
              className="h-6 cursor-pointer rounded-sm border border-white/45 bg-transparent px-1.5 text-[13px] font-semibold text-white outline-none hover:border-white hover:bg-white/15"
            >
              <option value="ar" className="text-ink">
                {t('menu.langAr')}
              </option>
              <option value="fr" className="text-ink">
                {t('menu.langFr')}
              </option>
            </select>
            <Button
              variant="ghost"
              className={titlebarChip(false)}
              title={t('auth.lock')}
              icon={Icons.lock}
              onClick={lock}
            >
              {t('auth.lock')}
            </Button>
            <Button
              variant="ghost"
              className={titlebarChip(false)}
              title={t('menu.logout')}
              icon={Icons.logout}
              onClick={logout}
            >
              {t('menu.logout')}
            </Button>
          </div>
        }
      />
      <MenuBar menus={menus} />
      <main className="min-h-0 min-w-0 flex-1 overflow-hidden bg-desk">{children}</main>
      <footer className="flex h-status shrink-0 items-center gap-3 border-t border-strong bg-statusbar px-2 text-[12px] text-ink-secondary">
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
            className="border-0 bg-transparent p-0 text-[12px] font-semibold text-danger underline-offset-2 hover:underline"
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
          <Button icon={Icons.ok} variant="primary" onClick={() => setAboutOpen(false)}>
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
            <Button icon={Icons.references} variant="secondary" onClick={() => openAccountantGuide('ar')}>
              {t('about.guideAr')}
            </Button>
            <Button icon={Icons.references} variant="secondary" onClick={() => openAccountantGuide('fr')}>
              {t('about.guideFr')}
            </Button>
          </div>
        </div>
      </Dialog>
      <Dialog
        open={printersOpen}
        title={t('admin.printerPrefsTitle')}
        onClose={() => setPrintersOpen(false)}
        wide
      >
        <PrinterPrefsPanel embedded />
      </Dialog>
      <DevOptionsDialog
        open={devOptionsOpen}
        onClose={() => setDevOptionsOpen(false)}
      />
    </div>
  );
}
