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
  fields: ReportFieldId[];
  /** Accountant/admin only (ASCII export) */
  needsAccountant?: boolean;
  group: 'print' | 'export';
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
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-bulletin',
    labelKey: 'payroll.printBatchBulletin',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-bulletin-all',
    labelKey: 'payroll.printBatchBulletinAll',
    fields: PRINT_ALL_BULLETIN_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-mandat',
    labelKey: 'payroll.printBatchMandat',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-cnas',
    labelKey: 'payroll.printBatchCnas',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-cnas-detail',
    labelKey: 'payroll.printBatchCnasDetail',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-cos',
    labelKey: 'payroll.printBatchCos',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-paie-list',
    labelKey: 'payroll.printBatchPaieList',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-paie-global',
    labelKey: 'payroll.printBatchPaieGlobal',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-compte-emp',
    labelKey: 'payroll.printBatchCompteEmp',
    fields: ['workerScope', 'locale'],
    group: 'print',
  },
  {
    kind: 'print-allocation',
    labelKey: 'payroll.printBatchAllocation',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-prelevements',
    labelKey: 'payroll.printBatchPrelevements',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-tresor-avis',
    labelKey: 'payroll.printBatchTresorAvis',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-tresor-sosial',
    labelKey: 'payroll.printBatchTresorSosial',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-tresor-cnas25',
    labelKey: 'payroll.printBatchTresorCnas25',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'export-ccp',
    labelKey: 'payroll.exportCcp',
    fields: EXPORT_FIELDS,
    needsAccountant: true,
    group: 'export',
  },
  {
    kind: 'export-tresor',
    labelKey: 'payroll.exportTresor',
    fields: EXPORT_FIELDS,
    needsAccountant: true,
    group: 'export',
  },
  {
    kind: 'export-banks',
    labelKey: 'payroll.exportBanks',
    fields: EXPORT_FIELDS,
    needsAccountant: true,
    group: 'export',
  },
];

export function payrollReportDef(kind: PayrollReportKind): PayrollReportDef {
  const def = PAYROLL_REPORTS.find((r) => r.kind === kind);
  if (!def) throw new Error(`Unknown payroll report: ${kind}`);
  return def;
}

export function exportChannelForKind(kind: PayrollReportKind): BankAsciiChannel | null {
  if (kind === 'export-ccp') return 'CCP';
  if (kind === 'export-tresor') return 'TRESOR';
  if (kind === 'export-banks') return 'BANKS';
  return null;
}
