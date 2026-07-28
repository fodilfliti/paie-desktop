import { useTranslation } from 'react-i18next';
import { PageFrame } from '../../components/ui';
import { useAuth } from '../auth/types';
import { REPORT_CATALOG } from './catalog';

export { REPORT_CATALOG } from './catalog';
export type { ReportItem } from './catalog';

export function ReportsPage() {
  const { t, i18n } = useTranslation();
  const { go } = useAuth();
  const groups = [...new Set(REPORT_CATALOG.map((r) => r.group))];
  const ar = i18n.language === 'ar';
  return (
    <PageFrame title={t('reports.title')} subtitle={t('reports.subtitle')}>
      <div className="min-h-0 flex-1 overflow-auto rounded-sm border border-strong bg-desk-raised text-xs shadow-sm">
        {groups.map((g) => (
          <section key={g} className="border-b border-desk">
            <h2 className="sticky top-0 z-10 border-b border-desk bg-grid-header px-2 py-1 font-semibold text-grid-header">
              {g === 'payroll'
                ? t('reports.groupPayroll')
                : g === 'hr'
                  ? t('reports.groupHr')
                  : g === 'refs'
                    ? t('reports.groupRefs')
                    : g}
            </h2>
            <table className="w-full border-collapse">
              <tbody>
                {REPORT_CATALOG.filter((r) => r.group === g).map((r) => (
                  <tr key={r.id} className="border-b border-desk desk-row hover:bg-row-hover">
                    <td className="px-2 py-0.5 text-ink">
                      {ar ? r.name_ar : r.name_fr}
                      <div className="text-[10px] text-ink-muted">{r.legacyFr3}</div>
                    </td>
                    <td className="w-36 px-2 text-end text-ink-muted">
                      {r.status === 'ready' ? (
                        <button
                          type="button"
                          className="text-navy underline hover:no-underline"
                          onClick={() => go({ page: 'payroll' })}
                          title={t('reports.readyFromSlip')}
                        >
                          {t('reports.readyFromSlip')}
                        </button>
                      ) : (
                        t('reports.soon')
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
    </PageFrame>
  );
}
