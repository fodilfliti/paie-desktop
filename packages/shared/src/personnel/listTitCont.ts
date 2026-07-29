/**
 * قائمة المرسمين / المتعاقدين — r_titulaire.fr3 / r_contractuel.fr3
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';

export type ListTitContKind = 'titulaire' | 'contractuel';

export interface ListTitContRowInput {
  matricule: string;
  lastName: string;
  firstName: string;
  gradeLabel: string;
  serviceLabel: string;
  hireDate: string;
}

export interface ListTitContRow {
  lineNo: number;
  matricule: string;
  lastName: string;
  firstName: string;
  gradeLabel: string;
  serviceLabel: string;
  hireDate: string;
}

export interface ListTitContDocument {
  org: OrgHeader;
  printDate: string;
  kind: ListTitContKind;
  rows: ListTitContRow[];
  headcount: number;
  legacyFr3: string;
}

export const LIST_TIT_CONT_AR = {
  titleTitulaire: 'قائمة الموظفين المرسمين',
  titleContractuel: 'قائمة الموظفين المتعاقدين',
  lineNo: 'الرقم',
  lastName: 'اللقب',
  firstName: 'الاسم',
  grade: 'الرتبة',
  service: 'المصلحة',
  hireDate: 'تاريخ التوظيف',
  matricule: 'الترقيم',
} as const;

export const LIST_TIT_CONT_FR = {
  titleTitulaire: 'Liste des titulaires',
  titleContractuel: 'Liste des contractuels',
  lineNo: 'N°',
  lastName: 'Nom',
  firstName: 'Prénom',
  grade: 'Grade',
  service: 'Service',
  hireDate: "Date d'entrée",
  matricule: 'Matricule',
} as const;

export type ListTitContLabels = typeof LIST_TIT_CONT_AR | typeof LIST_TIT_CONT_FR;

export function listTitContLabels(locale: 'ar' | 'fr'): ListTitContLabels {
  return locale === 'fr' ? LIST_TIT_CONT_FR : LIST_TIT_CONT_AR;
}

export function listTitContTitle(
  kind: ListTitContKind,
  locale: 'ar' | 'fr',
): string {
  const L = listTitContLabels(locale);
  return kind === 'contractuel' ? L.titleContractuel : L.titleTitulaire;
}

export function buildListTitContDocument(opts: {
  kind: ListTitContKind;
  rows: ListTitContRowInput[];
  org?: Partial<OrgHeader>;
  printDate?: string;
}): ListTitContDocument | null {
  if (opts.rows.length === 0) return null;
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');

  const sorted = [...opts.rows].sort((a, b) => {
    const ln = a.lastName.localeCompare(b.lastName, 'ar');
    if (ln !== 0) return ln;
    return a.firstName.localeCompare(b.firstName, 'ar');
  });

  const rows: ListTitContRow[] = sorted.map((r, i) => ({
    lineNo: i + 1,
    matricule: r.matricule,
    lastName: r.lastName,
    firstName: r.firstName,
    gradeLabel: r.gradeLabel || '—',
    serviceLabel: r.serviceLabel || '—',
    hireDate: r.hireDate || '—',
  }));

  return {
    org,
    printDate,
    kind: opts.kind,
    rows,
    headcount: rows.length,
    legacyFr3:
      opts.kind === 'contractuel' ? 'r_contractuel.fr3' : 'r_titulaire.fr3',
  };
}
