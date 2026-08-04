/**
 * R2 — Mandat récap Trésorerie (summary: brut by article, retenues, net).
 * Matches continuous-form pack used at wilaya Trésor (Tlemcen samples).
 */
import type { PayslipCalcResult } from './engine';
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import {
  DEFAULT_TRESOR_META,
  type TresorMeta,
  type TresorPackOptions,
} from '../config/tresorSettings';
import { CNAS_SS_EMPLOYER_RATE } from './cnasFr3';
import { paymentChannelOf } from './paymentChannel';

export interface TresorRecapSlipInput {
  calc: PayslipCalcResult;
  paymentMethodCode: string | null | undefined;
  isContractuel: boolean;
  oeuvreSocial?: number;
}

export interface TresorRecapDocument {
  year: number;
  month: number;
  mandatNo: string;
  mandatDate: string;
  printDate: string;
  paymentMode: string;
  beneficiaryCount: number;
  subject_ar: string;
  subject_fr: string;
  org: OrgHeader;
  meta: TresorMeta;
  /** Gross split by configurable article codes */
  articleSalary: number;
  articleIndemnity: number;
  articleFamily: number;
  gross: number;
  ssEmployee: number;
  ssEmployer: number;
  irg: number;
  oeuvreSocial: number;
  mutuelle: number;
  otherDed: number;
  totalRetenues: number;
  net: number;
  netCcp: number;
  netTresor: number;
  netBanks: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function padMandat(n: string): string {
  const d = String(n).replace(/\D/g, '') || '0';
  return d.padStart(3, '0').slice(-3);
}

function familyAlloc(c: PayslipCalcResult): number {
  return round2((c.af ?? 0) + (c.salaireUnique ?? 0) + (c.majoration ?? 0));
}

export function buildTresorMandatRecap(opts: {
  slips: TresorRecapSlipInput[];
  org?: OrgHeader;
  meta?: TresorMeta;
  pack: TresorPackOptions;
}): TresorRecapDocument | null {
  const slips = opts.slips;
  if (slips.length === 0) return null;

  const org = opts.org ?? DEFAULT_ORG_HEADER;
  const meta = opts.meta ?? DEFAULT_TRESOR_META;
  const pack = opts.pack;

  let articleSalary = 0;
  let articleIndemnity = 0;
  let articleFamily = 0;
  let ssEmployee = 0;
  let irg = 0;
  let oeuvreSocial = 0;
  let mutuelle = 0;
  let otherDed = 0;
  let net = 0;
  let netCcp = 0;
  let netTresor = 0;
  let netBanks = 0;
  let baseImposable = 0;

  for (const s of slips) {
    const c = s.calc;
    const sp = c.salairePrincipal ?? 0;
    const primes = c.totalPrimes ?? 0;
    const fam = familyAlloc(c);
    articleSalary = round2(articleSalary + sp);
    articleIndemnity = round2(articleIndemnity + primes);
    articleFamily = round2(articleFamily + fam);
    ssEmployee = round2(ssEmployee + (c.ss ?? 0));
    irg = round2(irg + (c.irg ?? 0));
    oeuvreSocial = round2(oeuvreSocial + (s.oeuvreSocial ?? c.oeuvreSocial ?? 0));
    mutuelle = round2(mutuelle + (c.mutuelle ?? 0));
    otherDed = round2(
      otherDed + (c.autresPrelevements ?? 0) + (c.absenceDeduction ?? 0),
    );
    net = round2(net + (c.net ?? 0));
    baseImposable = round2(baseImposable + (c.baseImposable ?? 0));
    const ch = paymentChannelOf(s.paymentMethodCode);
    if (ch === 'CCP') netCcp = round2(netCcp + (c.net ?? 0));
    else if (ch === 'TRESOR') netTresor = round2(netTresor + (c.net ?? 0));
    else netBanks = round2(netBanks + (c.net ?? 0));
  }

  if (articleSalary === 0 && baseImposable > 0) {
    articleSalary = baseImposable;
    articleIndemnity = 0;
  }

  const ssEmployer = round2(baseImposable * CNAS_SS_EMPLOYER_RATE);
  const grossFromArticles = round2(articleSalary + articleIndemnity + articleFamily);
  const gross = grossFromArticles > 0 ? grossFromArticles : baseImposable;
  const totalRetenues = round2(ssEmployee + irg + oeuvreSocial + mutuelle + otherDed);

  const month = pack.month;
  const year = pack.year;
  const subject_ar = pack.subject_ar ?? `دفع مرتب شهر ${month} ${year}`;
  const subject_fr = pack.subject_fr ?? `Paiement salaires ${month}/${year}`;

  const today = new Date();
  const printDate = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;

  return {
    year,
    month,
    mandatNo: padMandat(pack.mandatNo),
    mandatDate: pack.mandatDate || printDate,
    printDate,
    paymentMode: pack.paymentMode ?? 'Bancaire',
    beneficiaryCount: slips.length,
    subject_ar,
    subject_fr,
    org,
    meta,
    articleSalary,
    articleIndemnity,
    articleFamily,
    gross,
    ssEmployee,
    ssEmployer,
    irg,
    oeuvreSocial,
    mutuelle,
    otherDed,
    totalRetenues,
    net,
    netCcp,
    netTresor,
    netBanks,
    amountInWords_ar: amountInWords(gross, 'ar'),
    amountInWords_fr: amountInWords(gross, 'fr'),
  };
}
