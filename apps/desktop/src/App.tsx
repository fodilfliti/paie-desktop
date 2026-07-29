import type { ReactNode } from 'react';
import { AuthProvider } from './features/auth/AuthProvider';
import { LockOverlay, LoginPage } from './features/auth/LoginPage';
import { useAuth } from './features/auth/types';
import { AppShell } from './features/shell/AppShell';
import { FlashProvider } from './components/ui';
import { HomePage } from './features/home/HomePage';
import { PersonnelDetailPage, PersonnelListPage } from './features/personnel/PersonnelPages';
import { PayrollPage, PayslipDetailPage } from './features/payroll/PayrollPages';
import { PayrollReportProvider } from './features/payroll/PayrollReportProvider';
import { DecomptesPage } from './features/payroll/DecomptesPage';
import { RendementPage } from './features/payroll/RendementPage';
import { ReferencesPage } from './features/references/ReferencesPage';
import { ReportsPage } from './features/reports/ReportsPage';
import {
  AdminHomePage,
  AdminSettingsPage,
  AdminUsersPage,
} from './features/admin/AdminPages';

function Router() {
  const { user, locked, nav } = useAuth();

  if (!user) return <LoginPage />;

  let page: ReactNode;
  switch (nav.page) {
    case 'personnel':
      page = <PersonnelListPage />;
      break;
    case 'personnel-detail':
      page = <PersonnelDetailPage />;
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
    case 'home':
    default:
      page = <HomePage />;
  }

  return (
    <>
      <AppShell>{page}</AppShell>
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
            <Router />
          </PayrollReportProvider>
        </FlashProvider>
      </AuthProvider>
    </div>
  );
}