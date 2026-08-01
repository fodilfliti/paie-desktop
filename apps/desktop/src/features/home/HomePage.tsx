import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, PageFrame } from '../../components/ui';
import { useAuth } from '../auth/types';
import {
  loadAccountantCanEditPersonnel,
  useAccountantPersonnelEditFlag,
} from '../auth/personnelEditAccess';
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

export function HomePage() {
  const { t } = useTranslation();
  const { user, go, hasRole } = useAuth();
  const acctFlag = useAccountantPersonnelEditFlag();
  const [shared, setShared] = useState<SharedHomeStats | null>(null);
  const [adminStats, setAdminStats] = useState<AdminHomeStats | null>(null);
  const [acctStats, setAcctStats] = useState<AccountantHomeStats | null>(null);
  const [hrStats, setHrStats] = useState<PersonnelHomeStats | null>(null);

  const showAdmin = hasRole('admin');
  const showAcct = hasRole('accountant');
  const showHr = hasRole('personnel');

  useEffect(() => {
    void (async () => {
      setShared(await loadSharedHomeStats());
      const flag = await loadAccountantCanEditPersonnel();
      if (showAdmin) setAdminStats(await loadAdminHomeStats());
      if (showAcct) setAcctStats(await loadAccountantHomeStats(flag));
      if (showHr) setHrStats(await loadPersonnelHomeStats());
    })();
  }, [showAdmin, showAcct, showHr, acctFlag]);

  return (
    <PageFrame
      title={t('home.title')}
      subtitle={t('home.welcome', { name: user?.displayName ?? '' })}
    >
      <div className="min-h-0 flex-1 space-y-4 overflow-auto p-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="primary" onClick={() => go({ page: 'personnel' })}>
            {t('home.workers')}
            {shared ? ` (${shared.activeWorkers})` : ''}
          </Button>
          {hasRole('accountant', 'admin') && (
            <Button variant="secondary" onClick={() => go({ page: 'payroll' })}>
              {t('home.payroll')}
            </Button>
          )}
          {hasRole('admin', 'accountant') && (
            <Button variant="ghost" onClick={() => go({ page: 'references' })}>
              {t('home.references')}
              {shared?.pointValue != null
                ? ` · ${shared.pointValue} ${t('home.currencyDa')}`
                : ''}
            </Button>
          )}
          {hasRole('admin') && (
            <Button variant="ghost" onClick={() => go({ page: 'admin' })}>
              {t('home.admin')}
            </Button>
          )}
        </div>

        {showAdmin && adminStats ? <AdminHomePanel stats={adminStats} /> : null}
        {showAcct && acctStats ? <AccountantHomePanel stats={acctStats} /> : null}
        {showHr && hrStats ? <PersonnelHomePanel stats={hrStats} /> : null}
      </div>
    </PageFrame>
  );
}
