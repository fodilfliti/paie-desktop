import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { POINT_VALUE_DA, calculatePayslipReference } from '@paie/shared';
import { Button, PageFrame } from '../../components/ui';
import { getDbBackend, queryAll, type DbBackend } from '../../db/client';
import { useAuth } from '../auth/types';

export function HomePage() {
  const { t } = useTranslation();
  const { user, go, hasRole } = useAuth();
  const [backend, setBackend] = useState<DbBackend | null>(null);
  const [workers, setWorkers] = useState(0);
  const [runs, setRuns] = useState(0);
  const [point, setPoint] = useState(POINT_VALUE_DA);

  useEffect(() => {
    void (async () => {
      setBackend(getDbBackend());
      const w = await queryAll<{ n: number }>('SELECT COUNT(*) AS n FROM employees WHERE is_deleted=0');
      setWorkers(Number(w[0]?.n ?? 0));
      const r = await queryAll<{ n: number }>('SELECT COUNT(*) AS n FROM payroll_runs WHERE is_deleted=0');
      setRuns(Number(r[0]?.n ?? 0));
      const p = await queryAll<{ value_da: number }>(
        'SELECT value_da FROM ref_point_value WHERE is_deleted=0 ORDER BY effective_from DESC LIMIT 1',
      );
      if (p[0]) setPoint(Number(p[0].value_da));
    })();
  }, []);

  const demo = calculatePayslipReference({
    pointCategorie: 498,
    pointEchelon: 25,
    categoryNo: 11,
    filiere: 'administratif',
    childrenCount: 2,
    childrenOver10: 1,
    married: true,
    spouseUnemployed: true,
  });

  return (
    <PageFrame
      title={t('home.title')}
      subtitle={t('home.welcome', { name: user?.displayName ?? '' })}
    >
      <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="primary" onClick={() => go({ page: 'personnel' })}>
            {t('home.workers')} ({workers})
          </Button>
          {hasRole('accountant', 'admin') && (
            <Button variant="secondary" onClick={() => go({ page: 'payroll' })}>
              {t('home.payroll')} ({runs})
            </Button>
          )}
          {hasRole('admin', 'accountant') && (
            <Button variant="ghost" onClick={() => go({ page: 'references' })}>
              {t('home.references')} · {point} {t('home.currencyDa')}
            </Button>
          )}
          {hasRole('admin') && (
            <Button variant="ghost" onClick={() => go({ page: 'admin' })}>
              {t('home.admin')}
            </Button>
          )}
        </div>
        <table className="w-full border-collapse border border-desk bg-desk-raised text-xs">
          <tbody>
            <tr className="border-b border-desk">
              <td className="px-2 py-1 text-admin-500">{t('home.backend')}</td>
              <td className="px-2 py-1 font-medium">{backend}</td>
            </tr>
            <tr className="border-b border-desk">
              <td className="px-2 py-1 text-admin-500">{t('home.roles')}</td>
              <td className="px-2 py-1 font-medium">
                {(user?.roles ?? [])
                  .map((r) =>
                    r === 'admin'
                      ? t('home.roleAdmin')
                      : r === 'accountant'
                        ? t('home.roleAccountant')
                        : t('home.rolePersonnel'),
                  )
                  .join(', ')}
              </td>
            </tr>
            <tr className="border-b border-desk">
              <td className="px-2 py-1 text-admin-500">{t('home.engineNet')}</td>
              <td className="px-2 py-1 font-mono">{demo.net.toFixed(2)}</td>
            </tr>
            <tr>
              <td className="px-2 py-1 text-admin-500">{t('home.irg')}</td>
              <td className="px-2 py-1 font-mono">{demo.irg.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </PageFrame>
  );
}
