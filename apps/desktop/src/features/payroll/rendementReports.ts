/**
 * Rendement print/export catalog — same dual-entry pattern as payroll
 * (MenuBar Paie + Rendement CommandBar → ReportOptionsDialog).
 */
import type { BankAsciiChannel } from '@paie/shared';
import type { ReportFieldId } from './payrollReports';
export { formatReportMenuLabel } from './payrollReports';

export type RendementReportKind =
  | 'print-mandat-pri'
  | 'print-rendement-list'
  | 'export-pri-ccp'
  | 'export-pri-tresor'
  | 'export-pri-banks';

export interface RendementReportDef {
  kind: RendementReportKind;
  labelKey: string;
  /** Short DZ tag (PRI, CCP…) for menus. */
  code: string;
  fields: ReportFieldId[];
  needsAccountant?: boolean;
  group: 'print' | 'export';
}

const PRINT_FIELDS: ReportFieldId[] = [
  'quarter',
  'workerScope',
  'paymentChannel',
  'locale',
];

const EXPORT_FIELDS: ReportFieldId[] = [
  'quarter',
  'workerScope',
  'bordereau',
  'exportFormat',
];

export const RENDEMENT_REPORTS: RendementReportDef[] = [
  {
    kind: 'print-rendement-list',
    labelKey: 'rendement.printList',
    code: 'PRI',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'print-mandat-pri',
    labelKey: 'rendement.printMandat',
    code: 'PRI',
    fields: PRINT_FIELDS,
    group: 'print',
  },
  {
    kind: 'export-pri-ccp',
    labelKey: 'rendement.exportCcp',
    code: 'CCP',
    fields: EXPORT_FIELDS,
    needsAccountant: true,
    group: 'export',
  },
  {
    kind: 'export-pri-tresor',
    labelKey: 'rendement.exportTresor',
    code: 'TRE',
    fields: EXPORT_FIELDS,
    needsAccountant: true,
    group: 'export',
  },
  {
    kind: 'export-pri-banks',
    labelKey: 'rendement.exportBanks',
    code: 'BAN',
    fields: EXPORT_FIELDS,
    needsAccountant: true,
    group: 'export',
  },
];

export function rendementReportDef(kind: RendementReportKind): RendementReportDef {
  const def = RENDEMENT_REPORTS.find((r) => r.kind === kind);
  if (!def) throw new Error(`Unknown rendement report: ${kind}`);
  return def;
}

export function isRendementReportKind(kind: string): kind is RendementReportKind {
  return RENDEMENT_REPORTS.some((r) => r.kind === kind);
}

export function priChannelForKind(kind: RendementReportKind): BankAsciiChannel | null {
  if (kind === 'export-pri-ccp') return 'CCP';
  if (kind === 'export-pri-tresor') return 'TRESOR';
  if (kind === 'export-pri-banks') return 'BANKS';
  return null;
}
