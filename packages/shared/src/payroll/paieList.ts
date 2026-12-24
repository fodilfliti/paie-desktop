/**
 * بيان الراتب — employee list (R1) + bank aggregates (r_paie_global).
 * Column set aligned to D:\PAY\ETAT * PAYMENT 2026.QRP (TX2).
 */
import type { PayslipCalcResult } from './engine';
import { amountInWords } from './amountWords';
import { payrollSubjectAr, payrollSubjectFr } from './payrollMonthNames';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import {
  PAIE_LIST_AR,
  PAIE_LIST_FR,
  PAIE_LIST_SS_EMPLOYER_RATE,
} from './paieListFr3';
import { isMarriedForAllowances } from './engine';
import { paymentChannelOf } from './paymentChannel';
import { sortPaymentWorkers } from './sortPaymentWorkers';

export type PaieListVariant = 'employee' | 'global';
export type PaieListWorkerKind = 'titulaire' | 'contractuel';

/**
 * Legacy print code: M = marié, C = célibataire/other — plus children count.
 * Example: `M 2` = married with 2 children.
 */
export function formatPaieListFamilyStatus(
  maritalStatus: string | null | undefined,
  childrenCount: number | null | undefined,
): string {
  const raw = (maritalStatus ?? '').trim();
  const m = /^([MCmc])\s*(\d+)\s*$/.exec(raw);
  if (m) {
    const n = Math.max(0, Math.floor(Number(m[2]) || 0));
    return `${m[1]!.toUpperCase()} ${n}`;
  }
  const code = isMarriedForAllowances(maritalStatus) ? 'M' : 'C';
  const n = Math.max(0, Math.floor(Number(childrenCount ?? 0) || 0));
  return `${code} ${n}`;
}

export interface PaieListSlipInput {
  calc: PayslipCalcResult;
  fullName: string;
  account?: string | null;
  /** Base index / pi — الرقم الاستدلالي */
  indexNo?: number | null;
  /** درجة — عرض **نقاط** الدرجة (echelon_index) وليس رقم الدرجة */
  degree?: string | number | null;
  /** نقاط المنصب الأعلى — sort key */
  postePoints?: number | null;
  /** حالة عائلية خام أو جاهزة؛ إن وُجد childrenCount يُفضَّل formatPaieListFamilyStatus */
  familyStatus?: string | null;
  childrenCount?: number | null;
  maritalStatus?: string | null;
  paymentMethodCode: string | null | undefined;
  bankLabel_ar?: string | null;
  bankLabel_fr?: string | null;
  bankSortOrder?: number | null;
  isContractuel: boolean;
  /**
   * اقتطاعات الشهرية — previous civil year (Dec→Jan boundary).
   * Omit / 0 when not applicable; do not invent amounts.
   */
  monthlyDedPriorYear?: number | null;
  /**
   * اقتطاعات الشهرية — current year. When omitted, uses `autresPrelevements`.
   */
  monthlyDedCurrentYear?: number | null;
}

export interface PaieListRow {
  lineNo: number;
  designation: string;
  indexNo: string;
  degree: string;
  familyStatus: string;
  account: string;
  net: number;
  /** اقتطاعات الشهرية — سنة سابقة */
  monthlyDedPriorYear: number;
  /** اقتطاعات الشهرية — سنة جارية */
  monthlyDedCurrentYear: number;
  ss: number;
  mutuelle: number;
  /** اقتطاعات أخرى (mutuelle only — days go to dayDed) */
  otherDed: number;
  irg: number;
  oeuvreSocial: number;
  af: number;
  salaireUnique: number;
  /** العلاوات التعويضات = totalPrimes */
  allowances: number;
  /** التعويضات فقط (ISAA/IRA/…) — kept for data; R1 shows combined allowances */
  indemnities: number;
  /** الزيادات = علاوة المنصب (poste × 45) */
  increases: number;
  /** IEP points × valeur (kept for data; R1 الزيادات shows poste) */
  iep: number;
  gross: number;
  sp: number;
  totalPrime: number;
  /** عدد أيام الاقتطاع */
  absenceDays: number;
  /** اقتطاعات (يوم) — مبلغ */
  dayDed: number;
}

export interface PaieListTotals {
  net: number;
  monthlyDedPriorYear: number;
  monthlyDedCurrentYear: number;
  ss: number;
  mutuelle: number;
  otherDed: number;
  irg: number;
  oeuvreSocial: number;
  af: number;
  salaireUnique: number;
  allowances: number;
  indemnities: number;
  increases: number;
  iep: number;
  gross: number;
  employerSs: number;
  grossWithEmployer: number;
  sp: number;
  totalPrime: number;
  absenceDays: number;
  dayDed: number;
}

/** Optional Trésor pack header (R1 بيان الراتب). */
export interface PaieListPackMeta {
  mandatNo?: string;
  mandatDate?: string;
  treasurer_ar?: string;
  treasurer_fr?: string;
  programCodes?: string;
  subject_ar?: string;
  subject_fr?: string;
  /** Channel label (CCP / Trésor / Bancaire) — distinct from per-bank institution. */
  paymentMode_ar?: string;
  paymentMode_fr?: string;
  /**
   * Excel T1 article codes — shown on R1 column headers (comptable ref).
   * Defaults: 11110/11100, 12110/12100, 13100/13000, 15110/15000, 15130/15000.
   */
  articleSalary?: string;
  articleIndemnity?: string;
  articleFamily?: string;
  articleCos?: string;
  articleOther?: string;
  /** R1 column-label accounts (SS / monthly / IRG) — default 0000000000. */
  accountSs?: string;
  accountMonthlyPrior?: string;
  accountMonthlyCurrent?: string;
  accountIrg?: string;
  /** LOLF codes for the 3-column header table (Excel T1 / بيان). */
  program_portfolio?: string;
  program?: string;
  sub_program?: string;
  activity?: string;
  sub_activity?: string;
  /** LOLF تسمية (optional — defaults applied in HTML). */
  program_portfolio_label_ar?: string;
  program_portfolio_label_fr?: string;
  program_label_ar?: string;
  program_label_fr?: string;
  sub_program_label_ar?: string;
  sub_program_label_fr?: string;
  activity_label_ar?: string;
  activity_label_fr?: string;
  sub_activity_label_ar?: string;
  sub_activity_label_fr?: string;
  compte_tresor?: string;
  rit?: string;
  nif?: string;
  show_rit?: boolean;
  show_nif?: boolean;
}

export interface PaieListDocument {
  variant: PaieListVariant;
  workerKind: PaieListWorkerKind;
  year: number;
  month: number;
  printDate: string;
  ordonnateurCode: string;
  subject_ar: string;
  subject_fr: string;
  bankLabel_ar: string;
  bankLabel_fr: string;
  employeesLabel_ar: string;
  employeesLabel_fr: string;
  org: OrgHeader;
  rows: PaieListRow[];
  totals: PaieListTotals;
  amountInWords_ar: string;
  amountInWords_fr: string;
  headcount: number;
  /** «عدد حالات الدفع»: worker-list pages of the corps + 1 global page (same on all). */
  pageCount?: number;
  /** 1-based page index inside the group. */
  pageIndex?: number;
  /** Brut of every page in the group — set on the last page of multi-page lists. */
  groupGross?: number;
  groupAmountInWords_ar?: string;
  groupAmountInWords_fr?: string;
  legacyFr3: string;
  /** Filled when printing as Trésor dossier R1 */
  pack?: PaieListPackMeta;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function bankKey(s: PaieListSlipInput): string {
  const code = (s.paymentMethodCode ?? 'UNKNOWN').toUpperCase();
  const ar = (s.bankLabel_ar ?? '').trim();
  const fr = (s.bankLabel_fr ?? '').trim();
  return `${code}|${ar || fr || code}`;
}

function bankLabels(s: PaieListSlipInput): { ar: string; fr: string } {
  const code = (s.paymentMethodCode ?? '').trim().toUpperCase() || '—';
  return {
    ar: (s.bankLabel_ar ?? '').trim() || code,
    fr: (s.bankLabel_fr ?? '').trim() || code,
  };
}

/** Recap line: CCP → one CCP row; TRESOR → الخزينة; BANKS → one row per bank name. */
function recapDestination(s: PaieListSlipInput): {
  key: string;
  ar: string;
  fr: string;
  rank: number;
} {
  const ch = paymentChannelOf(s.paymentMethodCode);
  if (ch === 'CCP') {
    return {
      key: 'CCP',
      ar: PAIE_LIST_AR.recapCcp,
      fr: PAIE_LIST_FR.recapCcp,
      rank: 0,
    };
  }
  if (ch === 'TRESOR') {
    return {
      key: 'TRESOR',
      ar: PAIE_LIST_AR.recapTresor,
      fr: PAIE_LIST_FR.recapTresor,
      rank: 1,
    };
  }
  const labels = bankLabels(s);
  const name = labels.ar || labels.fr || (s.paymentMethodCode ?? 'BANQUE').trim();
  return { key: `BANK:${name}`, ar: labels.ar || name, fr: labels.fr || name, rank: 2 };
}

function recapRowFromGroup(
  slips: PaieListSlipInput[],
  designation: string,
  lineNo: number,
): PaieListRow {
  const totals = sumRows(slips.map((s, i) => rowFromSlip(s, i + 1)));
  return {
    lineNo,
    designation,
    indexNo: '',
    degree: '',
    familyStatus: '',
    account: '',
    net: totals.net,
    monthlyDedPriorYear: totals.monthlyDedPriorYear,
    monthlyDedCurrentYear: totals.monthlyDedCurrentYear,
    ss: totals.ss,
    mutuelle: totals.mutuelle,
    otherDed: totals.otherDed,
    irg: totals.irg,
    oeuvreSocial: totals.oeuvreSocial,
    af: totals.af,
    salaireUnique: totals.salaireUnique,
    allowances: totals.allowances,
    indemnities: totals.indemnities,
    increases: totals.increases,
    iep: totals.iep,
    gross: totals.gross,
    sp: totals.sp,
    totalPrime: totals.totalPrime,
    absenceDays: totals.absenceDays,
    dayDed: totals.dayDed,
  };
}

function resolveMonthlyDed(s: PaieListSlipInput): {
  prior: number;
  current: number;
} {
  const c = s.calc;
  const prior =
    s.monthlyDedPriorYear != null && Number.isFinite(s.monthlyDedPriorYear)
      ? round2(s.monthlyDedPriorYear)
      : 0;
  const current =
    s.monthlyDedCurrentYear != null && Number.isFinite(s.monthlyDedCurrentYear)
      ? round2(s.monthlyDedCurrentYear)
      : round2(c.autresPrelevements);
  return { prior, current };
}

function rowFromSlip(s: PaieListSlipInput, lineNo: number): PaieListRow {
  const c = s.calc;
  const { prior, current } = resolveMonthlyDed(s);
  const ind = c.indemnities;
  const indemnities = round2(
    (ind?.isaa ?? 0) +
      (ind?.ira ?? 0) +
      (ind?.nuisance ?? 0) +
      (ind?.ifs ?? 0) +
      (ind?.ifc ?? 0),
  );
  /**
   * العلاوات التعويضات = totalPrimes only.
   * المنح العائلية = AF + majoration (أبناء فوق 10).
   * Comptable sum (without الزيادات) equals الخام:
   *   الرواتب + العلاوات التعويضات + منحة الأجر الوحيد + المنح العائلية = الخام
   * الزيادات (علاوة المنصب) is already inside العلاوات — do not add it again.
   */
  const allowancesFinal = round2(c.totalPrimes);
  /** Column الزيادات = علاوة المنصب (poste × 45); 0 when no poste supérieur. */
  const increases = round2(c.primePoste ?? 0);
  // Amount removed by the absence (pro-rated columns); legacy slips: separate deduction.
  const dayDed = round2(c.absenceReduction ?? c.absenceDeduction);
  const otherDed = round2(c.mutuelle);
  // درجة = نقاط (pi echelon), e.g. 274 — not ordinal 5
  const degree =
    s.degree != null && String(s.degree).trim() !== ''
      ? String(s.degree).trim()
      : '';
  const familyStatus = formatPaieListFamilyStatus(
    s.maritalStatus ?? s.familyStatus,
    s.childrenCount,
  );
  const sp = round2(c.salairePrincipal);
  /** AF column includes منحة أبناء فوق 10. */
  const af = round2(c.af + (c.majoration ?? 0));
  const salaireUnique = round2(c.salaireUnique);
  const gross = round2(c.baseImposable + c.af + c.salaireUnique + (c.majoration ?? 0));
  return {
    lineNo,
    designation: s.fullName.trim(),
    indexNo: s.indexNo != null && Number.isFinite(s.indexNo) ? String(s.indexNo) : '',
    degree,
    familyStatus,
    account: (s.account ?? '').trim(),
    net: round2(c.net),
    monthlyDedPriorYear: prior,
    monthlyDedCurrentYear: current,
    ss: round2(c.ss),
    mutuelle: round2(c.mutuelle),
    otherDed,
    irg: round2(c.irg),
    oeuvreSocial: round2(c.oeuvreSocial),
    af,
    salaireUnique,
    allowances: allowancesFinal,
    indemnities,
    increases,
    iep: round2(c.iep),
    gross,
    sp,
    totalPrime: round2(c.totalPrimes),
    absenceDays: round2(c.absenceDays),
    dayDed,
  };
}

function sumRows(rows: PaieListRow[]): PaieListTotals {
  const sum = (fn: (r: PaieListRow) => number) =>
    round2(rows.reduce((s, r) => s + fn(r), 0));
  const gross = sum((r) => r.gross);
  const af = sum((r) => r.af);
  const salaireUnique = sum((r) => r.salaireUnique);
  // 25% employer CNAS = (gross - chapter 15000 [15110 AF + 15130 salaire unique]) × 0.25
  const employerSs = round2(
    Math.max(0, round2(gross - af - salaireUnique)) * PAIE_LIST_SS_EMPLOYER_RATE,
  );
  return {
    net: sum((r) => r.net),
    monthlyDedPriorYear: sum((r) => r.monthlyDedPriorYear),
    monthlyDedCurrentYear: sum((r) => r.monthlyDedCurrentYear),
    ss: sum((r) => r.ss),
    mutuelle: sum((r) => r.mutuelle),
    otherDed: sum((r) => r.otherDed),
    irg: sum((r) => r.irg),
    oeuvreSocial: sum((r) => r.oeuvreSocial),
    af,
    salaireUnique,
    allowances: sum((r) => r.allowances),
    indemnities: sum((r) => r.indemnities),
    increases: sum((r) => r.increases),
    iep: sum((r) => r.iep),
    gross,
    employerSs,
    grossWithEmployer: round2(gross + employerSs),
    sp: sum((r) => r.sp),
    totalPrime: sum((r) => r.totalPrime),
    absenceDays: sum((r) => r.absenceDays),
    dayDed: sum((r) => r.dayDed),
  };
}

function buildPage(
  slips: PaieListSlipInput[],
  opts: {
    variant: PaieListVariant;
    workerKind: PaieListWorkerKind;
    year: number;
    month: number;
    org: OrgHeader;
    printDate: string;
    ordonnateurCode: string;
    bankLabel_ar: string;
    bankLabel_fr: string;
    pack?: PaieListPackMeta;
    /** 0-based start for continuous line numbers across chunked pages. */
    lineNoOffset?: number;
    /** «عدد حالات الدفع» printed in the header (default 1). */
    pageCount?: number;
    /** Worker-list pages of this bank group (last-page global total). */
    groupPages?: number;
    /** 1-based page index in the group. */
    pageIndex?: number;
    /** Group brut (all pages) — only used on the last page when pageCount > 1. */
    groupGross?: number;
  },
): PaieListDocument | null {
  if (slips.length === 0) return null;

  const lineBase = opts.lineNoOffset ?? 0;
  let rows: PaieListRow[];
  if (opts.variant === 'global') {
    const totals = sumRows(slips.map((s, i) => rowFromSlip(s, i + 1)));
    rows = [
      {
        lineNo: 1,
        designation: opts.bankLabel_ar,
        indexNo: '',
        degree: '',
        familyStatus: '',
        account: '',
        net: totals.net,
        monthlyDedPriorYear: totals.monthlyDedPriorYear,
        monthlyDedCurrentYear: totals.monthlyDedCurrentYear,
        ss: totals.ss,
        mutuelle: totals.mutuelle,
        otherDed: totals.otherDed,
        irg: totals.irg,
        oeuvreSocial: totals.oeuvreSocial,
        af: totals.af,
        salaireUnique: totals.salaireUnique,
        allowances: totals.allowances,
        indemnities: totals.indemnities,
        increases: totals.increases,
        iep: totals.iep,
        gross: totals.gross,
        sp: totals.sp,
        totalPrime: totals.totalPrime,
        absenceDays: totals.absenceDays,
        dayDed: totals.dayDed,
      },
    ];
  } else {
    rows = slips.map((s, i) => rowFromSlip(s, lineBase + i + 1));
  }

  const totals = sumRows(
    opts.variant === 'global'
      ? rows
      : slips.map((s, i) => rowFromSlip(s, lineBase + i + 1)),
  );
  const empAr =
    opts.workerKind === 'contractuel'
      ? PAIE_LIST_AR.employeesContractuel
      : PAIE_LIST_AR.employeesTitulaire;
  const empFr =
    opts.workerKind === 'contractuel'
      ? PAIE_LIST_FR.employeesContractuel
      : PAIE_LIST_FR.employeesTitulaire;

  const subject_ar =
    opts.pack?.subject_ar ??
    payrollSubjectAr(PAIE_LIST_AR.subjectPrefix, opts.month, opts.year);
  const subject_fr =
    opts.pack?.subject_fr ??
    payrollSubjectFr(PAIE_LIST_FR.subjectPrefix, opts.month, opts.year);

  return {
    variant: opts.variant,
    workerKind: opts.workerKind,
    year: opts.year,
    month: opts.month,
    printDate: opts.printDate,
    ordonnateurCode: opts.ordonnateurCode,
    subject_ar,
    subject_fr,
    bankLabel_ar: opts.bankLabel_ar,
    bankLabel_fr: opts.bankLabel_fr,
    employeesLabel_ar: empAr,
    employeesLabel_fr: empFr,
    org: opts.org,
    rows,
    totals,
    // Amount in words = brut (gross), not net.
    amountInWords_ar: amountInWords(totals.gross, 'ar'),
    amountInWords_fr: amountInWords(totals.gross, 'fr'),
    headcount: slips.length,
    pageCount: opts.pageCount ?? 1,
    pageIndex: opts.pageIndex ?? 1,
    ...(opts.groupGross != null &&
    (opts.groupPages ?? 1) > 1 &&
    (opts.pageIndex ?? 1) === (opts.groupPages ?? 1)
      ? {
          groupGross: opts.groupGross,
          groupAmountInWords_ar: amountInWords(opts.groupGross, 'ar'),
          groupAmountInWords_fr: amountInWords(opts.groupGross, 'fr'),
        }
      : {}),
    legacyFr3: opts.variant === 'global' ? 'r_paie_global.fr3' : 'r_paie_tresor.fr3',
    pack: opts.pack,
  };
}

function buildRecapPage(
  slips: PaieListSlipInput[],
  opts: {
    workerKind: PaieListWorkerKind;
    year: number;
    month: number;
    org: OrgHeader;
    printDate: string;
    ordonnateurCode: string;
    pack?: PaieListPackMeta;
    /** «عدد حالات الدفع» — list pages + 1 global. */
    pageCount?: number;
  },
): PaieListDocument | null {
  if (slips.length === 0) return null;
  const groups = new Map<
    string,
    { dest: ReturnType<typeof recapDestination>; slips: PaieListSlipInput[] }
  >();
  for (const s of slips) {
    const dest = recapDestination(s);
    const g = groups.get(dest.key);
    if (g) g.slips.push(s);
    else groups.set(dest.key, { dest, slips: [s] });
  }
  const orderOf = (v: number | null | undefined) => (v != null && v > 0 ? v : 999999);
  const sorted = [...groups.values()].sort((a, b) => {
    const ao = Math.min(...a.slips.map((x) => orderOf(x.bankSortOrder)));
    const bo = Math.min(...b.slips.map((x) => orderOf(x.bankSortOrder)));
    if (ao !== bo) return ao - bo;
    if (a.dest.rank !== b.dest.rank) return a.dest.rank - b.dest.rank;
    return a.dest.ar.localeCompare(b.dest.ar, 'ar');
  });
  const rows = sorted.map((g, i) => recapRowFromGroup(g.slips, g.dest.ar, i + 1));
  const only = sorted.length === 1 ? sorted[0]!.dest : null;
  const shell = buildPage(slips, {
    ...opts,
    variant: 'global',
    bankLabel_ar: only?.ar ?? PAIE_LIST_AR.recapAll,
    bankLabel_fr: only?.fr ?? PAIE_LIST_FR.recapAll,
  });
  if (!shell) return null;
  const totals = sumRows(rows);
  return {
    ...shell,
    rows,
    totals,
    amountInWords_ar: amountInWords(totals.gross, 'ar'),
    amountInWords_fr: amountInWords(totals.gross, 'fr'),
    headcount: slips.length,
    pageCount: opts.pageCount ?? 1,
    legacyFr3: 'r_paie_global.fr3',
  };
}

/**
 * Tractor / CCP-style list: max workers per printed page.
 * Confirmed from Tlemcen sample (بيان الراتب): 15 rows + page total footer.
 */
export const PAIE_LIST_ROWS_PER_PAGE = 15;

function chunkSlips<T>(items: T[], size: number): T[][] {
  if (items.length === 0) return [];
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function groupAndBuild(
  slips: PaieListSlipInput[],
  opts: {
    variant: PaieListVariant;
    year: number;
    month: number;
    org: OrgHeader;
    printDate: string;
    ordonnateurCode: string;
    pack?: PaieListPackMeta;
  },
): PaieListDocument[] {
  const out: PaieListDocument[] = [];
  for (const kind of ['titulaire', 'contractuel'] as PaieListWorkerKind[]) {
    const kindSlips = slips.filter((s) =>
      kind === 'contractuel' ? s.isContractuel : !s.isContractuel,
    );
    const byBank = new Map<string, PaieListSlipInput[]>();
    for (const s of kindSlips) {
      const key = bankKey(s);
      const list = byBank.get(key) ?? [];
      list.push(s);
      byBank.set(key, list);
    }
    if (kindSlips.length === 0) continue;
    const orderOf = (v: number | null | undefined) => (v != null && v > 0 ? v : 999999);
    const keys = [...byBank.keys()].sort((a, b) => {
      const ao = Math.min(...byBank.get(a)!.map((x) => orderOf(x.bankSortOrder)));
      const bo = Math.min(...byBank.get(b)!.map((x) => orderOf(x.bankSortOrder)));
      if (ao !== bo) return ao - bo;
      return a.localeCompare(b, 'ar');
    });
    // «عدد حالات الدفع» = worker-list pages of this corps + 1 global (recap) page;
    // the same number is printed on every page and on the global page.
    const listPages = keys.reduce(
      (n, k) =>
        n + chunkSlips(byBank.get(k)!, PAIE_LIST_ROWS_PER_PAGE).length,
      0,
    );
    const paymentCases = listPages + 1;
    if (opts.variant === 'employee') {
      for (const key of keys) {
        const group = sortPaymentWorkers(byBank.get(key)!);
        const labels = bankLabels(group[0]!);
        const chunks = chunkSlips(group, PAIE_LIST_ROWS_PER_PAGE);
        const groupGross = sumRows(
          group.map((s, i) => rowFromSlip(s, i + 1)),
        ).gross;
        let lineNoOffset = 0;
        for (const [ci, chunk] of chunks.entries()) {
          const doc = buildPage(chunk, {
            ...opts,
            workerKind: kind,
            bankLabel_ar: labels.ar,
            bankLabel_fr: labels.fr,
            lineNoOffset,
            pageCount: paymentCases,
            groupPages: chunks.length,
            pageIndex: ci + 1,
            groupGross,
          });
          if (doc) out.push(doc);
          lineNoOffset += chunk.length;
        }
      }
    }
    const recap = buildRecapPage(kindSlips, {
      ...opts,
      workerKind: kind,
      pageCount: paymentCases,
    });
    if (recap) out.push(recap);
  }
  return out;
}

function baseOpts(opts: {
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
  pack?: PaieListPackMeta;
}) {
  return {
    year: opts.year,
    month: opts.month,
    org: { ...DEFAULT_ORG_HEADER, ...opts.org } as OrgHeader,
    printDate:
      opts.printDate ??
      new Date().toISOString().slice(0, 10).replace(/-/g, '/'),
    ordonnateurCode: opts.ordonnateurCode ?? PAIE_LIST_AR.defaultOrdonnateurCode,
    pack: opts.pack,
  };
}

/** Employee list pages (بيان الراتب) — bank × tit/cont, max 15 workers/page. */
export function buildPaieListDocuments(opts: {
  slips: PaieListSlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
  pack?: PaieListPackMeta;
}): PaieListDocument[] {
  return groupAndBuild(opts.slips, {
    ...baseOpts(opts),
    variant: 'employee',
  });
}

/** Bank-aggregate pages (r_paie_global) — one row per bank × tit/cont. */
export function buildPaieGlobalListDocuments(opts: {
  slips: PaieListSlipInput[];
  year: number;
  month: number;
  org?: Partial<OrgHeader>;
  printDate?: string;
  ordonnateurCode?: string;
  pack?: PaieListPackMeta;
}): PaieListDocument[] {
  return groupAndBuild(opts.slips, {
    ...baseOpts(opts),
    variant: 'global',
  });
}
