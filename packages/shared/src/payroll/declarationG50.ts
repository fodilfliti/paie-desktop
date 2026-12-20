/**
 * DECL3 — G50 GN50A IRG remittance on legacy impots.jpg overlay.
 */
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { payrollMonthNameFr } from './payrollMonthNames';

/**
 * Série G. N° 50 A (2001) — subset of G50.
 * Not the later G50 (C1A11, E1L30/L40, TVA, acomptes IBS, …).
 * Payroll fills only table 4 / E1L20; other G50A lines stay empty.
 */
export const G50A_TABLE1_TAP = [
  { code: 'C 1 A 12', nature: 'Affaires bénéficiant d’une réfaction de 40 %', taux: '2,55 %' },
  { code: 'C 1 A 13', nature: 'Affaires sans réfaction', taux: '' },
  { code: 'C 1 A 14', nature: 'Affaires exonérées', taux: '' },
  { code: 'C 1 A 20', nature: 'Recettes professionnelles', taux: '6,05 %' },
] as const;

export const G50A_TABLE3_VF = [
  { code: 'C 1 C 10', nature: 'Salaires, traitements, indemnités et rémunérations diverses', taux: '6 %' },
  { code: 'C 1 A 20', nature: 'Pensions et rentes viagères', taux: '3 %' },
] as const;

export const G50A_TABLE4_IRG = [
  { code: 'E 1 L 20', nature: 'IRG / Traitements, salaires, pensions et rentes viagères', taux: 'Barème', fill: 'irg' as const },
  { code: 'E 1 L 70', nature: 'IRG / Honoraires versés aux professions libérales', taux: '20 %' },
  { code: 'E 1 L 80', nature: 'IRG / Autres retenues à la source', taux: '' },
  { code: 'E 1 M 20', nature: 'IBS / Entreprises étrangères non installées (construction)', taux: '8 %' },
  { code: 'E 1 M 30', nature: 'IBS / Entreprises étrangères non installées (prest. services)', taux: '18 %' },
] as const;

export const G50A_RECAP = [
  { code: '1', nature: 'TAP', compte: 'C/500026/A', fill: 'none' as const },
  { code: '3', nature: 'VF', compte: 'C/500026/C', fill: 'none' as const },
  { code: '4/1', nature: 'IRG / Salaires', compte: 'C/201001/L2', fill: 'irg' as const },
  { code: '4/2', nature: 'IRG / Autres ret. source', compte: 'G/201001/L3 à L5', fill: 'none' as const },
  { code: '4/3', nature: 'IBS / Retenues à la source', compte: 'C/201001/M2 et 3', fill: 'none' as const },
] as const;

export interface DeclarationG50Document {
  year: number;
  month: number;
  monthNameFr: string;
  printDate: string;
  ordonnateurCode: string;
  org: OrgHeader;
  headcount: number;
  totalBase: number;
  totalIrg: number;
  totalSs: number;
  nif: string;
  taxpayer_ar: string;
  activity_ar: string;
  address_ar: string;
  wilaya_fr: string;
  inspection_fr: string;
  recette_fr: string;
  commune_fr: string;
  amountInWords_ar: string;
  amountInWords_fr: string;
  article: string;
  codeActivity: string;
  quittanceNo: string;
  /**
   * Trésor dossier hawala / رقم الحوالة (same value as quittance when printed from dossier).
   * Shown prominently on G50A print.
   */
  mandatNo: string;
  paymentMode: string;
  workerType: string;
  /** Injected at print time (base64 data URL of g50-impots.jpg). */
  templateDataUrl?: string;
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
  nif?: string;
  taxpayer_ar?: string;
  activity_ar?: string;
  address_ar?: string;
  wilaya_fr?: string;
  inspection_fr?: string;
  recette_fr?: string;
  commune_fr?: string;
  quittanceNo?: string;
  /** رقم الحوالة — dossier hawala (preferred over quittance for display). */
  mandatNo?: string;
  paymentMode?: string;
  workerType?: string;
  templateDataUrl?: string;
}): DeclarationG50Document | null {
  if (opts.headcount <= 0) return null;
  const totalIrg = round2(opts.totalIrg);
  const totalBase = round2(opts.totalBase);
  const totalSs = round2(opts.totalSs ?? 0);
  const org = { ...DEFAULT_ORG_HEADER, ...opts.org } as OrgHeader;
  const mandatNo = String(opts.mandatNo ?? opts.quittanceNo ?? '').trim();

  return {
    year: opts.year,
    month: opts.month,
    monthNameFr: payrollMonthNameFr(opts.month),
    printDate: opts.printDate ?? todayPrint(),
    ordonnateurCode: opts.ordonnateurCode ?? '107413',
    org,
    headcount: opts.headcount,
    totalBase,
    totalIrg,
    totalSs,
    nif: (opts.nif ?? org.g50_nif ?? '').trim(),
    // Taxpayer = the office itself («مديرية …»), not its director («مدير …»).
    taxpayer_ar: opts.taxpayer_ar ?? (org.office_ar ?? '').trim(),
    activity_ar: opts.activity_ar ?? org.g50_activity_ar,
    address_ar: opts.address_ar ?? org.g50_address_ar,
    wilaya_fr: opts.wilaya_fr ?? org.place_fr,
    inspection_fr: opts.inspection_fr ?? org.g50_inspection_fr,
    recette_fr: opts.recette_fr ?? org.g50_recette_fr,
    commune_fr: opts.commune_fr ?? org.place_fr,
    article: org.g50_article,
    codeActivity: org.g50_code_activity,
    quittanceNo: opts.quittanceNo ?? mandatNo,
    mandatNo,
    paymentMode: opts.paymentMode ?? '',
    workerType: opts.workerType ?? '',
    amountInWords_ar: amountInWords(totalIrg, 'ar'),
    amountInWords_fr: amountInWords(totalIrg, 'fr'),
    templateDataUrl: opts.templateDataUrl,
  };
}
