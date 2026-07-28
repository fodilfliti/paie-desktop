import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import logoUrl from '../../assets/ojordesk-logo.svg';
import { desktopBootstrap } from '../../config/env';
import { getDbBackend, type DbBackend } from '../../db/client';
import { setAppLanguage, type AppLanguage } from '../../locales/i18n';
import { AppTitleBar, MenuBar, type MenuGroup } from '../../components/ui/MenuBar';
import { Button, Dialog } from '../../components/ui';
import { useAuth, type AppPage } from '../auth/types';

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { user, go, logout, hasRole, lock, canAccess } = useAuth();
  const [backend, setBackend] = useState<DbBackend | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);

  useEffect(() => {
    setBackend(getDbBackend());
  }, []);

  async function switchLang(lang: AppLanguage) {
    await setAppLanguage(lang);
  }

  function goPage(page: AppPage) {
    if (!canAccess(page)) return;
    go({ page });
  }

  const menus: MenuGroup[] = [
    {
      id: 'file',
      label: t('menu.file'),
      items: [
        { id: 'home', label: t('menu.home'), onClick: () => goPage('home') },
        { id: 'sep1', label: '', separator: true },
        { id: 'lock', label: t('menu.lockSession'), onClick: lock },
        { id: 'logout', label: t('menu.logout'), onClick: logout },
      ],
    },
    {
      id: 'personnel',
      label: t('menu.personnel'),
      items: [
        {
          id: 'list',
          label: t('menu.openWorkers'),
          disabled: !canAccess('personnel'),
          onClick: () => goPage('personnel'),
        },
        {
          id: 'new',
          label: t('menu.newWorker'),
          disabled: !hasRole('admin', 'personnel'),
          onClick: () => goPage('personnel'),
        },
      ],
    },
    {
      id: 'payroll',
      label: t('menu.payroll'),
      items: [
        {
          id: 'month',
          label: t('menu.openPayroll'),
          disabled: !canAccess('payroll'),
          onClick: () => goPage('payroll'),
        },
        {
          id: 'rendement',
          label: t('menu.openRendement'),
          disabled: !canAccess('payroll-rendement'),
          onClick: () => goPage('payroll-rendement'),
        },
      ],
    },
    {
      id: 'refs',
      label: t('menu.references'),
      items: [
        {
          id: 'open',
          label: t('menu.openReferences'),
          disabled: !canAccess('references'),
          onClick: () => goPage('references'),
        },
      ],
    },
    {
      id: 'reports',
      label: t('menu.reports'),
      items: [
        {
          id: 'open',
          label: t('menu.openReports'),
          hint: t('common.soon'),
          disabled: !canAccess('reports'),
          onClick: () => goPage('reports'),
        },
      ],
    },
    ...(hasRole('admin')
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
                id: 'legacy',
                label: t('menu.legacyPull'),
                onClick: () => goPage('admin'),
              },
            ],
          } satisfies MenuGroup,
        ]
      : []),
    {
      id: 'view',
      label: t('menu.view'),
      items: [
        { id: 'ar', label: t('menu.langAr'), onClick: () => void switchLang('ar') },
        { id: 'fr', label: t('menu.langFr'), onClick: () => void switchLang('fr') },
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
              className="!h-6 !border-white/30 !px-1.5 !text-white hover:!bg-white/15 hover:!text-white"
              onClick={() => void switchLang('ar')}
            >
              ع
            </Button>
            <Button
              variant="ghost"
              className="!h-6 !border-white/30 !px-1.5 !text-white hover:!bg-white/15 hover:!text-white"
              onClick={() => void switchLang('fr')}
            >
              FR
            </Button>
            <Button
              variant="ghost"
              className="!h-6 !border-white/30 !px-1.5 !text-white hover:!bg-white/15 hover:!text-white"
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
          {t('shell.statusDb')}: <strong className="text-ink">{backend ?? '…'}</strong>
        </span>
        <span>
          {t('shell.statusMode')}:{' '}
          <strong className="text-ink">{desktopBootstrap.deployMode}</strong>
        </span>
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
      </Dialog>
    </div>
  );
}
