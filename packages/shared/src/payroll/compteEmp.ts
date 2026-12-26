/**
 * قائمة الحسابات / المستخدمين — r_compte_emp.fr3
 * Employees with bank account, grouped by grade.
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { MANDAT_AR } from './mandatFr3';

export interface CompteEmpRowInput {
  matricule: string;
  lastName: string;
  firstName: string;
  account: string;
  /** Payment shortcut: CCP, TRESOR, or bank code such as BDL. */
  payMode: string;
  gradeLabel: string;
  isContractuel: boolean;
}

export interface CompteEmpRow {
  lineNo: number;
  matricule: string;
  lastName: string;
  firstName: string;
  account: string;
  payMode: string;
}

export interface CompteEmpGroup {
  gradeLabel: string;
  rows: CompteEmpRow[];
}

export interface CompteEmpDocument {
  org: OrgHeader;
  printDate: string;
  ordonnateurCode: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  groups: CompteEmpGroup[];
  headcount: number;
  legacyFr3: string;
}

export const COMPTE_EMP_AR = {
  title: 'قائمة الحسابات',
  byGrade: '(حسب الرتبة)',
  ordonnateur: 'آمر بالصرف الثانوي',
  grade: 'الرتبة',
  lineNo: 'الرقم',
  lastName: 'اللقب',
  firstName: 'الإسم',
  account: 'رقم الحساب',
  payMode: 'طريقة الدفع',
  matricule: 'الترقيم',
  employeesTitulaire: 'مرسمون',
  employeesContractuel: 'متعاقدون',
  employeesMixed: 'مستخدمون',
} as const;

export const COMPTE_EMP_FR = {
  title: 'Liste des comptes',
  byGrade: '(par grade)',
  ordonnateur: 'Ordonnateur secondaire',
  grade: 'Grade',
  lineNo: 'N°',
  lastName: 'Nom',
  firstName: 'Prénom',
  account: 'N° compte',
  payMode: 'Mode',
  matricule: 'Matricule',
  employeesTitulaire: 'Titulaires',
  employeesContractuel: 'Contractuels',
  employeesMixed: 'Agents',
} as const;

export type CompteEmpLabels = typeof COMPTE_EMP_AR | typeof COMPTE_EMP_FR;

export function compteEmpLabels(locale: 'ar' | 'fr'): CompteEmpLabels {
  return locale === 'fr' ? COMPTE_EMP_FR : COMPTE_EMP_AR;
}

function employeeMix(rows: CompteEmpRowInput[]): { ar: string; fr: string } {
  const anyTit = rows.some((r) => !r.isContractuel);
  const anyCont = rows.some((r) => r.isContractuel);
  if (anyTit && anyCont) {
    return { ar: COMPTE_EMP_AR.employeesMixed, fr: COMPTE_EMP_FR.employeesMixed };
  }
  if (anyCont) {
    return {
      ar: COMPTE_EMP_AR.employeesContractuel,
      fr: COMPTE_EMP_FR.employeesContractuel,
    };
  }
  return {
    ar: COMPTE_EMP_AR.employeesTitulaire,
    fr: COMPTE_EMP_FR.employeesTitulaire,
  };
}

/** Build one document: groups by grade, optional empty account rows kept (legacy lists all). */
export function buildCompteEmpDocument(opts: {
  rows: CompteEmpRowInput[];
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
}): CompteEmpDocument | null {
  if (opts.rows.length === 0) return null;
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');

  const sorted = [...opts.rows].sort((a, b) => {
    const g = (a.gradeLabel || '—').localeCompare(b.gradeLabel || '—', 'ar');
    if (g !== 0) return g;
    return a.lastName.localeCompare(b.lastName, 'ar');
  });

  const map = new Map<string, CompteEmpRowInput[]>();
  for (const r of sorted) {
    const key = (r.gradeLabel || '—').trim() || '—';
    const list = map.get(key) ?? [];
    list.push(r);
    map.set(key, list);
  }

  let lineNo = 0;
  const groups: CompteEmpGroup[] = [];
  for (const [gradeLabel, list] of map) {
    groups.push({
      gradeLabel,
      rows: list.map((r) => {
        lineNo += 1;
        return {
          lineNo,
          matricule: r.matricule,
          lastName: r.lastName,
          firstName: r.firstName,
          account: r.account,
          payMode: (r.payMode ?? '').trim(),
        };
      }),
    });
  }

  const mix = employeeMix(opts.rows);
  return {
    org,
    printDate,
    ordonnateurCode: opts.ordonnateurCode ?? MANDAT_AR.defaultOrdonnateurCode,
    employeesLabel_ar: mix.ar,
    employeesLabel_fr: mix.fr,
    groups,
    headcount: opts.rows.length,
    legacyFr3: 'r_compte_emp.fr3',
  };
}
