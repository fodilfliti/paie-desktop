import { useTranslation } from 'react-i18next';
import { PageFrame } from '../../components/ui';
import { useAuth, type AppPage } from '../auth/types';
import { showInNav } from '../../config/navVisibility';
import { usePayrollReport } from '../payroll/PayrollReportProvider';
import { isDossierOnlyPayrollReport, type PayrollReportKind } from '../payroll/payrollReports';
import type { PersonnelReportKind } from '../personnel/personnelReports';
import { REPORT_CATALOG } from './catalog';

export { REPORT_CATALOG } from './catalog';
export type { ReportItem } from './catalog';

const CATALOG_TO_KIND: Partial<Record<string, PayrollReportKind>> = {
  paie_mensuelle: 'print-bulletin',
  paie_all: 'print-bulletin-all',
  paie_global: 'print-paie-global',
  paie_tresor: 'print-paie-list',
  cnas: 'print-cnas',
  mandat: 'print-mandat',
  decompte_adm: 'print-decompte',
  decompte_tec: 'print-decompte',
  decompte_cont: 'print-decompte',
  payslip: 'print-bulletin',
  bank_list: 'print-compte-emp',
  af: 'print-allocation',
  prelev: 'print-prelevements',
};

const CATALOG_TO_PERSONNEL: Partial<Record<string, PersonnelReportKind>> = {
  attestation: 'print-attestation',
  experience: 'print-experience',
  list_tit: 'print-list-tit',
  list_cont: 'print-list-cont',
  employe: 'print-fiche-employe',
  absence: 'print-list-absence',
  conge: 'print-conge',
  maladie: 'print-liste-maladie',
  retraite: 'print-liste-retraite',
  service: 'print-list-service',
  grade: 'print-list-grade',
  ps: 'print-list-ps',
};

/** Catalog rows that belong to a nav-hidden page (see config/navVisibility.ts). */
const CATALOG_PAGE: Partial<Record<string, AppPage>> = {
  mandat_pri: 'payroll-rendement',
  rendement: 'payroll-rendement',
  settlement_affs: 'payroll-decomptes',
  settlement_affs_cheque: 'payroll-decomptes',
  settlement_affs_bancaire: 'payroll-decomptes',
  settlement_0711nv: 'payroll-decomptes',
  settlement_0711nvv: 'payroll-decomptes',
};

function catalogVisible(id: string): boolean {
  const page = CATALOG_PAGE[id];
  if (page && !showInNav(page)) return false;
  const kind = CATALOG_TO_KIND[id];
  if (kind && isDossierOnlyPayrollReport(kind)) return false;
  return true;
}

export function ReportsPage() {
  const { t, i18n } = useTranslation();
  const { go, canAccess, hasRole } = useAuth();
  const { openPayrollReport, openRendementReport, openPersonnelReport } =
    usePayrollReport();
  const catalog = REPORT_CATALOG.filter(
    (r) => catalogVisible(r.id) && !(hasRole('accountant') && r.group === 'hr'),
  );
  const groups = [...new Set(catalog.map((r) => r.group))];
  const ar = i18n.language === 'ar';

  function openCatalog(id: string) {
    if (id === 'mandat_pri') {
      openRendementReport('print-mandat-pri');
      return;
    }
    if (id === 'rendement') {
      openRendementReport('print-rendement-list');
      return;
    }
    if (
      id === 'settlement_affs' ||
      id === 'settlement_affs_cheque' ||
      id === 'settlement_affs_bancaire' ||
      id === 'settlement_0711nv' ||
      id === 'settlement_0711nvv'
    ) {
      if (canAccess('payroll-decomptes')) go({ page: 'payroll-decomptes' });
      else if (canAccess('payroll')) go({ page: 'payroll' });
      return;
    }
    const personnelKind = CATALOG_TO_PERSONNEL[id];
    if (personnelKind) {
      openPersonnelReport(personnelKind);
      return;
    }
    const kind = CATALOG_TO_KIND[id];
    if (kind) {
      openPayrollReport(kind);
      return;
    }
    if (canAccess('payroll')) go({ page: 'payroll' });
  }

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
                {catalog.filter((r) => r.group === g).map((r) => (
                  <tr key={r.id} className="border-b border-desk desk-row hover:bg-row-hover">
                    <td className="px-2 py-0.5 text-ink">
                      {ar ? r.name_ar : r.name_fr}
                      {i18n.exists(`reports.hint_${r.id}`) ? (
                        <div className="mt-0.5 text-[12px] font-normal text-ink-muted">
                          {t(`reports.hint_${r.id}`)}
                        </div>
                      ) : null}
                    </td>
                    <td className="w-36 px-2 text-end text-ink-muted">
                      {r.status === 'ready' ? (
                        <button
                          type="button"
                          className="text-navy underline hover:no-underline"
                          onClick={() => openCatalog(r.id)}
                          title={t('payroll.runReport')}
                        >
                          {t('payroll.runReport')}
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
