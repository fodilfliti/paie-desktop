/**
 * R2 — Mandat T1 Trésorerie (Excel حوالة الدفع T1 layout).
 * Slice summary: dual-column budget table + net à payer.
 */
import type { PayslipCalcResult } from './engine';
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import {
  DEFAULT_TRESOR_META,
  tresorPayArticlesForKind,
  type TresorMeta,
  type TresorPackOptions,
} from '../config/tresorSettings';
import { CNAS_SS_EMPLOYER_RATE } from './cnasFr3';
import { payrollSubjectAr, payrollSubjectFr } from './payrollMonthNames';
import { paymentChannelOf } from './paymentChannel';

export interface TresorRecapSlipInput {
  calc: PayslipCalcResult;
  paymentMethodCode: string | null | undefined;
  paymentMethodLabel?: string | null;
  bankSortOrder?: number | null;
  isContractuel: boolean;
  oeuvreSocial?: number;
}

/** One row of the Excel T1 dual-amount budget table. */
export interface TresorT1BudgetLine {
  /** Left note (e.g. مرتب شهرجانفي / year) */
  note: string;
  /** Left amount — retenues / taken */
  leftAmount: number;
  beneficiaryAccount: string;
  beneficiaryLabel_ar: string;
  beneficiaryLabel_fr: string;
  /** Right amount — budget credit / imputation */
  rightAmount: number;
  imputation: string;
}

export interface TresorNetChannelLine {
  label: string;
  amount: number;
}

export interface TresorRecapDocument {
  year: number;
  month: number;
  mandatNo: string;
  mandatDate: string;
  printDate: string;
  paymentMode: string;
  beneficiaryCount: number;
  workerKind_ar: string;
  workerKind_fr: string;
  subject_ar: string;
  subject_fr: string;
  org: OrgHeader;
  meta: TresorMeta;
  /** Same R1 column amounts: الرواتب / العلاوات / الزيادات / عائلية / أجر وحيد */
  articleSalary: number;
  articleIndemnity: number;
  articlePoste: number;
  articleFamily: number;
  articleSalaireUnique: number;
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
  /** Per-bank nets when BANKS slice (Excel multi-line net block) */
  netChannelLines: TresorNetChannelLine[];
  /** Excel T1 dual-column budget rows */
  budgetLines: TresorT1BudgetLine[];
  amountInWords_ar: string;
  amountInWords_fr: string;
}

function round2(n: number): number {
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 100) / 100;
}

function padMandat(n: string): string {
  const d = String(n).replace(/\D/g, '') || '0';
  return d.padStart(3, '0').slice(-3);
}

/** T1 القيد الميزانياتي: detail code before `/`, chapter after `/` (11000, 12000, 13000, 15000). */
function t1Imputation(article: string, chapter: string): string {
  const detail = article.split('/')[0]?.trim() || article.trim();
  return `${detail}/${chapter}`;
}

/** R1 المنح العائلية column = AF + majoration. */
function familyAllowColumn(c: PayslipCalcResult): number {
  return round2((c.af ?? 0) + (c.majoration ?? 0));
}

export function buildTresorMandatRecap(opts: {
  slips: TresorRecapSlipInput[];
  org?: OrgHeader;
  meta?: TresorMeta;
  pack: TresorPackOptions;
  /** عدد حالات الدفع — matches R1 pageCount when provided (defaults to slips.length). */
  paymentCount?: number;
}): TresorRecapDocument | null {
  const slips = opts.slips;
  if (slips.length === 0) return null;

  const org = opts.org ?? DEFAULT_ORG_HEADER;
  const meta = opts.meta ?? DEFAULT_TRESOR_META;
  const pack = opts.pack;

  let articleSalary = 0;
  let articleIndemnity = 0;
  let articlePoste = 0;
  let articleFamily = 0;
  let articleSalaireUnique = 0;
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
  const bankNets = new Map<string, number>();
  const bankSortOrders = new Map<string, number>();

  for (const s of slips) {
    const c = s.calc;
    const sp = c.salairePrincipal ?? 0;
    const poste = c.primePoste ?? 0;
    const primes = c.totalPrimes ?? 0;
    // العلاوات التعويضات without double-counting الزيادات (poste)
    const indemnityOnly = Math.max(0, round2(primes - poste));
    articleSalary = round2(articleSalary + sp);
    articleIndemnity = round2(articleIndemnity + indemnityOnly);
    articlePoste = round2(articlePoste + poste);
    articleFamily = round2(articleFamily + familyAllowColumn(c));
    articleSalaireUnique = round2(
      articleSalaireUnique + (c.salaireUnique ?? 0),
    );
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
    else {
      netBanks = round2(netBanks + (c.net ?? 0));
      const lab =
        (s.paymentMethodLabel && String(s.paymentMethodLabel).trim()) ||
        (s.paymentMethodCode && String(s.paymentMethodCode).trim()) ||
        'Banque';
      bankNets.set(lab, round2((bankNets.get(lab) ?? 0) + (c.net ?? 0)));
      const ord =
        s.bankSortOrder != null && Number.isFinite(s.bankSortOrder)
          ? s.bankSortOrder
          : 9999;
      const prevOrd = bankSortOrders.get(lab);
      if (prevOrd === undefined || ord < prevOrd) {
        bankSortOrders.set(lab, ord);
      }
    }
  }

  if (articleSalary === 0 && baseImposable > 0) {
    articleSalary = baseImposable;
    articleIndemnity = 0;
    articlePoste = 0;
  }

  const ssEmployer = round2(baseImposable * CNAS_SS_EMPLOYER_RATE);
  // Same R1 reconstruction: الرواتب + العلاوات + الزيادات + عائلية + أجر وحيد
  const grossFromArticles = round2(
    articleSalary +
      articleIndemnity +
      articlePoste +
      articleFamily +
      articleSalaireUnique,
  );
  const gross = grossFromArticles > 0 ? grossFromArticles : baseImposable;
  const totalRetenues = round2(ssEmployee + irg + oeuvreSocial + mutuelle + otherDed);

  const month = pack.month;
  const year = pack.year;
  const subject_ar =
    pack.subject_ar ?? payrollSubjectAr('دفع مرتب شهر ', month, year);
  const subject_fr =
    pack.subject_fr ?? payrollSubjectFr('Paiement salaires ', month, year);
  const noteMonth = payrollSubjectAr('مرتب شهر ', month, year);

  const payArticles = tresorPayArticlesForKind(
    meta,
    slips[0]?.isContractuel ?? false,
  );
  const articleSalaryCode = t1Imputation(payArticles.article_salary, '11000');
  const articleIndemnityCode = t1Imputation(payArticles.article_indemnity, '12000');
  const articlePosteCode = '13100/13000';

  const budgetLines: TresorT1BudgetLine[] = [
    {
      note: '',
      leftAmount: ssEmployee,
      beneficiaryAccount: meta.cnas_beneficiary_account || '4418100000',
      beneficiaryLabel_ar: 'الضمان الإجتماعي (P,O) CNASAT',
      beneficiaryLabel_fr: 'Sécurité sociale (P,O) CNASAT',
      rightAmount: articleSalary,
      imputation: articleSalaryCode,
    },
    {
      note: '',
      leftAmount: irg,
      beneficiaryAccount: meta.irg_beneficiary_account || '5831000000',
      beneficiaryLabel_ar: 'الضريبة على الدخل الإجمالي (IRG)',
      beneficiaryLabel_fr: 'IRG',
      rightAmount: articleIndemnity,
      imputation: articleIndemnityCode,
    },
    {
      note: noteMonth,
      leftAmount: oeuvreSocial,
      beneficiaryAccount: meta.cos_account || '',
      beneficiaryLabel_ar:
        'لجنة الخدمات الإجتماعية للمواصلات السلكية واللاسلكية',
      beneficiaryLabel_fr: 'Comité des œuvres sociales',
      rightAmount: articlePoste,
      imputation: articlePosteCode,
    },
    {
      note: '',
      leftAmount: round2(mutuelle + otherDed),
      beneficiaryAccount: '4317000000',
      beneficiaryLabel_ar: 'اقتطاع سند التحصيد ( الخصم +العطل المرضية)',
      beneficiaryLabel_fr: 'Retenue titre de perception (absences…)',
      rightAmount: articleFamily,
      imputation: meta.article_family || '15110/15000',
    },
    {
      note: '',
      leftAmount: 0,
      beneficiaryAccount: '7281600000',
      beneficiaryLabel_ar: 'اقتطاع سند التحصيد ( الخصم +العطل المرضية)',
      beneficiaryLabel_fr: 'Retenue titre de perception (absences…)',
      rightAmount: articleSalaireUnique,
      imputation: meta.article_other || '15130/15000',
    },
  ];

  const netChannelLines: TresorNetChannelLine[] = [];
  if (netCcp > 0) netChannelLines.push({ label: 'ح ب ج', amount: netCcp });
  if (netTresor > 0) netChannelLines.push({ label: 'الخزينة', amount: netTresor });
  const sortedBanks = [...bankNets.entries()].sort((a, b) => {
    const oa = bankSortOrders.get(a[0]) ?? 9999;
    const ob = bankSortOrders.get(b[0]) ?? 9999;
    if (oa !== ob) return oa - ob;
    return a[0].localeCompare(b[0]);
  });
  for (const [label, amount] of sortedBanks) {
    if (amount > 0) netChannelLines.push({ label, amount });
  }
  if (netChannelLines.length === 0 && net > 0) {
    netChannelLines.push({ label: pack.paymentMode ?? 'Net', amount: net });
  }

  const mostlyContractuel = slips[0]?.isContractuel ?? false;

  const today = new Date();
  const printDate = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;

  return {
    year,
    month,
    mandatNo: padMandat(pack.mandatNo),
    mandatDate: pack.mandatDate || printDate,
    printDate,
    paymentMode: pack.paymentMode ?? 'Bancaire',
    beneficiaryCount: opts.paymentCount ?? slips.length,
    workerKind_ar: mostlyContractuel ? 'متعاقدين' : 'مرسمين',
    workerKind_fr: mostlyContractuel ? 'Contractuels' : 'Titulaires',
    subject_ar,
    subject_fr,
    org,
    meta,
    articleSalary,
    articleIndemnity,
    articlePoste,
    articleFamily,
    articleSalaireUnique,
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
    netChannelLines,
    budgetLines,
    amountInWords_ar: amountInWords(gross, 'ar'),
    amountInWords_fr: amountInWords(gross, 'fr'),
  };
}
