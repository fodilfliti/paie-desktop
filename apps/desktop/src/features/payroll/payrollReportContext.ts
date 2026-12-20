import { createContext, useContext } from 'react';
import type { ReportDialogValues } from '../../components/ui/ReportOptionsDialog';
import { PAYROLL_REPORTS, type PayrollReportKind } from './payrollReports';
import { RENDEMENT_REPORTS, type RendementReportKind } from './rendementReports';
import { PERSONNEL_REPORTS, type PersonnelReportKind } from '../personnel/personnelReports';

export interface OpenPayrollReportOpts {
  initial?: Partial<ReportDialogValues>;
  /** Worker is fixed by the caller (sidebar / worker file): show name only, no picker. */
  lockWorker?: boolean;
}

export interface PayrollReportApi {
  openPayrollReport: (kind: PayrollReportKind, opts?: OpenPayrollReportOpts) => void;
  openRendementReport: (kind: RendementReportKind, opts?: OpenPayrollReportOpts) => void;
  openPersonnelReport: (kind: PersonnelReportKind, opts?: OpenPayrollReportOpts) => void;
  /** Live Paie toolbar filters — MenuBar picks these up while on payroll page. */
  setPayrollPagePrefill: (prefill: Partial<ReportDialogValues> | null) => void;
  /** Live Rendement toolbar filters — MenuBar while on rendement page. */
  setRendementPagePrefill: (prefill: Partial<ReportDialogValues> | null) => void;
  /** Live Personnel detail worker — MenuBar while on worker file. */
  setPersonnelPagePrefill: (prefill: Partial<ReportDialogValues> | null) => void;
  reports: typeof PAYROLL_REPORTS;
  rendementReports: typeof RENDEMENT_REPORTS;
  personnelReports: typeof PERSONNEL_REPORTS;
}

/**
 * Stable context module (separate from provider impl) so Vite HMR of the provider
 * does not recreate the Context object and blank the shell with
 * "usePayrollReport requires PayrollReportProvider".
 */
export const PayrollReportContext = createContext<PayrollReportApi | null>(null);

const noopReportApi: PayrollReportApi = {
  openPayrollReport: () => {
    console.error('[OjorDesk] openPayrollReport: PayrollReportProvider missing (HMR?)');
  },
  openRendementReport: () => {
    console.error('[OjorDesk] openRendementReport: PayrollReportProvider missing (HMR?)');
  },
  openPersonnelReport: () => {
    console.error('[OjorDesk] openPersonnelReport: PayrollReportProvider missing (HMR?)');
  },
  setPayrollPagePrefill: () => {},
  setRendementPagePrefill: () => {},
  setPersonnelPagePrefill: () => {},
  reports: PAYROLL_REPORTS,
  rendementReports: RENDEMENT_REPORTS,
  personnelReports: PERSONNEL_REPORTS,
};

let warnedMissingProvider = false;

/**
 * Prefer this module over PayrollReportProvider for HMR stability.
 * Missing provider → no-op API (shell stays visible) instead of throw/blank.
 */
export function usePayrollReport(): PayrollReportApi {
  const ctx = useContext(PayrollReportContext);
  if (!ctx) {
    if (!warnedMissingProvider) {
      warnedMissingProvider = true;
      console.error(
        '[OjorDesk] usePayrollReport: PayrollReportProvider missing — using no-op API',
      );
    }
    return noopReportApi;
  }
  return ctx;
}
