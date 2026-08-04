/**
 * DECL3 — G50-style IRG remittance summary (practical).
 */
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { buildSpreadsheetMlWorkbook } from './spreadsheetMl';

export interface DeclarationG50Document {
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  org: OrgHeader;
  headcount: number;
  totalBase: number;
  totalIrg: number;
  totalSs: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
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

export function buildDeclarationG50Document(opts: {
  year: number;
  month: number;
  headcount: number;
  totalBase: number;
  totalIrg: number;
  totalSs?: number;
  org?: Partial<OrgHeader>;
  ordonnateurCode?: string;
  printDate?: string;
}): DeclarationG50Document | null {
  if (opts.headcount <= 0) return null;
  const totalIrg = round2(opts.totalIrg);
  const totalBase = round2(opts.totalBase);
  const totalSs = round2(opts.totalSs ?? 0);
  return {
    year: opts.year,
    month: opts.month,
    printDate: opts.printDate ?? todayPrint(),
    ordonnateurCode: opts.ordonnateurCode ?? '107413',
    org: { ...DEFAULT_ORG_HEADER, ...opts.org },
    headcount: opts.headcount,
    totalBase,
    totalIrg,
    totalSs,
    amountInWords_ar: amountInWords(totalIrg, 'ar'),
    amountInWords_fr: amountInWords(totalIrg, 'fr'),
    title_ar: 'ملخص اقتطاع IRG (نمط G50)',
    title_fr: 'Récapitulatif retenue IRG (style G50)',
  };
}

export function buildDeclarationG50Excel(doc: DeclarationG50Document): {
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
    ['Total base imposable', doc.totalBase],
    ['Total SS employee', doc.totalSs],
    ['Total IRG (à verser)', doc.totalIrg],
    ['Amount in words (FR)', doc.amountInWords_fr],
  ];
  return {
    text: buildSpreadsheetMlWorkbook('G50', rows),
    filename: `G50_IRG_${period}_${doc.ordonnateurCode}.xls`,
  };
}
