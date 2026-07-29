import { createContext } from 'react';
import type { ReportDialogValues } from '../../components/ui/ReportOptionsDialog';
import type { PAYROLL_REPORTS, PayrollReportKind } from './payrollReports';
import type { RENDEMENT_REPORTS, RendementReportKind } from './rendementReports';
import type { PERSONNEL_REPORTS, PersonnelReportKind } from '../personnel/personnelReports';

export interface OpenPayrollReportOpts {
  initial?: Partial<ReportDialogValues>;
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
