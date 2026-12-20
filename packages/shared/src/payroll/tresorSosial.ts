/**
 * بيان مساهمة الخدمات الاجتماعية — D:\PAY\SOSIAL\*.QRP
 * Pages: TIT (CCP|TRESOR), TIT BANK, CONTRA.
 */
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { paymentChannelOf } from './paymentChannel';
import { padTresorMandatNo } from './tresorSlices';
import { sortPaymentWorkers } from './sortPaymentWorkers';

export type TresorSosialPageKind = 'tit_treasury' | 'tit_bank' | 'contra';

export interface TresorSosialSlipInput {
  fullName: string;
  indexNo?: number | null;
  degree?: string | number | null;
  postePoints?: number | null;
  oeuvreSocial: number;
  paymentMethodCode: string | null | undefined;
  isContractuel: boolean;
}

export interface TresorSosialRow {
  lineNo: number;
  fullName: string;
  indexNo: string;
  amount: number;
}

export interface TresorSosialDocument {
  pageKind: TresorSosialPageKind;
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  mandatNo: string;
  mandatDate: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  subject_ar: string;
  subject_fr: string;
  committee_ar: string;
  committee_fr: string;
  org: OrgHeader;
  rows: TresorSosialRow[];
  total: number;
  amountInWords_ar: string;
  amountInWords_fr: string;
  headcount: number;
  legacyQrp: string;
}

export const TRESOR_SOSIAL_AR = {
  title: 'دفع مساهمة الخدمات الاجتماعية',
  titleSub: 'النفقات المقيدة على الميزانية العامة للدولة',
  committee: 'لجنة خدمات الاجتماعية لمديرية السلكية — حساب الخزينة',
  mandatNo: 'رقم الحوالة',
  mandatDate: 'تاريخ الحوالة',
  employeesSection: 'السلك',
  subject: 'موضوع النفقة',
  fiscalYear: 'سنة التيسير',
  ordonnateur: 'رمز الآمر بصرف',
  name: 'الاسم و اللقب',
  indexNo: 'الاستدلالي',
  amount: 'المبلغ',
  total: 'المجموع',
  amountWordsPrefix: 'اوقف بمبلغ قدره ',
  employeesTitulaire: 'المرسمين',
  employeesContractuel: 'المتعاقدين',
} as const;

export const TRESOR_SOSIAL_FR = {
  title: 'Cotisation aux œuvres sociales',
  titleSub: 'Dépenses imputées sur le budget général de l’État',
  committee: 'Comité des œuvres sociales — compte Trésor',
  mandatNo: 'N° mandat',
  mandatDate: 'Date du mandat',
  employeesSection: 'Corps',
  subject: 'Objet de la dépense',
  fiscalYear: 'Exercice',
  ordonnateur: 'Code ordonnateur',
  name: 'Nom et prénom',
  indexNo: 'Indice',
  amount: 'Montant',
  total: 'Total',
  amountWordsPrefix: 'Arrêté à ',
  employeesTitulaire: 'Titulaires',
  employeesContractuel: 'Contractuels',
} as const;

export function tresorSosialLabels(locale: 'ar' | 'fr') {
  return locale === 'fr' ? TRESOR_SOSIAL_FR : TRESOR_SOSIAL_AR;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function buildPage(
  slips: TresorSosialSlipInput[],
  opts: {
    pageKind: TresorSosialPageKind;
    year: number;
    month: number;
    org: OrgHeader;
    printDate: string;
    ordonnateurCode: string;
    mandatNo: string;
    mandatDate: string;
    committee_ar?: string;
    committee_fr?: string;
  },
): TresorSosialDocument | null {
  const withOs = sortPaymentWorkers(
    slips.filter((s) => round2(s.oeuvreSocial) > 0),
  );
  if (withOs.length === 0) return null;

  const rows: TresorSosialRow[] = withOs.map((s, i) => ({
    lineNo: i + 1,
    fullName: s.fullName.trim(),
    indexNo:
      s.indexNo != null && Number.isFinite(s.indexNo) ? String(s.indexNo) : '',
    amount: round2(s.oeuvreSocial),
  }));
  const total = round2(rows.reduce((a, r) => a + r.amount, 0));
  const isContra = opts.pageKind === 'contra';
  const legacy =
    opts.pageKind === 'tit_bank'
      ? 'SOSIAL/TIT BANK.QRP'
      : opts.pageKind === 'contra'
        ? 'SOSIAL/CONTRA.QRP'
        : 'SOSIAL/TIT.QRP';

  return {
    pageKind: opts.pageKind,
    year: opts.year,
    month: opts.month,
    printDate: opts.printDate,
    ordonnateurCode: opts.ordonnateurCode,
    mandatNo: padTresorMandatNo(opts.mandatNo),
    mandatDate: opts.mandatDate,
    employeesLabel_ar: isContra
      ? TRESOR_SOSIAL_AR.employeesContractuel
      : TRESOR_SOSIAL_AR.employeesTitulaire,
    employeesLabel_fr: isContra
      ? TRESOR_SOSIAL_FR.employeesContractuel
      : TRESOR_SOSIAL_FR.employeesTitulaire,
    subject_ar: TRESOR_SOSIAL_AR.title,
    subject_fr: TRESOR_SOSIAL_FR.title,
    committee_ar: opts.committee_ar ?? TRESOR_SOSIAL_AR.committee,
    committee_fr: opts.committee_fr ?? TRESOR_SOSIAL_FR.committee,
    org: opts.org,
    rows,
    total,
    amountInWords_ar: amountInWords(total, 'ar'),
    amountInWords_fr: amountInWords(total, 'fr'),
    headcount: rows.length,
    legacyQrp: legacy,
  };
}

/** SOSIAL pages matching PAY QRP split; empty groups skipped. */
export function buildTresorSosialDocuments(opts: {
  slips: TresorSosialSlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
  mandatStart?: string | number;
  mandatDate?: string;
  autoIncrementMandat?: boolean;
  committee_ar?: string;
  committee_fr?: string;
}): TresorSosialDocument[] {
  const org = { ...DEFAULT_ORG_HEADER, ...opts.org } as OrgHeader;
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const ordonnateurCode = opts.ordonnateurCode ?? '107413';
  const mandatDate = opts.mandatDate ?? printDate;
  let next = Number.parseInt(String(opts.mandatStart ?? '1'), 10);
  if (!Number.isFinite(next) || next < 1) next = 1;
  const auto = opts.autoIncrementMandat !== false;

  const groups: { kind: TresorSosialPageKind; slips: TresorSosialSlipInput[] }[] =
    [
      {
        kind: 'tit_treasury',
        slips: opts.slips.filter(
          (s) =>
            !s.isContractuel && paymentChannelOf(s.paymentMethodCode) !== 'BANKS',
        ),
      },
      {
        kind: 'tit_bank',
        slips: opts.slips.filter(
          (s) =>
            !s.isContractuel && paymentChannelOf(s.paymentMethodCode) === 'BANKS',
        ),
      },
      {
        kind: 'contra',
        slips: opts.slips.filter((s) => s.isContractuel),
      },
    ];

  const out: TresorSosialDocument[] = [];
  for (const g of groups) {
    const doc = buildPage(g.slips, {
      pageKind: g.kind,
      year: opts.year,
      month: opts.month,
      org,
      printDate,
      ordonnateurCode,
      mandatNo: String(next),
      mandatDate,
      committee_ar: opts.committee_ar,
      committee_fr: opts.committee_fr,
    });
    if (doc) {
      out.push(doc);
      if (auto) next += 1;
    }
  }
  return out;
}
