/**
 * Personnel / HR print report catalog — field presets drive ReportOptionsDialog.
 * Dual entry: MenuBar Personnel + worker detail ToolbarMenu + Reports catalog.
 *
 * `entry` controls where the item appears:
 * - worker = single-agent dossier Print ▾ only kinds that need this worker
 * - list   = workers list / batch lists (not on dossier)
 * - both   = either surface (rare)
 */
import type { ReportFieldId } from '../payroll/payrollReports';

export type PersonnelReportKind =
  | 'print-attestation'
  | 'print-experience'
  | 'print-list-tit'
  | 'print-list-cont'
  | 'print-fiche-employe'
  | 'print-list-absence'
  | 'print-conge'
  | 'print-liste-maladie'
  | 'print-liste-retraite'
  | 'print-list-service'
  | 'print-list-grade'
  | 'print-list-ps';

/** Where this report is offered in the UI. */
export type PersonnelReportEntry = 'worker' | 'list' | 'both';

export interface PersonnelReportDef {
  kind: PersonnelReportKind;
  labelKey: string;
  fields: ReportFieldId[];
  group: 'print';
  /** Default `both` if omitted. */
  entry: PersonnelReportEntry;
}

const SINGLE_WORKER_FIELDS: ReportFieldId[] = ['workerId', 'includeArchived', 'locale'];
const ATTESTATION_FIELDS: ReportFieldId[] = ['workerId', 'includeArchived', 'year', 'locale'];
const LIST_FIELDS: ReportFieldId[] = ['workforceFilter', 'locale'];
const RETRAITE_FIELDS: ReportFieldId[] = ['locale'];
const ABSENCE_LIST_FIELDS: ReportFieldId[] = ['year', 'month', 'locale'];
const CONGE_FIELDS: ReportFieldId[] = ['workerId', 'includeArchived', 'year', 'locale'];
const MALADIE_FIELDS: ReportFieldId[] = ['year', 'month', 'locale'];
const SERVICE_FIELDS: ReportFieldId[] = ['serviceId', 'workforceFilter', 'locale'];
const GRADE_FIELDS: ReportFieldId[] = ['gradeId', 'workforceFilter', 'locale'];
const PS_FIELDS: ReportFieldId[] = ['psId', 'workforceFilter', 'locale'];

export const PERSONNEL_REPORTS: PersonnelReportDef[] = [
  {
    kind: 'print-attestation',
    labelKey: 'personnel.printAttestation',
    fields: ATTESTATION_FIELDS,
    group: 'print',
    entry: 'worker',
  },
  {
    kind: 'print-experience',
    labelKey: 'personnel.printExperience',
    fields: ATTESTATION_FIELDS,
    group: 'print',
    entry: 'worker',
  },
  {
    kind: 'print-list-tit',
    labelKey: 'personnel.printListTit',
    fields: LIST_FIELDS,
    group: 'print',
    entry: 'list',
  },
  {
    kind: 'print-list-cont',
    labelKey: 'personnel.printListCont',
    fields: LIST_FIELDS,
    group: 'print',
    entry: 'list',
  },
  {
    kind: 'print-fiche-employe',
    labelKey: 'personnel.printFiche',
    fields: SINGLE_WORKER_FIELDS,
    group: 'print',
    entry: 'worker',
  },
  {
    kind: 'print-list-absence',
    labelKey: 'personnel.printListAbsence',
    fields: ABSENCE_LIST_FIELDS,
    group: 'print',
    entry: 'list',
  },
  {
    kind: 'print-conge',
    labelKey: 'personnel.printConge',
    fields: CONGE_FIELDS,
    group: 'print',
    entry: 'worker',
  },
  {
    kind: 'print-liste-maladie',
    labelKey: 'personnel.printListeMaladie',
    fields: MALADIE_FIELDS,
    group: 'print',
    entry: 'list',
  },
  {
    kind: 'print-liste-retraite',
    labelKey: 'personnel.printListeRetraite',
    fields: RETRAITE_FIELDS,
    group: 'print',
    entry: 'list',
  },
  {
    kind: 'print-list-service',
    labelKey: 'personnel.printListService',
    fields: SERVICE_FIELDS,
    group: 'print',
    entry: 'list',
  },
  {
    kind: 'print-list-grade',
    labelKey: 'personnel.printListGrade',
    fields: GRADE_FIELDS,
    group: 'print',
    entry: 'list',
  },
  {
    kind: 'print-list-ps',
    labelKey: 'personnel.printListPs',
    fields: PS_FIELDS,
    group: 'print',
    entry: 'list',
  },
];

export function personnelReportDef(kind: PersonnelReportKind): PersonnelReportDef {
  const def = PERSONNEL_REPORTS.find((r) => r.kind === kind);
  if (!def) throw new Error(`Unknown personnel report: ${kind}`);
  return def;
}

export function isPersonnelReportKind(kind: string): kind is PersonnelReportKind {
  return PERSONNEL_REPORTS.some((r) => r.kind === kind);
}

/** Single-worker dossier Print ▾ */
export function personnelReportsForWorkerPage(): PersonnelReportDef[] {
  return PERSONNEL_REPORTS.filter((r) => r.entry === 'worker' || r.entry === 'both');
}

/** Workers list Print ▾ (batch / list sheets) */
export function personnelReportsForListPage(): PersonnelReportDef[] {
  return PERSONNEL_REPORTS.filter((r) => r.entry === 'list' || r.entry === 'both');
}

export interface PersonnelListReportGroup {
  id: string;
  labelKey: string;
  iconKey: 'workers' | 'absences' | 'print';
  kinds: PersonnelReportKind[];
}

/** Shared grouping for navigation menu and workers list Print ▾ dropdown. */
export const PERSONNEL_LIST_REPORT_GROUPS: PersonnelListReportGroup[] = [
  {
    id: 'personnel-reports-workforce',
    labelKey: 'menu.personnelReportsWorkforce',
    iconKey: 'workers',
    kinds: ['print-list-tit', 'print-list-cont'],
  },
  {
    id: 'personnel-reports-events',
    labelKey: 'menu.personnelReportsEvents',
    iconKey: 'absences',
    kinds: ['print-list-absence', 'print-liste-maladie', 'print-liste-retraite'],
  },
  {
    id: 'personnel-reports-class',
    labelKey: 'menu.personnelReportsByClass',
    iconKey: 'print',
    kinds: ['print-list-service', 'print-list-grade', 'print-list-ps'],
  },
];
