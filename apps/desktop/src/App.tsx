import { useEffect, type ReactNode } from 'react';
import { AuthProvider } from './features/auth/AuthProvider';
import { LockOverlay, LoginPage } from './features/auth/LoginPage';
import { useAuth } from './features/auth/types';
import { AppShell } from './features/shell/AppShell';
import { FlashProvider, PageErrorBoundary } from './components/ui';
import { HomePage } from './features/home/HomePage';
import { PersonnelListPage } from './features/personnel/PersonnelPages';
import { PayrollPage, PayslipDetailPage } from './features/payroll/PayrollPages';
import { PayrollReportProvider } from './features/payroll/PayrollReportProvider';
import { DecomptesPage } from './features/payroll/DecomptesPage';
import { RendementPage } from './features/payroll/RendementPage';
import { TresorDossierPage } from './features/payroll/TresorDossierPage';
import { DeclarationsPage } from './features/payroll/DeclarationsPage';
import { EtatsMatricesPage } from './features/payroll/EtatsMatricesPage';
import { RappelsPage } from './features/payroll/RappelsPage';
import { PendingPayChangesPage } from './features/payroll/PendingPayChangesPage';
import { ReferencesPage } from './features/references/ReferencesPage';
import { ReportsPage } from './features/reports/ReportsPage';
import {
  AdminHomePage,
  AdminSettingsPage,
  AdminUsersPage,
} from './features/admin/AdminPages';
import { AdminBackupPage } from './features/admin/AdminBackupPage';
import { AdminRestorePage } from './features/admin/AdminRestorePage';
import { AutoBackupHost } from './features/admin/AutoBackupHost';
import { AdminOrgPage } from './features/admin/AdminOrgPage';
import { AdminPayrollParamsPage } from './features/admin/AdminPayrollParamsPage';
import { PayrollGuidePage } from './features/payroll/PayrollGuidePage';
import { loadPayrollConfigIntoMemory } from './features/payroll/payrollConfigStore';
import { AccessGateHost } from './features/access';
import { useDevOptions } from './config/devOptions';

function Router() {
  useDevOptions();
  useEffect(() => {
    void loadPayrollConfigIntoMemory();
  }, []);
  const { user, locked, nav, go, canAccess } = useAuth();

  useEffect(() => {
    if (user && !canAccess(nav.page)) {
      go({ page: 'home' });
    }
  }, [user, nav.page, canAccess, go]);

  useEffect(() => {
    if (user && nav.page === 'personnel-detail') {
      go({ page: 'personnel', workerId: nav.workerId });
    }
  }, [user, nav.page, nav.workerId, go]);

  if (!user) return <LoginPage />;

  let page: ReactNode;
  switch (nav.page) {
    case 'personnel':
      page = <PersonnelListPage />;
      break;
    case 'personnel-detail':
      page = <PersonnelListPage />;
      break;
    case 'payroll':
      page = <PayrollPage />;
      break;
    case 'payroll-slip':
      page = <PayslipDetailPage />;
      break;
    case 'payroll-rendement':
      page = <RendementPage />;
      break;
    case 'payroll-decomptes':
      page = <DecomptesPage />;
      break;
    case 'payroll-tresor':
      page = <TresorDossierPage />;
      break;
    case 'payroll-declarations':
      page = <DeclarationsPage />;
      break;
    case 'payroll-matrices':
      page = <EtatsMatricesPage />;
      break;
    case 'payroll-rappels':
      page = <RappelsPage />;
      break;
    case 'payroll-pending':
      page = <PendingPayChangesPage />;
      break;
    case 'references':
      page = <ReferencesPage />;
      break;
    case 'reports':
      page = <ReportsPage />;
      break;
    case 'admin':
      page = <AdminHomePage />;
      break;
    case 'admin-users':
      page = <AdminUsersPage />;
      break;
    case 'admin-settings':
      page = <AdminSettingsPage />;
      break;
    case 'admin-backup':
      page = <AdminBackupPage />;
      break;
    case 'admin-restore':
      page = <AdminRestorePage />;
      break;
    case 'admin-org':
      page = <AdminOrgPage />;
      break;
    case 'admin-payroll-params':
      page = <AdminPayrollParamsPage />;
      break;
    case 'payroll-guide':
      page = <PayrollGuidePage />;
      break;
    case 'home':
    default:
      page = <HomePage />;
  }

  return (
    <>
      <AppShell>
        <PageErrorBoundary
          resetKey={nav.page}
          onReset={() => go({ page: 'home' })}
        >
          {page}
        </PageErrorBoundary>
      </AppShell>
      <AccessGateHost />
      {locked && <LockOverlay />}
    </>
  );
}

export default function App() {
  return (
    <div className="h-full">
      <AuthProvider>
        <FlashProvider>
          <PayrollReportProvider>
            <AutoBackupHost />
            <Router />
          </PayrollReportProvider>
        </FlashProvider>
      </AuthProvider>
    </div>
  );
}
