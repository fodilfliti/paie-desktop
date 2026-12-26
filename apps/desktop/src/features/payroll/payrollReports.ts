/**
 * Payroll print/export report catalog — field presets drive ReportOptionsDialog.
 * Dual entry: MenuBar (header) + Payroll CommandBar ToolbarMenu both open the same dialog.
 */
import type { BankAsciiChannel } from '@paie/shared';

export type PayrollReportKind =
  | 'print-decompte'
  | 'print-bulletin'
  | 'print-bulletin-all'
  | 'print-mandat'
  | 'print-cnas'
  | 'print-cnas-detail'
  | 'print-cos'
  | 'print-paie-list'
  | 'print-paie-global'
  | 'print-compte-emp'
  | 'print-allocation'
  | 'print-prelevements'
  | 'print-tresor-avis'
  | 'print-tresor-sosial'
  | 'print-tresor-cnas25'
  | 'export-ccp'
  | 'export-tresor'
  | 'export-banks';

/** Controls shown in the options popup — extend when a report needs more inputs. */
export type ReportFieldId =
  | 'month'
  | 'quarter'
  | 'year'
  | 'workerId'
  | 'workerScope'
  | 'paymentChannel'
  | 'locale'
  | 'bordereau'
  | 'exportFormat'
  | 'serviceId'
  | 'gradeId'
  | 'psId'
  | 'workforceFilter'
  | 'includeArchived';

export interface PayrollReportDef {
  kind: PayrollReportKind;
  /** i18n key for menu / dialog title */
  labelKey: string;
  /**
   * Short DZ comptabilité tag (CNAS, COS, R1, CCP…) — shown in menus
   * so accountants recognize the form at a glance.
   */
  code: string;
  fields: ReportFieldId[];
  /** Accountant/admin only (ASCII export) */
  needsAccountant?: boolean;
  /**
   * Old app prints this only after choosing one bank and a mandat number.
   * Hidden from the general print menu; print it from دوسية الخزينة.
   */
  dossierOnly?: boolean;
  group: 'print' | 'export';
}

/** Menu / dialog label: `CNAS — سند الإيرادات`. */
export function formatReportMenuLabel(code: string | undefined, title: string): string {
  const c = (code ?? '').trim();
  if (!c) return title;
  return `${c} — ${title}`;
}

const PRINT_FIELDS: ReportFieldId[] = [
  'month',
  'workerScope',
  'paymentChannel',
  'locale',
];

/** Unfiltered month bulletins (r_paie_all) — month + locale only. */
const PRINT_ALL_BULLETIN_FIELDS: ReportFieldId[] = ['month', 'locale'];

const EXPORT_FIELDS: ReportFieldId[] = ['month', 'workerScope', 'bordereau', 'exportFormat'];

export const PAYROLL_REPORTS: PayrollReportDef[] = [
  {
    kind: 'print-decompte',
    labelKey: 'payroll.printBatchDecompte',
    code: 'DEC',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-bulletin',
    labelKey: 'payroll.printBatchBulletin',
    code: 'BP',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-bulletin-all',
    labelKey: 'payroll.printBatchBulletinAll',
    code: 'BP*',
    fields: PRINT_ALL_BULLETIN_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-mandat',
    labelKey: 'payroll.printBatchMandat',
    code: 'T1',
    fields: PRINT_FIELDS,
    dossierOnly: true,
    group: 'print',
  },
  {
    kind: 'print-cnas',
    labelKey: 'payroll.printBatchCnas',
    code: 'CNAS',
    fields: PRINT_FIELDS,
    dossierOnly: true,
    group: 'print',
  },
  {
    kind: 'print-cnas-detail',
    labelKey: 'payroll.printBatchCnasDetail',
    code: 'CNAS',
    fields: PRINT_FIELDS,
    dossierOnly: true,
    group: 'print',
  },
  {
    kind: 'print-cos',
    labelKey: 'payroll.printBatchCos',
    code: 'COS',
    fields: PRINT_FIELDS,
    dossierOnly: true,
    group: 'print',
  },
  {
    kind: 'print-paie-list',
    labelKey: 'payroll.printBatchPaieList',
    code: 'R1',
    fields: PRINT_FIELDS,
    dossierOnly: true,
    group: 'print',
  },
  {
    kind: 'print-paie-global',
    labelKey: 'payroll.printBatchPaieGlobal',
    code: 'T1',
    fields: PRINT_FIELDS,
    dossierOnly: true,
    group: 'print',
  },
  {
    kind: 'print-compte-emp',
    labelKey: 'payroll.printBatchCompteEmp',
    code: 'CPT',
    fields: ['workerScope', 'locale'],
    group: 'print',
  },
  {
    kind: 'print-allocation',
    labelKey: 'payroll.printBatchAllocation',
    code: 'AF',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-prelevements',
    labelKey: 'payroll.printBatchPrelevements',
    code: 'RET',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-tresor-avis',
    labelKey: 'payroll.printBatchTresorAvis',
    code: 'R4',
    fields: PRINT_FIELDS,
    dossierOnly: true,
    group: 'print',
  },
  {
    kind: 'print-tresor-sosial',
    labelKey: 'payroll.printBatchTresorSosial',
    code: 'SOSIAL',
    fields: PRINT_FIELDS,
    dossierOnly: true,
    group: 'print',
  },
  {
    kind: 'print-tresor-cnas25',
    labelKey: 'payroll.printBatchTresorCnas25',
    code: '25%',
    fields: PRINT_FIELDS,
    dossierOnly: true,
    group: 'print',
  },
  {
    kind: 'export-ccp',
    labelKey: 'payroll.exportCcp',
    code: 'CCP',
    fields: EXPORT_FIELDS,
    needsAccountant: true,
    group: 'export',
  },
  {
    kind: 'export-tresor',
    labelKey: 'payroll.exportTresor',
    code: 'TRE',
    fields: EXPORT_FIELDS,
    needsAccountant: true,
    group: 'export',
  },
  {
    kind: 'export-banks',
    labelKey: 'payroll.exportBanks',
    code: 'BAN',
    fields: EXPORT_FIELDS,
    needsAccountant: true,
    group: 'export',
  },
];

/** Same Print ▾ groups on شهر الرواتب and MenuBar → الرواتب → طباعة. */
export const PAYROLL_PRINT_MENU_GROUPS: {
  id: string;
  labelKey: string;
  iconKey: 'print' | 'reports' | 'declarations' | 'tresor';
  kinds: PayrollReportKind[];
}[] = [
  {
    id: 'print-grp-slips',
    labelKey: 'payroll.printGroupSlips',
    iconKey: 'print',
    kinds: ['print-decompte', 'print-bulletin', 'print-bulletin-all', 'print-mandat'],
  },
  {
    id: 'print-grp-lists',
    labelKey: 'payroll.printGroupLists',
    iconKey: 'reports',
    kinds: [
      'print-paie-list',
      'print-paie-global',
      'print-compte-emp',
      'print-allocation',
      'print-prelevements',
    ],
  },
  {
    id: 'print-grp-cnas',
    labelKey: 'payroll.printGroupCnas',
    iconKey: 'declarations',
    kinds: ['print-cnas', 'print-cnas-detail', 'print-cos'],
  },
  {
    id: 'print-grp-tresor',
    labelKey: 'payroll.printGroupTresor',
    iconKey: 'tresor',
    kinds: ['print-tresor-avis', 'print-tresor-sosial', 'print-tresor-cnas25'],
  },
];

export function payrollReportDef(kind: PayrollReportKind): PayrollReportDef {
  const def = PAYROLL_REPORTS.find((r) => r.kind === kind);
  if (!def) throw new Error(`Unknown payroll report: ${kind}`);
  return def;
}

/** Mandat / payment-method documents that belong only to the Trésor dossier. */
export function isDossierOnlyPayrollReport(kind: string): boolean {
  return PAYROLL_REPORTS.some((r) => r.kind === kind && r.dossierOnly === true);
}

export function exportChannelForKind(kind: PayrollReportKind): BankAsciiChannel | null {
  if (kind === 'export-ccp') return 'CCP';
  if (kind === 'export-tresor') return 'TRESOR';
  if (kind === 'export-banks') return 'BANKS';
  return null;
}
