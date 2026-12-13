/**
 * Epic EFF — État des effectifs (budget prep, décret 20-387 spirit).
 * Headcount by grade × titulaire/contractuel from a payroll month.
 */
import { payrollMonthNameAr, payrollMonthNameFr } from './payrollMonthNames';

export interface EffectifPersonInput {
  gradeLabel: string;
  isContractuel: boolean;
}

export interface EffectifRow {
  lineNo: number;
  gradeLabel: string;
  titulaire: number;
  contractuel: number;
  total: number;
}

export interface EffectifDocument {
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  programCodes: string;
  chapitre: string;
  rows: EffectifRow[];
  totalTitulaire: number;
  totalContractuel: number;
  totalAll: number;
  title_ar: string;
  title_fr: string;
}

function todayPrint(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

/** Aggregate headcount by grade. */
export function buildEtatEffectifs(opts: {
  people: EffectifPersonInput[];
  year: number;
  month: number;
  ordonnateurCode?: string;
  programCodes?: string;
  chapitre?: string;
  printDate?: string;
}): EffectifDocument | null {
  if (opts.people.length === 0) return null;

  const byGrade = new Map<string, { titulaire: number; contractuel: number }>();
  for (const p of opts.people) {
    const g = (p.gradeLabel ?? '').trim() || '—';
    const cur = byGrade.get(g) ?? { titulaire: 0, contractuel: 0 };
    if (p.isContractuel) cur.contractuel += 1;
    else cur.titulaire += 1;
    byGrade.set(g, cur);
  }

  const keys = [...byGrade.keys()].sort((a, b) => a.localeCompare(b, 'ar'));
  const rows: EffectifRow[] = keys.map((gradeLabel, i) => {
    const c = byGrade.get(gradeLabel)!;
    return {
      lineNo: i + 1,
      gradeLabel,
      titulaire: c.titulaire,
      contractuel: c.contractuel,
      total: c.titulaire + c.contractuel,
    };
  });

  const totalTitulaire = rows.reduce((s, r) => s + r.titulaire, 0);
  const totalContractuel = rows.reduce((s, r) => s + r.contractuel, 0);
  const period = `${payrollMonthNameAr(opts.month)} ${opts.year}`;

  return {
    year: opts.year,
    month: opts.month,
    printDate: opts.printDate ?? todayPrint(),
    ordonnateurCode: opts.ordonnateurCode ?? '107413',
    programCodes: opts.programCodes ?? '',
    chapitre: opts.chapitre ?? '',
    rows,
    totalTitulaire,
    totalContractuel,
    totalAll: totalTitulaire + totalContractuel,
    title_ar: `حالة تعداد الموظفين — ${period}`,
    title_fr: `État des effectifs — ${period}`,
  };
}
