import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui';
import { useAuth } from '../auth/types';
import { usePayrollReport } from '../payroll/PayrollReportProvider';
import type { PersonnelHomeStats } from './homeStats';

function KpiRow({ label, value }: { label: string; value: string | number }) {
  return (
    <tr className="border-b border-desk">
      <td className="px-2 py-1 text-admin-500">{label}</td>
      <td className="px-2 py-1 font-medium">{value}</td>
    </tr>
  );
}

export function PersonnelHomePanel({ stats }: { stats: PersonnelHomeStats }) {
  const { t } = useTranslation();
  const { go } = useAuth();
  const { openPersonnelReport } = usePayrollReport();

  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold text-navy">{t('home.panelPersonnel')}</h2>
      <table className="w-full border-collapse border border-desk bg-desk-raised text-xs">
        <tbody>
          <KpiRow label={t('home.activeWorkers')} value={stats.activeWorkers} />
          <KpiRow label={t('home.createdLast30d')} value={stats.createdLast30d} />
          <KpiRow label={t('home.absencesMonth')} value={stats.absencesThisMonth} />
          <KpiRow label={t('home.openLeaves')} value={stats.openLeaves} />
          <KpiRow label={t('home.openSick')} value={stats.openSickLeaves} />
        </tbody>
      </table>
      <div className="flex flex-wrap gap-1.5">
        <Button variant="secondary" onClick={() => go({ page: 'personnel' })}>
          {t('home.workers')}
        </Button>
        <Button
          variant="ghost"
          onClick={() => openPersonnelReport('print-list-tit')}
        >
          {t('home.hrPrints')}
        </Button>
      </div>
    </section>
  );
}
