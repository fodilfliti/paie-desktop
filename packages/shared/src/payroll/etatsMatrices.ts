/**
 * Epic EM — États matrices (initiale / complémentaire) from payroll month.
 * Practical Instruction-1995-style lists (not pixel FR3 until samples).
 */
import { payrollMonthNameAr, payrollMonthNameFr } from './payrollMonthNames';

export type MatrixChangeKind = 'stable' | 'entree' | 'sortie' | 'regularisation';

export interface MatrixSlipInput {
  employeeId: string;
  matricule: string;
  fullName: string;
  gradeLabel: string;
  familyStatus: string;
  childrenCount: number;
  isContractuel: boolean;
  salairePrincipal: number;
  totalPrimes: number;
  baseImposable: number;
  ss: number;
  irg: number;
  net: number;
}

export interface MatrixRow {
  lineNo: number;
  matricule: string;
  fullName: string;
  gradeLabel: string;
  familyStatus: string;
  childrenCount: number;
  workerKind_ar: string;
  workerKind_fr: string;
  salairePrincipal: number;
  totalPrimes: number;
  baseImposable: number;
  ss: number;
  irg: number;
  net: number;
  changeKind: MatrixChangeKind;
  changeLabel_ar: string;
  changeLabel_fr: string;
}

export interface MatrixDocument {
  kind: 'initiale' | 'complementaire';
  year: number;
  month: number;
  priorYear: number | null;
  priorMonth: number | null;
  printDate: string;
  ordonnateurCode: string;
  rows: MatrixRow[];
  headcount: number;
  totalSp: number;
  totalPrimes: number;
  totalBase: number;
  totalSs: number;
  totalIrg: number;
  totalNet: number;
  title_ar: string;
  title_fr: string;
  /** LOLF path from Admin Trésor (BUD) */
  programCodes: string;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function todayPrint(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function changeLabels(kind: MatrixChangeKind): { ar: string; fr: string } {
  if (kind === 'entree') return { ar: 'دخول', fr: 'Entrée' };
  if (kind === 'sortie') return { ar: 'خروج', fr: 'Sortie' };
  if (kind === 'regularisation') return { ar: 'تسوية', fr: 'Régularisation' };
  return { ar: '—', fr: '—' };
}

function toRow(s: MatrixSlipInput, lineNo: number, kind: MatrixChangeKind): MatrixRow {
  const lab = changeLabels(kind);
  return {
    lineNo,
    matricule: s.matricule,
    fullName: s.fullName,
    gradeLabel: s.gradeLabel,
    familyStatus: s.familyStatus,
    childrenCount: s.childrenCount,
    workerKind_ar: s.isContractuel ? 'متعاقد' : 'مرسم',
    workerKind_fr: s.isContractuel ? 'Contractuel' : 'Titulaire',
    salairePrincipal: round2(s.salairePrincipal),
    totalPrimes: round2(s.totalPrimes),
    baseImposable: round2(s.baseImposable),
    ss: round2(s.ss),
    irg: round2(s.irg),
    net: round2(s.net),
    changeKind: kind,
    changeLabel_ar: lab.ar,
    changeLabel_fr: lab.fr,
  };
}

function totals(rows: MatrixRow[]) {
  return {
    headcount: rows.length,
    totalSp: round2(rows.reduce((a, r) => a + r.salairePrincipal, 0)),
    totalPrimes: round2(rows.reduce((a, r) => a + r.totalPrimes, 0)),
    totalBase: round2(rows.reduce((a, r) => a + r.baseImposable, 0)),
    totalSs: round2(rows.reduce((a, r) => a + r.ss, 0)),
    totalIrg: round2(rows.reduce((a, r) => a + r.irg, 0)),
    totalNet: round2(rows.reduce((a, r) => a + r.net, 0)),
  };
}

function sortSlips(slips: MatrixSlipInput[]): MatrixSlipInput[] {
  return [...slips].sort((a, b) => {
    const g = a.gradeLabel.localeCompare(b.gradeLabel, 'ar');
    if (g !== 0) return g;
    return a.fullName.localeCompare(b.fullName, 'ar');
  });
}

/** Matrice initiale — all workers on the month. */
export function buildMatriceInitiale(opts: {
  slips: MatrixSlipInput[];
  year: number;
  month: number;
  ordonnateurCode?: string;
  printDate?: string;
  programCodes?: string;
}): MatrixDocument | null {
  if (opts.slips.length === 0) return null;
  const rows = sortSlips(opts.slips).map((s, i) => toRow(s, i + 1, 'stable'));
  const T = totals(rows);
  return {
    kind: 'initiale',
    year: opts.year,
    month: opts.month,
    priorYear: null,
    priorMonth: null,
    printDate: opts.printDate ?? todayPrint(),
    ordonnateurCode: opts.ordonnateurCode ?? '107413',
    rows,
    ...T,
    title_ar: `الحالة المصفوفة الأولية — ${payrollMonthNameAr(opts.month)} ${opts.year}`,
    title_fr: `État matrice initiale — ${payrollMonthNameFr(opts.month)} ${opts.year}`,
    programCodes: opts.programCodes ?? '',
  };
}

function amountKey(s: MatrixSlipInput): string {
  return [
    round2(s.salairePrincipal),
    round2(s.totalPrimes),
    round2(s.baseImposable),
    round2(s.ss),
    round2(s.irg),
    round2(s.net),
  ].join('|');
}

/**
 * Matrice complémentaire — entrées / sorties / régularisations vs prior month.
 * Prior empty → all current are entrées.
 */
export function buildMatriceComplementaire(opts: {
  current: MatrixSlipInput[];
  prior: MatrixSlipInput[];
  year: number;
  month: number;
  priorYear: number;
  priorMonth: number;
  ordonnateurCode?: string;
  printDate?: string;
  programCodes?: string;
}): MatrixDocument | null {
  const curMap = new Map(opts.current.map((s) => [s.employeeId, s]));
  const priorMap = new Map(opts.prior.map((s) => [s.employeeId, s]));
  const rows: MatrixRow[] = [];

  for (const s of sortSlips(opts.current)) {
    const prev = priorMap.get(s.employeeId);
    if (!prev) {
      rows.push(toRow(s, 0, 'entree'));
    } else if (amountKey(prev) !== amountKey(s)) {
      rows.push(toRow(s, 0, 'regularisation'));
    }
  }
  for (const s of sortSlips(opts.prior)) {
    if (!curMap.has(s.employeeId)) {
      rows.push(toRow(s, 0, 'sortie'));
    }
  }

  if (rows.length === 0) {
    // No changes — still return a document with note row count 0? null is clearer.
    return null;
  }

  rows.forEach((r, i) => {
    r.lineNo = i + 1;
  });
  const Tall = totals(rows);

  return {
    kind: 'complementaire',
    year: opts.year,
    month: opts.month,
    priorYear: opts.priorYear,
    priorMonth: opts.priorMonth,
    printDate: opts.printDate ?? todayPrint(),
    ordonnateurCode: opts.ordonnateurCode ?? '107413',
    rows,
    ...Tall,
    headcount: rows.length,
    title_ar: `الحالة المصفوفة التكميلية — ${payrollMonthNameAr(opts.month)} ${opts.year} (مقابل ${payrollMonthNameAr(opts.priorMonth)} ${opts.priorYear})`,
    title_fr: `État matrice complémentaire — ${payrollMonthNameFr(opts.month)} ${opts.year} (vs ${payrollMonthNameFr(opts.priorMonth)} ${opts.priorYear})`,
    programCodes: opts.programCodes ?? '',
  };
}

export interface FicheEngagementDocument {
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  chapitre: string;
  /** Primary article (salary) — also shown as articleSalaryCode */
  article: string;
  articleSalaryCode: string;
  articleIndemnityCode: string;
  articleFamilyCode: string;
  programCodes: string;
  headcount: number;
  totalSp: number;
  totalPrimes: number;
  totalBase: number;
  totalSs: number;
  totalIrg: number;
  totalNet: number;
  title_ar: string;
  title_fr: string;
}

/** Fiche d'engagement from matrix totals + Admin Trésor imputation (BUD). */
export function buildFicheEngagement(opts: {
  year: number;
  month: number;
  headcount: number;
  totalSp: number;
  totalPrimes: number;
  totalBase: number;
  totalSs: number;
  totalIrg: number;
  totalNet: number;
  ordonnateurCode?: string;
  chapitre?: string;
  article?: string;
  articleSalaryCode?: string;
  articleIndemnityCode?: string;
  articleFamilyCode?: string;
  programCodes?: string;
  printDate?: string;
}): FicheEngagementDocument | null {
  if (opts.headcount <= 0) return null;
  const article = opts.article ?? opts.articleSalaryCode ?? '………';
  return {
    year: opts.year,
    month: opts.month,
    printDate: opts.printDate ?? todayPrint(),
    ordonnateurCode: opts.ordonnateurCode ?? '107413',
    chapitre: opts.chapitre ?? '………',
    article,
    articleSalaryCode: opts.articleSalaryCode ?? article,
    articleIndemnityCode: opts.articleIndemnityCode ?? '………',
    articleFamilyCode: opts.articleFamilyCode ?? '………',
    programCodes: opts.programCodes ?? '',
    headcount: opts.headcount,
    totalSp: round2(opts.totalSp),
    totalPrimes: round2(opts.totalPrimes),
    totalBase: round2(opts.totalBase),
    totalSs: round2(opts.totalSs),
    totalIrg: round2(opts.totalIrg),
    totalNet: round2(opts.totalNet),
    title_ar: `بطاقة الالتزام — رواتب ${payrollMonthNameAr(opts.month)} ${opts.year}`,
    title_fr: `Fiche d’engagement — salaires ${payrollMonthNameFr(opts.month)} ${opts.year}`,
  };
}
