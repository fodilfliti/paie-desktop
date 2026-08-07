/**
 * قائمة تسديدات — employee list (r_paie_tresor) + bank aggregates (r_paie_global).
 * Legacy: btn_tit / printClick loop banks × titulaires|contractuels.
 */
import type { PayslipCalcResult } from './engine';
import { amountInWords } from './amountWords';
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import {
  PAIE_LIST_AR,
  PAIE_LIST_FR,
  PAIE_LIST_SS_EMPLOYER_RATE,
} from './paieListFr3';

export type PaieListVariant = 'employee' | 'global';
export type PaieListWorkerKind = 'titulaire' | 'contractuel';

export interface PaieListSlipInput {
  calc: PayslipCalcResult;
  fullName: string;
  account?: string | null;
  /** Base index / pi */
  indexNo?: number | null;
  paymentMethodCode: string | null | undefined;
  bankLabel_ar?: string | null;
  bankLabel_fr?: string | null;
  isContractuel: boolean;
}

export interface PaieListRow {
  lineNo: number;
  designation: string;
  statut: string;
  account: string;
  net: number;
  indexNo: string;
  ss: number;
  mutuelle: number;
  otherDed: number;
  irg: number;
  oeuvreSocial: number;
  gross: number;
  sp: number;
  totalPrime: number;
  af: number;
  absenceDays: number;
}

export interface PaieListTotals {
  net: number;
  ss: number;
  mutuelle: number;
  otherDed: number;
  irg: number;
  oeuvreSocial: number;
  gross: number;
  employerSs: number;
  grossWithEmployer: number;
  sp: number;
  totalPrime: number;
  af: number;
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
  const code = (s.paymentMethodCode ?? '').toUpperCase() || '—';
  return {
    ar: (s.bankLabel_ar ?? '').trim() || code,
    fr: (s.bankLabel_fr ?? '').trim() || code,
  };
}

function rowFromSlip(s: PaieListSlipInput, lineNo: number): PaieListRow {
  const c = s.calc;
  return {
    lineNo,
    designation: s.fullName.trim(),
    statut: '',
    account: (s.account ?? '').trim(),
    net: round2(c.net),
    indexNo: s.indexNo != null && Number.isFinite(s.indexNo) ? String(s.indexNo) : '',
    ss: round2(c.ss),
    mutuelle: round2(c.mutuelle),
    otherDed: round2(c.autresPrelevements + c.absenceDeduction),
    irg: round2(c.irg),
    oeuvreSocial: round2(c.oeuvreSocial),
    gross: round2(c.baseImposable),
    sp: round2(c.salairePrincipal),
    totalPrime: round2(c.totalPrimes),
    af: round2(c.af + c.salaireUnique + c.majoration),
    absenceDays: round2(c.absenceDays),
  };
}

function sumRows(rows: PaieListRow[]): PaieListTotals {
  const net = round2(rows.reduce((s, r) => s + r.net, 0));
  const ss = round2(rows.reduce((s, r) => s + r.ss, 0));
  const mutuelle = round2(rows.reduce((s, r) => s + r.mutuelle, 0));
  const otherDed = round2(rows.reduce((s, r) => s + r.otherDed, 0));
  const irg = round2(rows.reduce((s, r) => s + r.irg, 0));
  const oeuvreSocial = round2(rows.reduce((s, r) => s + r.oeuvreSocial, 0));
  const gross = round2(rows.reduce((s, r) => s + r.gross, 0));
  const employerSs = round2(gross * PAIE_LIST_SS_EMPLOYER_RATE);
  const sp = round2(rows.reduce((s, r) => s + r.sp, 0));
  const totalPrime = round2(rows.reduce((s, r) => s + r.totalPrime, 0));
  const af = round2(rows.reduce((s, r) => s + r.af, 0));
  return {
    net,
    ss,
    mutuelle,
    otherDed,
    irg,
    oeuvreSocial,
    gross,
    employerSs,
    grossWithEmployer: round2(gross + employerSs),
    sp,
    totalPrime,
    af,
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
        statut: '',
        account: '',
        net: totals.net,
        indexNo: '',
        ss: totals.ss,
        mutuelle: totals.mutuelle,
        otherDed: totals.otherDed,
        irg: totals.irg,
        oeuvreSocial: totals.oeuvreSocial,
        gross: totals.gross,
        sp: totals.sp,
        totalPrime: totals.totalPrime,
        af: totals.af,
        absenceDays: round2(slips.reduce((s, x) => s + x.calc.absenceDays, 0)),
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
    `${PAIE_LIST_AR.subjectPrefix}${opts.month} ${opts.year}`;
  const subject_fr =
    opts.pack?.subject_fr ??
    `${PAIE_LIST_FR.subjectPrefix}${opts.month} ${opts.year}`;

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
    amountInWords_ar: amountInWords(totals.net, 'ar'),
    amountInWords_fr: amountInWords(totals.net, 'fr'),
    headcount: slips.length,
    legacyFr3: opts.variant === 'global' ? 'r_paie_global.fr3' : 'r_paie_tresor.fr3',
    pack: opts.pack,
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
    const keys = [...byBank.keys()].sort((a, b) => a.localeCompare(b, 'ar'));
    for (const key of keys) {
      const group = byBank.get(key)!;
      const labels = bankLabels(group[0]!);
      // Employee list: paginate 15/page with per-page totals (CCP / banks / Trésor).
      // Global aggregate stays one row per bank — no chunk.
      const chunks =
        opts.variant === 'employee'
          ? chunkSlips(group, PAIE_LIST_ROWS_PER_PAGE)
          : [group];
      let lineNoOffset = 0;
      for (const chunk of chunks) {
        const doc = buildPage(chunk, {
          ...opts,
          workerKind: kind,
          bankLabel_ar: labels.ar,
          bankLabel_fr: labels.fr,
          lineNoOffset,
        });
        if (doc) out.push(doc);
        lineNoOffset += chunk.length;
      }
    }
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

/** Employee list pages (r_paie_tresor) — bank × tit/cont, max 15 workers/page. */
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
