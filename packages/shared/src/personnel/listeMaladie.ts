/**
 * قائمة العطل المرضية — r_maladie.fr3
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';

export interface ListeMaladieRowInput {
  lastName: string;
  firstName: string;
  serviceLabel: string;
  dateFrom: string;
  dateTo: string;
}

export interface ListeMaladieRow {
  lineNo: number;
  lastName: string;
  firstName: string;
  serviceLabel: string;
  dateFrom: string;
  dateTo: string;
}

export interface ListeMaladieDocument {
  org: OrgHeader;
  printDate: string;
  year: number;
  month: number | null;
  rows: ListeMaladieRow[];
  headcount: number;
  legacyFr3: string;
}

export const LISTE_MALADIE_AR = {
  title: 'قائمة العطل المرضية',
  lineNo: 'الرقم',
  lastName: 'اللقب',
  firstName: 'الاسم',
  service: 'المصلحة',
  from: 'من',
  to: 'إلى',
} as const;

export const LISTE_MALADIE_FR = {
  title: 'Liste des congés maladie',
  lineNo: 'N°',
  lastName: 'Nom',
  firstName: 'Prénom',
  service: 'Service',
  from: 'Du',
  to: 'Au',
} as const;

export type ListeMaladieLabels = typeof LISTE_MALADIE_AR | typeof LISTE_MALADIE_FR;

export function listeMaladieLabels(locale: 'ar' | 'fr'): ListeMaladieLabels {
  return locale === 'fr' ? LISTE_MALADIE_FR : LISTE_MALADIE_AR;
}

export function buildListeMaladieDocument(opts: {
  year: number;
  month?: number | null;
  rows: ListeMaladieRowInput[];
  org?: Partial<OrgHeader>;
  printDate?: string;
}): ListeMaladieDocument | null {
  if (opts.rows.length === 0) return null;
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  return {
    org,
    printDate,
    year: opts.year,
    month: opts.month ?? null,
    rows: opts.rows.map((r, i) => ({
      lineNo: i + 1,
      lastName: r.lastName,
      firstName: r.firstName,
      serviceLabel: r.serviceLabel || '—',
      dateFrom: r.dateFrom || '—',
      dateTo: r.dateTo || '—',
    })),
    headcount: opts.rows.length,
    legacyFr3: 'r_maladie.fr3',
  };
}
