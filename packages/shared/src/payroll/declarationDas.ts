/**
 * DECL2 — DAS annuelle (practical annual salary declaration aggregate).
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { buildSpreadsheetMlWorkbook } from './spreadsheetMl';

export interface DeclarationDasMonthInput {
  employeeId: string;
  matricule: string;
  fullName: string;
  month: number;
  baseImposable: number;
  irg: number;
  ss: number;
  isContractuel: boolean;
}

export interface DeclarationDasRow {
  lineNo: number;
  matricule: string;
  fullName: string;
  workerKind_ar: string;
  workerKind_fr: string;
  monthsPresent: number;
  totalBase: number;
  totalIrg: number;
  totalSs: number;
}

export interface DeclarationDasDocument {
  year: number;
  printDate: string;
  ordonnateurCode: string;
  org: OrgHeader;
  rows: DeclarationDasRow[];
  headcount: number;
  totalBase: number;
  totalIrg: number;
  totalSs: number;
  title_ar: string;
  title_fr: string;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function todayPrint(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export function buildDeclarationDasDocument(opts: {
  slips: DeclarationDasMonthInput[];
  year: number;
  org?: Partial<OrgHeader>;
  ordonnateurCode?: string;
  printDate?: string;
}): DeclarationDasDocument | null {
  if (opts.slips.length === 0) return null;

  type Acc = {
    matricule: string;
    fullName: string;
    isContractuel: boolean;
    months: Set<number>;
    totalBase: number;
    totalIrg: number;
    totalSs: number;
  };
  const byEmp = new Map<string, Acc>();
  for (const s of opts.slips) {
    const key = s.employeeId || s.matricule || s.fullName;
    let a = byEmp.get(key);
    if (!a) {
      a = {
        matricule: s.matricule,
        fullName: s.fullName,
        isContractuel: s.isContractuel,
        months: new Set(),
        totalBase: 0,
        totalIrg: 0,
        totalSs: 0,
      };
      byEmp.set(key, a);
    }
    a.months.add(s.month);
    a.totalBase = round2(a.totalBase + s.baseImposable);
    a.totalIrg = round2(a.totalIrg + s.irg);
    a.totalSs = round2(a.totalSs + s.ss);
    if (s.fullName.trim()) a.fullName = s.fullName;
    if (s.matricule.trim()) a.matricule = s.matricule;
  }

  const rows: DeclarationDasRow[] = [...byEmp.values()]
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'ar'))
    .map((a, i) => ({
      lineNo: i + 1,
      matricule: a.matricule,
      fullName: a.fullName,
      workerKind_ar: a.isContractuel ? 'متعاقد' : 'مرسم',
      workerKind_fr: a.isContractuel ? 'Contractuel' : 'Titulaire',
      monthsPresent: a.months.size,
      totalBase: a.totalBase,
      totalIrg: a.totalIrg,
      totalSs: a.totalSs,
    }));

  const totalBase = round2(rows.reduce((s, r) => s + r.totalBase, 0));
  const totalIrg = round2(rows.reduce((s, r) => s + r.totalIrg, 0));
  const totalSs = round2(rows.reduce((s, r) => s + r.totalSs, 0));

  return {
    year: opts.year,
    printDate: opts.printDate ?? todayPrint(),
    ordonnateurCode: opts.ordonnateurCode ?? '107413',
    org: { ...DEFAULT_ORG_HEADER, ...opts.org },
    rows,
    headcount: rows.length,
    totalBase,
    totalIrg,
    totalSs,
    title_ar: `التصريح السنوي بالأجور (DAS) — ${opts.year}`,
    title_fr: `Déclaration annuelle des salaires (DAS) — ${opts.year}`,
  };
}

export function buildDeclarationDasExcel(doc: DeclarationDasDocument): {
  text: string;
  filename: string;
} {
  const rows = [
    [doc.title_fr],
    ['Year', doc.year],
    ['Ordonnateur', doc.ordonnateurCode],
    ['Print date', doc.printDate],
    ['Headcount', doc.headcount],
    ['Total base', doc.totalBase],
    ['Total IRG', doc.totalIrg],
    ['Total SS', doc.totalSs],
    [],
    [
      'N',
      'Matricule',
      'Nom',
      'Type',
      'Mois',
      'Base imposable',
      'IRG',
      'SS',
    ],
    ...doc.rows.map((r) => [
      r.lineNo,
      r.matricule,
      r.fullName,
      r.workerKind_fr,
      r.monthsPresent,
      r.totalBase,
      r.totalIrg,
      r.totalSs,
    ]),
  ];
  return {
    text: buildSpreadsheetMlWorkbook('DAS', rows),
    filename: `DAS_${doc.year}_${doc.ordonnateurCode}.xls`,
  };
}
