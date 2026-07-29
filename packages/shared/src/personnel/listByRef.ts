/**
 * قائمة المستخدمين حسب مصلحة / رتبة / منصب عالي — r_service / r_grade / r_ps
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';

export type ListByRefKind = 'service' | 'grade' | 'ps';

export interface ListByRefRowInput {
  lastName: string;
  firstName: string;
  serviceLabel: string;
  hireDate: string;
}

export interface ListByRefRow {
  lineNo: number;
  lastName: string;
  firstName: string;
  serviceLabel: string;
  hireDate: string;
}

export interface ListByRefDocument {
  org: OrgHeader;
  printDate: string;
  kind: ListByRefKind;
  filterLabel: string;
  rows: ListByRefRow[];
  headcount: number;
  legacyFr3: string;
}

export const LIST_BY_REF_AR = {
  title: 'قائمة المستخدمين',
  byService: '(حسب المصلحة)',
  byGrade: '(حسب الرتبة)',
  byPs: '(حسب المنصب العالي)',
  filterService: 'مصلحة',
  filterGrade: 'الرتبة',
  filterPs: 'المنصب العالي',
  lineNo: 'الرقم',
  lastName: 'اللقب',
  firstName: 'الاسم',
  service: 'المصلحة',
  hireDate: 'تاريخ التوظيف',
} as const;

export const LIST_BY_REF_FR = {
  title: 'Liste des agents',
  byService: '(par service)',
  byGrade: '(par grade)',
  byPs: '(par poste supérieur)',
  filterService: 'Service',
  filterGrade: 'Grade',
  filterPs: 'Poste supérieur',
  lineNo: 'N°',
  lastName: 'Nom',
  firstName: 'Prénom',
  service: 'Service',
  hireDate: "Date d'entrée",
} as const;

export type ListByRefLabels = typeof LIST_BY_REF_AR | typeof LIST_BY_REF_FR;

export function listByRefLabels(locale: 'ar' | 'fr'): ListByRefLabels {
  return locale === 'fr' ? LIST_BY_REF_FR : LIST_BY_REF_AR;
}

export function listByRefSubtitle(kind: ListByRefKind, locale: 'ar' | 'fr'): string {
  const L = listByRefLabels(locale);
  if (kind === 'grade') return L.byGrade;
  if (kind === 'ps') return L.byPs;
  return L.byService;
}

export function listByRefFilterCaption(kind: ListByRefKind, locale: 'ar' | 'fr'): string {
  const L = listByRefLabels(locale);
  if (kind === 'grade') return L.filterGrade;
  if (kind === 'ps') return L.filterPs;
  return L.filterService;
}

export function buildListByRefDocument(opts: {
  kind: ListByRefKind;
  filterLabel: string;
  rows: ListByRefRowInput[];
  org?: Partial<OrgHeader>;
  printDate?: string;
}): ListByRefDocument | null {
  if (opts.rows.length === 0) return null;
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const legacy =
    opts.kind === 'grade'
      ? 'r_grade.fr3'
      : opts.kind === 'ps'
        ? 'r_ps.fr3'
        : 'r_service.fr3';
  return {
    org,
    printDate,
    kind: opts.kind,
    filterLabel: opts.filterLabel,
    rows: opts.rows.map((r, i) => ({
      lineNo: i + 1,
      lastName: r.lastName,
      firstName: r.firstName,
      serviceLabel: r.serviceLabel || '—',
      hireDate: r.hireDate || '—',
    })),
    headcount: opts.rows.length,
    legacyFr3: legacy,
  };
}
