/**
 * Bulletin de paie (بيان الراتب) — from paie_print.fr3 / r_print_paie_fr.fr3.
 * Amounts from payroll engine.
 */
import type { PayslipCalcResult } from './engine';
import { BULLETIN_AR, BULLETIN_FR } from './bulletinFr3';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';

export interface BulletinLine {
  code: string;
  label_ar: string;
  label_fr: string;
  amount: number;
  /** earnings | deduction | total | net */
  kind: 'earning' | 'deduction' | 'total' | 'net';
}

export interface BulletinEmployeeInfo {
  matricule: string;
  fullName: string;
  maritalStatus?: string | null;
  childrenCount?: number | null;
  gradeLabel?: string | null;
  posteLabel?: string | null;
  postePoints?: number | null;
  categoryNo?: number | null;
  baseIndex?: number | null;
  echelon?: number | null;
  echelonIndex?: number | null;
  paymentMethod?: string | null;
  bankAccount?: string | null;
}

export interface BulletinDocument {
  year: number;
  month: number;
  periodLabel_ar: string;
  periodLabel_fr: string;
  employee: BulletinEmployeeInfo;
  org: OrgHeader;
  lines: BulletinLine[];
  net: number;
  totalGross: number;
  totalDed: number;
  legacyFr3: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const MONTHS_AR = [
  '',
  'جانفي',
  'فيفري',
  'مارس',
  'أفريل',
  'ماي',
  'جوان',
  'جويلية',
  'أوت',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const MONTHS_FR = [
  '',
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

function push(
  lines: BulletinLine[],
  row: BulletinLine,
  opts?: { keepZero?: boolean },
): void {
  if (!opts?.keepZero && row.amount === 0) return;
  lines.push({ ...row, amount: round2(row.amount) });
}

export function buildBulletinDocument(opts: {
  calc: PayslipCalcResult;
  employee: BulletinEmployeeInfo;
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  /** Default paie_print.fr3; batch month uses r_paie_mensuelle.fr3 */
  legacyFr3?: string;
}): BulletinDocument {
  const c = opts.calc;
  const lines: BulletinLine[] = [];
  const A = BULLETIN_AR;
  const F = BULLETIN_FR;
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };

  push(
    lines,
    { code: 'SB', label_ar: A.sb, label_fr: F.sb, amount: c.sb, kind: 'earning' },
    { keepZero: true },
  );
  push(
    lines,
    { code: 'POSTE', label_ar: A.poste, label_fr: F.poste, amount: c.primePoste, kind: 'earning' },
    { keepZero: true },
  );
  push(
    lines,
    { code: 'IEP', label_ar: A.iep, label_fr: F.iep, amount: c.iep, kind: 'earning' },
    { keepZero: true },
  );
  push(
    lines,
    { code: 'IFC', label_ar: A.ifc, label_fr: F.ifc, amount: c.indemnities.ifc, kind: 'earning' },
    { keepZero: true },
  );
  push(
    lines,
    { code: 'ISAA', label_ar: A.isaa, label_fr: F.isaa, amount: c.indemnities.isaa, kind: 'earning' },
    { keepZero: true },
  );
  push(
    lines,
    { code: 'IFS', label_ar: A.ifs, label_fr: F.ifs, amount: c.indemnities.ifs, kind: 'earning' },
    { keepZero: true },
  );
  push(
    lines,
    {
      code: 'RENDEMENT',
      label_ar: A.rendement,
      label_fr: F.rendement,
      amount: c.rendementMensuel,
      kind: 'earning',
    },
    { keepZero: true },
  );
  push(
    lines,
    {
      code: 'NUIS',
      label_ar: A.nuis,
      label_fr: F.nuis,
      amount: c.indemnities.nuisance,
      kind: 'earning',
    },
    { keepZero: true },
  );
  push(
    lines,
    { code: 'IRA', label_ar: A.ira, label_fr: F.ira, amount: c.indemnities.ira, kind: 'earning' },
    { keepZero: true },
  );
  push(
    lines,
    { code: 'SU', label_ar: A.su, label_fr: F.su, amount: c.salaireUnique, kind: 'earning' },
    { keepZero: true },
  );
  push(
    lines,
    { code: 'AF', label_ar: A.af, label_fr: F.af, amount: c.af, kind: 'earning' },
    { keepZero: true },
  );
  push(
    lines,
    { code: 'MAJ', label_ar: A.maj, label_fr: F.maj, amount: c.majoration, kind: 'earning' },
    { keepZero: true },
  );

  const totalGross = round2(
    c.sb +
      c.iep +
      c.primePoste +
      c.indemnities.ifc +
      c.indemnities.isaa +
      c.indemnities.ifs +
      c.indemnities.ira +
      c.indemnities.nuisance +
      c.rendementMensuel +
      c.salaireUnique +
      c.af +
      c.majoration,
  );
  lines.push({
    code: 'TOTAL_GROSS',
    label_ar: A.totalGross,
    label_fr: F.totalGross,
    amount: totalGross,
    kind: 'total',
  });

  push(
    lines,
    { code: 'IRG', label_ar: A.irg, label_fr: F.irg, amount: c.irg, kind: 'deduction' },
    { keepZero: true },
  );
  push(
    lines,
    { code: 'CNAS', label_ar: A.cnas, label_fr: F.cnas, amount: c.ss, kind: 'deduction' },
    { keepZero: true },
  );
  push(
    lines,
    {
      code: 'MUT',
      label_ar: A.mutuelle,
      label_fr: F.mutuelle,
      amount: c.mutuelle,
      kind: 'deduction',
    },
    { keepZero: true },
  );
  push(
    lines,
    {
      code: 'OS',
      label_ar: A.os,
      label_fr: F.os,
      amount: c.oeuvreSocial,
      kind: 'deduction',
    },
    { keepZero: true },
  );
  const otherDed = round2(c.autresPrelevements + c.absenceDeduction);
  push(
    lines,
    { code: 'OTHER', label_ar: A.other, label_fr: F.other, amount: otherDed, kind: 'deduction' },
    { keepZero: true },
  );

  const totalDed = round2(c.ss + c.irg + c.mutuelle + c.oeuvreSocial + otherDed);
  lines.push({
    code: 'TOTAL_DED',
    label_ar: A.totalDed,
    label_fr: F.totalDed,
    amount: totalDed,
    kind: 'total',
  });
  lines.push({
    code: 'NET',
    label_ar: A.net,
    label_fr: F.net,
    amount: round2(c.net),
    kind: 'net',
  });

  const mm = opts.month;
  const yy = opts.year;

  return {
    year: yy,
    month: mm,
    periodLabel_ar: `${MONTHS_AR[mm] ?? mm} ${yy}`,
    periodLabel_fr: `${MONTHS_FR[mm] ?? mm} ${yy}`,
    employee: opts.employee,
    org,
    lines,
    net: round2(c.net),
    totalGross,
    totalDed,
    legacyFr3: opts.legacyFr3 ?? 'paie_print.fr3',
  };
}

/** Multi-page month bulletins (legacy fiche_paie → r_paie_mensuelle / r_paie_all). */
export function buildBulletinDocuments(
  items: Array<{
    calc: PayslipCalcResult;
    employee: BulletinEmployeeInfo;
  }>,
  opts: {
    year: number;
    month: number;
    org?: Partial<OrgHeader>;
    /** Default r_paie_mensuelle.fr3; use r_paie_all.fr3 for unfiltered “all slips”. */
    legacyFr3?: string;
  },
): BulletinDocument[] {
  return items.map((item) =>
    buildBulletinDocument({
      ...item,
      year: opts.year,
      month: opts.month,
      org: opts.org,
      legacyFr3: opts.legacyFr3 ?? 'r_paie_mensuelle.fr3',
    }),
  );
}
