/**
 * DECL1 — État IRG salaires (301 bis / G29-style practical list).
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { buildSpreadsheetMlWorkbook } from './spreadsheetMl';

export interface Declaration301SlipInput {
  matricule: string;
  fullName: string;
  baseImposable: number;
  irg: number;
  isContractuel: boolean;
}

export interface Declaration301Row {
  lineNo: number;
  matricule: string;
  fullName: string;
  workerKind_ar: string;
  workerKind_fr: string;
  baseImposable: number;
  irg: number;
}

export interface Declaration301Document {
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  org: OrgHeader;
  rows: Declaration301Row[];
  headcount: number;
  totalBase: number;
  totalIrg: number;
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

export function buildDeclaration301Document(opts: {
  slips: Declaration301SlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  ordonnateurCode?: string;
  printDate?: string;
}): Declaration301Document | null {
  if (opts.slips.length === 0) return null;

  const sorted = [...opts.slips].sort((a, b) =>
    a.fullName.localeCompare(b.fullName, 'ar'),
  );
  const rows: Declaration301Row[] = sorted.map((s, i) => ({
    lineNo: i + 1,
    matricule: s.matricule,
    fullName: s.fullName,
    workerKind_ar: s.isContractuel ? 'متعاقد' : 'مرسم',
    workerKind_fr: s.isContractuel ? 'Contractuel' : 'Titulaire',
    baseImposable: round2(s.baseImposable),
    irg: round2(s.irg),
  }));
  const totalBase = round2(rows.reduce((a, r) => a + r.baseImposable, 0));
  const totalIrg = round2(rows.reduce((a, r) => a + r.irg, 0));

  return {
    year: opts.year,
    month: opts.month,
    printDate: opts.printDate ?? todayPrint(),
    ordonnateurCode: opts.ordonnateurCode ?? '107413',
    org: { ...DEFAULT_ORG_HEADER, ...opts.org },
    rows,
    headcount: rows.length,
    totalBase,
    totalIrg,
    title_ar: 'حالة الضريبة على الدخل (301 مكرر / G29)',
    title_fr: 'État IRG salaires (301 bis / G29)',
  };
}

export function buildDeclaration301Excel(doc: Declaration301Document): {
  text: string;
  filename: string;
} {
  const period = `${String(doc.month).padStart(2, '0')}-${doc.year}`;
  const rows = [
    [doc.title_fr],
    ['Period', period],
    ['Ordonnateur', doc.ordonnateurCode],
    ['Print date', doc.printDate],
    ['Headcount', doc.headcount],
    ['Total base', doc.totalBase],
    ['Total IRG', doc.totalIrg],
    [],
    ['N', 'Matricule', 'Nom', 'Type', 'Base imposable', 'IRG'],
    ...doc.rows.map((r) => [
      r.lineNo,
      r.matricule,
      r.fullName,
      r.workerKind_fr,
      r.baseImposable,
      r.irg,
    ]),
  ];
  return {
    text: buildSpreadsheetMlWorkbook('301bis', rows),
    filename: `301bis_${period}_${doc.ordonnateurCode}.xls`,
  };
}
