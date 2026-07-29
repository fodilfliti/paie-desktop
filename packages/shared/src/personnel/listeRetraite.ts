/**
 * قائمة المتقاعدين — r_retraite.fr3
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';

export interface ListeRetraiteRowInput {
  lastName: string;
  firstName: string;
  serviceLabel: string;
  hireDate: string;
  retirementDate: string;
}

export interface ListeRetraiteRow {
  lineNo: number;
  lastName: string;
  firstName: string;
  serviceLabel: string;
  hireDate: string;
  retirementDate: string;
}

export interface ListeRetraiteDocument {
  org: OrgHeader;
  printDate: string;
  rows: ListeRetraiteRow[];
  headcount: number;
  legacyFr3: string;
}

export const LISTE_RETRAITE_AR = {
  title: 'قائمة المتقاعدين',
  lineNo: 'الرقم',
  lastName: 'اللقب',
  firstName: 'الاسم',
  service: 'المصلحة',
  hireDate: 'تاريخ التوظيف',
  retirementDate: 'تاريخ التقاعد',
} as const;

export const LISTE_RETRAITE_FR = {
  title: 'Liste des retraités',
  lineNo: 'N°',
  lastName: 'Nom',
  firstName: 'Prénom',
  service: 'Service',
  hireDate: "Date d'entrée",
  retirementDate: 'Date de retraite',
} as const;

export type ListeRetraiteLabels = typeof LISTE_RETRAITE_AR | typeof LISTE_RETRAITE_FR;

export function listeRetraiteLabels(locale: 'ar' | 'fr'): ListeRetraiteLabels {
  return locale === 'fr' ? LISTE_RETRAITE_FR : LISTE_RETRAITE_AR;
}

export function buildListeRetraiteDocument(opts: {
  rows: ListeRetraiteRowInput[];
  org?: Partial<OrgHeader>;
  printDate?: string;
}): ListeRetraiteDocument | null {
  if (opts.rows.length === 0) return null;
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  return {
    org,
    printDate,
    rows: opts.rows.map((r, i) => ({
      lineNo: i + 1,
      lastName: r.lastName,
      firstName: r.firstName,
      serviceLabel: r.serviceLabel || '—',
      hireDate: r.hireDate || '—',
      retirementDate: r.retirementDate || '—',
    })),
    headcount: opts.rows.length,
    legacyFr3: 'r_retraite.fr3',
  };
}
