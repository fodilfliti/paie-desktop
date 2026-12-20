import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  ReportOptionsDialog,
  type ReportDialogValues,
  type ReportRefOption,
  type ReportWorkerOption,
} from '../../components/ui/ReportOptionsDialog';
import { useFlash } from '../../components/ui/Snackbar';
import { DEFAULT_PRINT_LOCALE } from '../print/openDecomptePrint';
import {
  isPersonnelReportKind,
  PERSONNEL_REPORTS,
  personnelReportDef,
  type PersonnelReportKind,
} from '../personnel/personnelReports';
import {
  listPersonnelRefOptions,
  listPersonnelWorkers,
  runPersonnelReport,
} from '../personnel/runPersonnelReport';
import {
  PAYROLL_REPORTS,
  payrollReportDef,
  type PayrollReportKind,
} from './payrollReports';
import { listPayrollRuns, runPayrollReport } from './runPayrollReport';
import {
  isRendementReportKind,
  RENDEMENT_REPORTS,
  rendementReportDef,
  type RendementReportKind,
} from './rendementReports';
import { listRendementPeriods, runRendementReport } from './runRendementReport';
import {
  PayrollReportContext,
  type OpenPayrollReportOpts,
} from './payrollReportContext';

export type { OpenPayrollReportOpts, PayrollReportApi } from './payrollReportContext';
export { usePayrollReport } from './payrollReportContext';
export type AnyReportKind =
  | PayrollReportKind
  | RendementReportKind
  | PersonnelReportKind;

export function PayrollReportProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { flash } = useFlash();
  const [kind, setKind] = useState<AnyReportKind | null>(null);
  const [sessionId, setSessionId] = useState(0);
  const [initial, setInitial] = useState<Partial<ReportDialogValues>>({});
  const [runs, setRuns] = useState<
    { id: string; year: number; month: number; status: string }[]
  >([]);
  const [quarters, setQuarters] = useState<
    { id: string; year: number; quarter: number; status: string }[]
  >([]);
  const [workers, setWorkers] = useState<ReportWorkerOption[]>([]);
  const [services, setServices] = useState<ReportRefOption[]>([]);
  const [grades, setGrades] = useState<ReportRefOption[]>([]);
  const [postes, setPostes] = useState<ReportRefOption[]>([]);
  const [busy, setBusy] = useState(false);
  const [lockWorker, setLockWorker] = useState(false);

  const payrollPrefillRef = useRef<Partial<ReportDialogValues> | null>(null);
  const rendementPrefillRef = useRef<Partial<ReportDialogValues> | null>(null);
  const personnelPrefillRef = useRef<Partial<ReportDialogValues> | null>(null);

  const setPayrollPagePrefill = useCallback(
    (prefill: Partial<ReportDialogValues> | null) => {
      payrollPrefillRef.current = prefill;
    },
    [],
  );

  const setRendementPagePrefill = useCallback(
    (prefill: Partial<ReportDialogValues> | null) => {
      rendementPrefillRef.current = prefill;
    },
    [],
  );

  const setPersonnelPagePrefill = useCallback(
    (prefill: Partial<ReportDialogValues> | null) => {
      personnelPrefillRef.current = prefill;
    },
    [],
  );

  const openPayrollReport = useCallback(
    (next: PayrollReportKind, opts?: OpenPayrollReportOpts) => {
      setKind(next);
      setSessionId((n) => n + 1);
      setLockWorker(false);
      setInitial({
        ...payrollPrefillRef.current,
        ...opts?.initial,
        // Reports stay Arabic by default (ignore UI lang / sticky FR).
        locale: opts?.initial?.locale ?? DEFAULT_PRINT_LOCALE,
      });
      setQuarters([]);
      setWorkers([]);
      setServices([]);
      setGrades([]);
      setPostes([]);
      setRuns([]);
      void listPayrollRuns().then(setRuns);
    },
    [],
  );

  const openRendementReport = useCallback(
    (next: RendementReportKind, opts?: OpenPayrollReportOpts) => {
      setKind(next);
      setSessionId((n) => n + 1);
      setLockWorker(false);
      setInitial({
        ...rendementPrefillRef.current,
        ...opts?.initial,
        locale: opts?.initial?.locale ?? DEFAULT_PRINT_LOCALE,
      });
      setRuns([]);
      setWorkers([]);
      setServices([]);
      setGrades([]);
      setPostes([]);
      setQuarters([]);
      void listRendementPeriods().then(setQuarters);
    },
    [],
  );

  const openPersonnelReport = useCallback(
    (next: PersonnelReportKind, opts?: OpenPayrollReportOpts) => {
      setKind(next);
      setSessionId((n) => n + 1);
      setLockWorker(!!opts?.lockWorker && !!opts.initial?.workerId);
      const preferArchivedPicker =
        next === 'print-experience' || next === 'print-liste-retraite';
      const locale = opts?.initial?.locale ?? DEFAULT_PRINT_LOCALE;
      setInitial({
        year: new Date().getFullYear(),
        includeArchived: preferArchivedPicker,
        workforceFilter: preferArchivedPicker ? 'all' : 'active',
        ...personnelPrefillRef.current,
        ...opts?.initial,
        locale,
      });
      setRuns([]);
      setQuarters([]);
      setWorkers([]);
      setServices([]);
      setGrades([]);
      setPostes([]);
      const def = personnelReportDef(next);
      if (def.fields.includes('workerId')) {
        void listPersonnelWorkers(locale).then(setWorkers);
      }
      if (def.fields.includes('serviceId')) {
        void listPersonnelRefOptions('service', locale).then(setServices);
      }
      if (def.fields.includes('gradeId')) {
        void listPersonnelRefOptions('grade', locale).then(setGrades);
      }
      if (def.fields.includes('psId')) {
        void listPersonnelRefOptions('ps', locale).then(setPostes);
      }
    },
    [],
  );

  const api = useMemo(
    () => ({
      openPayrollReport,
      openRendementReport,
      openPersonnelReport,
      setPayrollPagePrefill,
      setRendementPagePrefill,
      setPersonnelPagePrefill,
      reports: PAYROLL_REPORTS,
      rendementReports: RENDEMENT_REPORTS,
      personnelReports: PERSONNEL_REPORTS,
    }),
    [
      openPayrollReport,
      openRendementReport,
      openPersonnelReport,
      setPayrollPagePrefill,
      setRendementPagePrefill,
      setPersonnelPagePrefill,
    ],
  );

  async function onConfirm(values: ReportDialogValues) {
    if (!kind) return;
    setBusy(true);
    try {
      const result = isPersonnelReportKind(kind)
        ? await runPersonnelReport(kind, {
            year: values.year,
            month: values.month,
            workerId: values.workerId,
            serviceId: values.serviceId,
            gradeId: values.gradeId,
            psId: values.psId,
            locale: values.locale,
            workerScope: values.workerScope,
            workforceFilter: values.workforceFilter,
          })
        : isRendementReportKind(kind)
          ? await runRendementReport(kind, {
              year: values.year,
              quarter: values.quarter,
              workerScope: values.workerScope,
              paymentChannel: values.paymentChannel,
              locale: values.locale,
              bordereau: values.bordereau,
              exportFormat: values.exportFormat,
            })
          : await runPayrollReport(kind, {
              year: values.year,
              month: values.month,
              workerScope: values.workerScope,
              paymentChannel: values.paymentChannel,
              locale: values.locale,
              bordereau: values.bordereau,
              exportFormat: values.exportFormat,
            });
      flash(t(result.messageKey, result.messageParams), result.tone);
      if (result.ok) setKind(null);
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  const def = kind
    ? isPersonnelReportKind(kind)
      ? personnelReportDef(kind)
      : isRendementReportKind(kind)
        ? rendementReportDef(kind)
        : payrollReportDef(kind)
    : null;

  return (
    <PayrollReportContext.Provider value={api}>
      {children}
      {def && (
        <ReportOptionsDialog
          key={sessionId}
          open={kind != null}
          title={
            'code' in def
              ? `${def.code} — ${t(def.labelKey)}`
              : t(def.labelKey)
          }
          fields={def.fields}
          initial={initial}
          runs={runs}
          quarters={quarters}
          workers={workers}
          services={services}
          grades={grades}
          postes={postes}
          lockWorker={lockWorker}
          busy={busy}
          confirmLabel={t('payroll.runReport')}
          onClose={() => {
            if (!busy) setKind(null);
          }}
          onConfirm={onConfirm}
        />
      )}
    </PayrollReportContext.Provider>
  );
}
