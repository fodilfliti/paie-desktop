import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui';
import { useAuth } from '../auth/types';
import type { AccountantHomeStats } from './homeStats';

function KpiRow({ label, value }: { label: string; value: string | number }) {
  return (
    <tr className="border-b border-desk">
      <td className="px-2 py-1 text-admin-500">{label}</td>
      <td className="px-2 py-1 font-medium">{value}</td>
    </tr>
  );
}

export function AccountantHomePanel({ stats }: { stats: AccountantHomeStats }) {
  const { t } = useTranslation();
  const { go } = useAuth();

  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold text-navy">{t('home.panelAccountant')}</h2>
      <table className="w-full border-collapse border border-desk bg-desk-raised text-xs">
        <tbody>
          <KpiRow label={t('home.activeWorkers')} value={stats.activeWorkers} />
          <KpiRow label={t('home.runsOpen')} value={stats.runsOpen} />
          <KpiRow label={t('home.runsClosed')} value={stats.runsClosed} />
          <KpiRow
            label={t('home.payslipsMonth', {
              year: stats.currentYear,
              month: stats.currentMonth,
            })}
            value={stats.payslipsThisMonth}
          />
          <KpiRow label={t('home.payslipsMissing')} value={stats.missingPayslips} />
          <KpiRow label={t('home.rendementOpen')} value={stats.rendementOpen} />
          <KpiRow
            label={t('home.personnelEditFlag')}
            value={
              stats.accountantCanEditPersonnel ? t('common.on') : t('common.off')
            }
          />
        </tbody>
      </table>
      <div className="flex flex-wrap gap-1.5">
        <Button variant="secondary" onClick={() => go({ page: 'payroll' })}>
          {t('home.payroll')}
        </Button>
        <Button variant="ghost" onClick={() => go({ page: 'payroll-rendement' })}>
          {t('home.rendement')}
        </Button>
        <Button variant="ghost" onClick={() => go({ page: 'payroll-decomptes' })}>
          {t('home.decomptes')}
        </Button>
        <Button variant="ghost" onClick={() => go({ page: 'reports' })}>
          {t('home.export')}
        </Button>
      </div>
    </section>
  );
}
