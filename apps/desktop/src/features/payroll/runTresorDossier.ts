/**
 * Epic TD — build & print Trésor dossier packs (R1→R2→R4→R5→R6→R3 per slice).
 */
import {
  buildCnasDocuments,
  buildCnasDetailDocuments,
  buildCosDocuments,
  buildCosGlobalDocuments,
  buildPaieListDocuments,
  buildTresorAvisDocumentsForSlice,
  buildTresorBankAvisDocuments,
  buildTresorChahadatAdaaDocument,
  buildTresorIcharDocument,
  buildTresorMandatRecap,
  buildTresorHawalaTableDocument,
  buildTresorCnas14100Document,
  tresorCnas14100Article,
  buildTresorCnas25SanadDocument,
  buildTresorCnas25BayanDocument,
  buildDeclarationG50Document,
  filterSlipsForTresorSlice,
  formatTresorProgramCodes,
  metaForReport,
  paymentModeLabel,
  payrollMonthNameAr,
  payrollMonthNameFr,
  tresorSliceId,
  tresorMandatNoForSlice,
  tresorMetaForWorkerKind,
  TRESOR_SLICE_ORDER,
  workerKindLabel,
  type CnasDocument,
  type CnasDetailDocument,
  type CosDocument,
  type CosGlobalDocument,
  type PaieListDocument,
  type PaieListSlipInput,
  type TresorAvisDocument,
  type TresorBankAvisDocument,
  type TresorChahadatAdaaDocument,
  type TresorIcharDocument,
  type TresorRecapDocument,
  type TresorHawalaTableDocument,
  type TresorCnas25SanadDocument,
  type TresorCnas25Document,
  type TresorSliceKey,
  type DeclarationG50Document,
} from '@paie/shared';
import { showCnasDetailReport } from '../../config/env';
import { queryAll } from '../../db/client';
import type { DocumentLocale } from '../../types/printTemplate';
import { loadOrgHeader } from '../print/loadOrgHeader';
import { loadTresorMeta } from '../print/loadTresorMeta';
import {
  openCnasPrint,
  openCnasDetailPrint,
  openCnasBundlePrint,
  openCosPrint,
  openCosGlobalPrint,
  openCosBundlePrint,
  openPaieListPrint,
  openTresorAvisPrint,
  openTresorBankAvisPrint,
  openTresorChahadatPrint,
  openTresorIcharPrint,
  openTresorRecapPrint,
  openTresorHawalaTablePrint,
  openTresorCnas14100Print,
  openTresorCnas25SanadPrint,
  openTresorCnas25BayanPrint,
  openDeclarationG50Print,
  savePrintLocale,
} from '../print/openDecomptePrint';
import {
  bankShortLabel,
  calcForPayslipPreferArchive,
  decodeFieldValue,
  loadRendementMensuel,
  loadWorkerForCalc,
  PAY_BANK_COLS_SQL,
  PAY_BANK_JOIN_SQL,
  PAY_EMP_COLS_SQL,
  PAY_METHOD_JOIN_SQL,
  PAY_SNAP_JOIN_SQL,
  parseDa,
  slipAdjFromRow,
  type SlipAdj,
} from './payrollCalc';
import { listPayrollRuns, pickDefaultPayrollRun } from './runPayrollReport';

export { listPayrollRuns, pickDefaultPayrollRun };

interface SlipRow {
  id: string;
  employee_id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
  employment_type: string | null;
  filiere_code: string | null;
  payment_method_code: string | null;
  payment_name_ar: string | null;
  payment_name_fr: string | null;
  bank_abr_ar: string | null;
  bank_abr_fr: string | null;
  bank_code: string | null;
  bank_sort_order: number | null;
}

/** Per-slice reports (R1→IRG). Missing keys default to true. */
export interface TresorSliceReportFlags {
  includeR1?: boolean;
  includeR2?: boolean;
  includeR4?: boolean;
  /** BANKS slices: إشعار بالتحويل per worker (own landscape preview, not inside R4). */
  includeR4Bank?: boolean;
  includeR5?: boolean;
  includeR6?: boolean;
  includeR3Cnas?: boolean;
  includeR3CnasDetail?: boolean;
  includeR3CosGlobal?: boolean;
  includeR3Cos?: boolean;
  includeRIrg?: boolean;
}

export function tresorReportOn(
  flags: TresorSliceReportFlags | undefined,
  key: keyof TresorSliceReportFlags,
): boolean {
  if (key === 'includeR3CnasDetail' && !showCnasDetailReport()) return false;
  return flags?.[key] !== false;
}

export interface TresorDossierOptions {
  year: number;
  month: number;
  /** Starting رقم الحوالة (digits). */
  mandatNoStart: string;
  mandatDate: string;
  /** When true, each non-empty slice gets start+i (padded). */
  incrementPerSlice: boolean;
  locale: DocumentLocale;
  /** If set, only these slice ids (workerKind:channel). */
  sliceIds?: string[];
  /** Which per-slice reports to print/export (default all). */
  reports?: TresorSliceReportFlags;
  /** 7th group: جدول الحوالات — always full month (all non-empty types). Default true. */
  includeHawalaTable?: boolean;
  /** 7th group: حوالة 14100 (CNAS employeur, all 6 types). Default true. */
  includeCnas14100?: boolean;
  /** 7th group: سند الإيرادات 25% for all types (like 9% slice sanad). Default true. */
  includeCnas25Sanad?: boolean;
  /** 7th group: بيان 25% one line per salary hawala. Default true. */
  includeCnas25Bayan?: boolean;
  /** Print only group 7 reports for all 6 types (skip R1–IRG). */
  hawalaTableOnly?: boolean;
}

export interface TresorSlicePreview {
  id: string;
  slice: TresorSliceKey;
  headcount: number;
  label_ar: string;
  label_fr: string;
}

export interface TresorSlicePack {
  slice: TresorSliceKey;
  mandatNo: string;
  headcount: number;
  r1: PaieListDocument[];
  r2: TresorRecapDocument | null;
  r4Avis: TresorAvisDocument[];
  /** Empty unless the slice is BANKS. */
  r4BankAvis: TresorBankAvisDocument[];
  r5Ichar: TresorIcharDocument | null;
  r6Chahadat: TresorChahadatAdaaDocument;
  r3Cnas: CnasDocument[];
  r3CnasDetail: CnasDetailDocument[];
  r3CosGlobal: CosGlobalDocument[];
  r3Cos: CosDocument[];
  rIrg: DeclarationG50Document | null;
}

export interface TresorDossierResult {
  ok: boolean;
  messageKey: string;
  messageParams?: Record<string, string | number>;
  tone: 'ok' | 'error';
  packs?: TresorSlicePack[];
  printedSlices?: number;
  hawalaTable?: TresorHawalaTableDocument | null;
  cnas14100?: TresorRecapDocument | null;
  cnas25Sanad?: TresorCnas25SanadDocument | null;
  cnas25Bayan?: TresorCnas25Document | null;
}

function isContractuel(slip: SlipRow): boolean {
  return (
    (slip.filiere_code ?? '').toLowerCase() === 'contractuel' ||
    (slip.employment_type ?? '').toLowerCase().includes('contract')
  );
}

async function loadSlipsForMonth(year: number, month: number): Promise<SlipRow[]> {
  const runs = await queryAll<{ id: string } & Record<string, unknown>>(
    `SELECT id FROM payroll_runs
     WHERE year=? AND month=? AND is_deleted=0
     ORDER BY updated_at DESC LIMIT 1`,
    [year, month],
  );
  const runId = runs[0]?.id;
  if (!runId) return [];
  return queryAll<SlipRow & Record<string, unknown>>(
    `SELECT p.id, p.employee_id,
            e.matricule, e.last_name_ar, e.first_name_ar,
            e.last_name_fr, e.first_name_fr,
            ${PAY_EMP_COLS_SQL},
            pm.code AS payment_method_code,
            pm.name_ar AS payment_name_ar,
            pm.name_fr AS payment_name_fr,
            ${PAY_BANK_COLS_SQL}
     FROM payslips p
     JOIN employees e ON e.id = p.employee_id AND e.is_deleted=0
     ${PAY_SNAP_JOIN_SQL}
     ${PAY_METHOD_JOIN_SQL}
     ${PAY_BANK_JOIN_SQL}
     WHERE p.run_id=? AND p.is_deleted=0
     ORDER BY e.last_name_ar`,
    [runId],
  ) as Promise<SlipRow[]>;
}

async function loadAdj(payslipId: string): Promise<SlipAdj> {
  const adjRows = await queryAll<SlipAdj & Record<string, unknown>>(
    `SELECT absence_days, mutuelle_da, oeuvre_social_da, other_deduction_da, monthly_ded_prior_year_da
     FROM payslips WHERE id=? AND is_deleted=0 LIMIT 1`,
    [payslipId],
  );
  return slipAdjFromRow(adjRows[0]);
}

type BuiltSlip = {
  calc: Awaited<ReturnType<typeof calcForPayslipPreferArchive>>;
  fullName: string;
  account: string;
  indexNo: number | null;
  /** نقاط الدرجة (echelon_index), e.g. 274 — not ordinal echelon */
  degree: string | number | null;
  /** نقاط المنصب الأعلى — sort key */
  postePoints: number | null;
  maritalStatus: string | null;
  childrenCount: number;
  paymentMethodCode: string | null | undefined;
  bankLabel_ar: string | null;
  bankLabel_fr: string | null;
  bankSortOrder: number | null;
  isContractuel: boolean;
  matricule: string;
  oeuvreSocial: number;
  monthlyDedPriorYear: number;
  monthlyDedCurrentYear: number;
};

async function buildSlipInputs(
  slips: SlipRow[],
  year: number,
  month: number,
): Promise<BuiltSlip[]> {
  const out: BuiltSlip[] = [];
  for (const slip of slips) {
    const worker = await loadWorkerForCalc(slip.employee_id);
    if (!worker) continue;
    const adj = await loadAdj(slip.id);
    const rend = await loadRendementMensuel(slip.employee_id, year, month);
    const calc = await calcForPayslipPreferArchive(slip.id, worker, adj, {
      rendementMensuel: rend,
    });
    const lnAr = (slip.last_name_ar ?? '').trim();
    const fnAr = (slip.first_name_ar ?? '').trim();
    const lnFr = (slip.last_name_fr ?? '').trim();
    const fnFr = (slip.first_name_fr ?? '').trim();
    const fullName =
      lnAr || fnAr ? `${lnAr} ${fnAr}`.trim() : `${lnFr} ${fnFr}`.trim();
    const accountRaw = await decodeFieldValue(worker.bank_account_enc ?? null);
    const account = accountRaw === '—' ? '' : accountRaw;
    out.push({
      calc,
      fullName,
      account,
      indexNo: worker.base_index ?? null,
      degree: worker.echelon_index ?? null,
      postePoints: worker.poste_superieur_index ?? null,
      maritalStatus: worker.marital_status ?? null,
      childrenCount: Number(worker.children_count ?? 0),
      paymentMethodCode: slip.payment_method_code,
      bankLabel_ar: bankShortLabel(slip, 'ar'),
      bankLabel_fr: bankShortLabel(slip, 'fr'),
      bankSortOrder: slip.bank_sort_order ?? null,
      isContractuel: isContractuel(slip),
      matricule: slip.matricule ?? '',
      oeuvreSocial: adj.oeuvre_social_da,
      monthlyDedPriorYear: adj.monthly_ded_prior_year_da,
      monthlyDedCurrentYear: adj.other_deduction_da,
    });
  }
  return out;
}

function sliceLabel(slice: TresorSliceKey): { ar: string; fr: string } {
  return {
    ar: `${workerKindLabel(slice.workerKind, 'ar')} · ${paymentModeLabel(slice.channel, 'ar')}`,
    fr: `${workerKindLabel(slice.workerKind, 'fr')} · ${paymentModeLabel(slice.channel, 'fr')}`,
  };
}

/** Preview non-empty slices for the wizard checklist. */
export async function previewTresorSlices(
  year: number,
  month: number,
): Promise<{ ok: boolean; messageKey?: string; slices: TresorSlicePreview[] }> {
  const slips = await loadSlipsForMonth(year, month);
  if (slips.length === 0) {
    return { ok: false, messageKey: 'tresor.noRun', slices: [] };
  }
  const built = await buildSlipInputs(slips, year, month);
  const slices: TresorSlicePreview[] = [];
  for (const slice of TRESOR_SLICE_ORDER) {
    const filtered = filterSlipsForTresorSlice(built, slice);
    if (filtered.length === 0) continue;
    const lab = sliceLabel(slice);
    slices.push({
      id: tresorSliceId(slice),
      slice,
      headcount: filtered.length,
      label_ar: lab.ar,
      label_fr: lab.fr,
    });
  }
  return { ok: true, slices };
}

/** One group per bank, ordered by `ref_bank.sort_order` then label (matches R1). */
function groupSlipsByBank(slips: BuiltSlip[]): BuiltSlip[][] {
  const byBank = new Map<string, BuiltSlip[]>();
  for (const s of slips) {
    const code = (s.paymentMethodCode ?? '').toUpperCase();
    const label = (s.bankLabel_ar ?? '').trim() || (s.bankLabel_fr ?? '').trim();
    const key = `${code}|${label || code}`;
    const list = byBank.get(key) ?? [];
    list.push(s);
    byBank.set(key, list);
  }
  const minOrder = (g: BuiltSlip[]) =>
    Math.min(...g.map((x) => (x.bankSortOrder != null && x.bankSortOrder > 0 ? x.bankSortOrder : 999999)));
  return [...byBank.entries()]
    .sort(([ka, a], [kb, b]) => minOrder(a) - minOrder(b) || ka.localeCompare(kb, 'ar'))
    .map(([, g]) => g);
}

function buildPackForSlice(
  built: BuiltSlip[],
  slice: TresorSliceKey,
  opts: {
    year: number;
    month: number;
    mandatNo: string;
    mandatDate: string;
    org: Awaited<ReturnType<typeof loadOrgHeader>>;
    meta: Awaited<ReturnType<typeof loadTresorMeta>>;
  },
): TresorSlicePack | null {
  const filtered = filterSlipsForTresorSlice(built, slice);
  if (filtered.length === 0) return null;

  const meta = tresorMetaForWorkerKind(opts.meta, slice.workerKind);
  const monthAr = payrollMonthNameAr(opts.month);
  const monthFr = payrollMonthNameFr(opts.month);
  // Subject = month only — no corps / payment-channel suffix (comptable request).
  const subject_ar = `دفع مرتب شهر ${monthAr} ${opts.year}`;
  const subject_fr = `Paiement salaires ${monthFr} ${opts.year}`;
  const paymentMode_ar = paymentModeLabel(slice.channel, 'ar');
  const paymentMode_fr = paymentModeLabel(slice.channel, 'fr');
  const paymentMode = paymentMode_fr;
  const programCodes = formatTresorProgramCodes(opts.meta);

  const paieInputs: PaieListSlipInput[] = filtered.map((s) => ({
    calc: s.calc,
    fullName: s.fullName,
    account: s.account,
    indexNo: s.indexNo,
    degree: s.degree,
    postePoints: s.postePoints,
    maritalStatus: s.maritalStatus,
    childrenCount: s.childrenCount,
    paymentMethodCode: s.paymentMethodCode,
    bankLabel_ar: s.bankLabel_ar,
    bankLabel_fr: s.bankLabel_fr,
    bankSortOrder: s.bankSortOrder,
    isContractuel: s.isContractuel,
    monthlyDedPriorYear: s.monthlyDedPriorYear,
    monthlyDedCurrentYear: s.monthlyDedCurrentYear,
  }));

  const r1 = buildPaieListDocuments({
    slips: paieInputs,
    year: opts.year,
    month: opts.month,
    org: opts.org,
    ordonnateurCode: opts.meta.ordonnateur_code,
    pack: {
      mandatNo: opts.mandatNo,
      mandatDate: opts.mandatDate,
      treasurer_ar: opts.meta.treasurer_ar,
      treasurer_fr: opts.meta.treasurer_fr,
      programCodes,
      subject_ar,
      subject_fr,
      paymentMode_ar,
      paymentMode_fr,
      articleSalary: meta.article_salary,
      articleIndemnity: meta.article_indemnity,
      articleFamily: opts.meta.article_family,
      articleCos: opts.meta.article_cos,
      articleOther: opts.meta.article_other,
      accountSs: opts.meta.account_ss,
      accountMonthlyPrior: opts.meta.account_monthly_prior,
      accountMonthlyCurrent: opts.meta.account_monthly_current,
      accountIrg: opts.meta.account_irg,
      program_portfolio: opts.meta.program_portfolio,
      program: opts.meta.program,
      sub_program: opts.meta.sub_program,
      activity: opts.meta.activity,
      sub_activity: opts.meta.sub_activity,
      program_portfolio_label_ar: opts.meta.program_portfolio_label_ar,
      program_portfolio_label_fr: opts.meta.program_portfolio_label_fr,
      program_label_ar: opts.meta.program_label_ar,
      program_label_fr: opts.meta.program_label_fr,
      sub_program_label_ar: opts.meta.sub_program_label_ar,
      sub_program_label_fr: opts.meta.sub_program_label_fr,
      activity_label_ar: opts.meta.activity_label_ar,
      activity_label_fr: opts.meta.activity_label_fr,
      sub_activity_label_ar: opts.meta.sub_activity_label_ar,
      sub_activity_label_fr: opts.meta.sub_activity_label_fr,
      compte_tresor: opts.meta.compte_tresor,
      rit: opts.meta.rit,
      nif: opts.meta.nif,
      show_rit: metaForReport(opts.meta, 'r1').show_rit,
      show_nif: metaForReport(opts.meta, 'r1').show_nif,
    },
  });

  const r2 = buildTresorMandatRecap({
    slips: filtered.map((s) => ({
      calc: s.calc,
      paymentMethodCode: s.paymentMethodCode,
      paymentMethodLabel: s.bankLabel_ar || s.bankLabel_fr || s.paymentMethodCode,
      bankSortOrder: s.bankSortOrder,
      isContractuel: s.isContractuel,
      oeuvreSocial: s.oeuvreSocial,
    })),
    org: opts.org,
    meta: metaForReport(meta, 'r2'),
    paymentCount: r1[0]?.pageCount ?? r1.length,
    pack: {
      year: opts.year,
      month: opts.month,
      mandatNo: opts.mandatNo,
      mandatDate: opts.mandatDate,
      paymentMode,
      subject_ar,
      subject_fr,
    },
  });

  const r3Cnas = buildCnasDocuments({
    slips: filtered.map((s) => ({
      calc: s.calc,
      paymentMethodCode: s.paymentMethodCode,
      isContractuel: s.isContractuel,
      fullName: s.fullName,
      indexNo: s.indexNo,
      degree: s.degree,
      postePoints: s.postePoints,
    })),
    year: opts.year,
    month: opts.month,
    org: opts.org,
    ordonnateurCode: opts.meta.ordonnateur_code,
    accountNo:
      opts.meta.cnas_account ||
      opts.meta.cnas_beneficiary_account ||
      undefined,
    mandatNo: opts.mandatNo,
    mandatDate: opts.mandatDate,
    subject_ar,
    subject_fr,
    meta: metaForReport(opts.meta, 'r3Cnas'),
  });

  const r3CnasDetail = buildCnasDetailDocuments({
    slips: filtered.map((s) => ({
      calc: s.calc,
      paymentMethodCode: s.paymentMethodCode,
      isContractuel: s.isContractuel,
      fullName: s.fullName,
      indexNo: s.indexNo,
      degree: s.degree,
      postePoints: s.postePoints,
    })),
    year: opts.year,
    month: opts.month,
    org: opts.org,
    ordonnateurCode: opts.meta.ordonnateur_code,
    accountNo:
      opts.meta.cnas_account ||
      opts.meta.cnas_beneficiary_account ||
      undefined,
    mandatNo: opts.mandatNo,
    mandatDate: opts.mandatDate,
    subject_ar,
    subject_fr,
    meta: metaForReport(opts.meta, 'r3CnasDetail'),
  });

  const r3CosGlobal = buildCosGlobalDocuments({
    slips: filtered.map((s) => ({
      matricule: s.matricule,
      fullName: s.fullName,
      oeuvreSocial: s.oeuvreSocial,
      baseImposable: s.calc.baseImposable,
      paymentMethodCode: s.paymentMethodCode,
      isContractuel: s.isContractuel,
      indexNo: s.indexNo,
      degree: s.degree,
      postePoints: s.postePoints,
    })),
    year: opts.year,
    month: opts.month,
    org: opts.org,
    ordonnateurCode: opts.meta.ordonnateur_code,
    accountNo: opts.meta.cos_account || undefined,
    mandatNo: opts.mandatNo,
    mandatDate: opts.mandatDate,
    subject_ar,
    subject_fr,
    meta: metaForReport(opts.meta, 'r3CosGlobal'),
  });

  const r3Cos = buildCosDocuments({
    slips: filtered.map((s) => ({
      matricule: s.matricule,
      fullName: s.fullName,
      oeuvreSocial: s.oeuvreSocial,
      paymentMethodCode: s.paymentMethodCode,
      isContractuel: s.isContractuel,
      indexNo: s.indexNo,
      degree: s.degree,
      postePoints: s.postePoints,
    })),
    year: opts.year,
    month: opts.month,
    org: opts.org,
    ordonnateurCode: opts.meta.ordonnateur_code,
    accountNo: opts.meta.cos_account || undefined,
    mandatNo: opts.mandatNo,
    mandatDate: opts.mandatDate,
    subject_ar,
    subject_fr,
    meta: metaForReport(opts.meta, 'r3Cos'),
  });

  const avisSubject_ar = `شهر ${monthAr} ${opts.year}`;
  const avisSubject_fr = `Mois ${monthFr} ${opts.year}`;
  // BANKS: R4 is split per bank (same order as R1); other channels stay one group.
  const bankGroups =
    slice.channel === 'BANKS' ? groupSlipsByBank(filtered) : [filtered];
  const singleBank = bankGroups.length === 1;
  const bankAr = singleBank
    ? (filtered[0]?.bankLabel_ar ?? paymentMode_ar)
    : paymentMode_ar;
  const bankFr = singleBank
    ? (filtered[0]?.bankLabel_fr ?? paymentMode_fr)
    : paymentMode_fr;

  const r4Avis = buildTresorAvisDocumentsForSlice({
    slips: filtered.map((s) => ({
      fullName: s.fullName,
      account: s.account,
      net: s.calc.net,
      paymentMethodCode: s.paymentMethodCode,
      bankLabel_ar: s.bankLabel_ar,
      bankLabel_fr: s.bankLabel_fr,
      bankSortOrder: s.bankSortOrder,
      isContractuel: s.isContractuel,
      indexNo: s.indexNo,
      degree: s.degree,
      postePoints: s.postePoints,
    })),
    year: opts.year,
    month: opts.month,
    org: opts.org,
    meta: metaForReport(meta, 'r4'),
    mandatNo: opts.mandatNo,
    mandatDate: opts.mandatDate,
    subject_ar: avisSubject_ar,
    subject_fr: avisSubject_fr,
    paymentMode_ar,
    paymentMode_fr,
    employeesLabel_ar: workerKindLabel(slice.workerKind, 'ar'),
    employeesLabel_fr: workerKindLabel(slice.workerKind, 'fr'),
    bankLabel_ar: bankAr ?? paymentMode_ar,
    bankLabel_fr: bankFr ?? paymentMode_fr,
    channel: slice.channel,
    workerKind: slice.workerKind,
  });

  const r4BankAvis =
    slice.channel === 'BANKS' || slice.channel === 'TRESOR'
      ? buildTresorBankAvisDocuments({
          groups: bankGroups.map((group) => ({
            bankLabel_ar: group[0]?.bankLabel_ar || paymentMode_ar,
            bankLabel_fr: group[0]?.bankLabel_fr || paymentMode_fr,
            slips: group.map((s) => ({
              fullName: s.fullName,
              account: s.account,
              net: s.calc.net,
              indexNo: s.indexNo,
              degree: s.degree,
              postePoints: s.postePoints,
            })),
          })),
          year: opts.year,
          month: opts.month,
          org: opts.org,
          meta: metaForReport(meta, 'r4Bank'),
          mandatNo: opts.mandatNo,
          mandatDate: opts.mandatDate,
          subject_ar,
          subject_fr,
          paymentMode_ar,
          paymentMode_fr,
          employeesLabel_ar: workerKindLabel(slice.workerKind, 'ar'),
          employeesLabel_fr: workerKindLabel(slice.workerKind, 'fr'),
        })
      : [];

  const r5Ichar = buildTresorIcharDocument({
    slips: filtered.map((s) => ({ oeuvreSocial: s.oeuvreSocial })),
    year: opts.year,
    month: opts.month,
    org: opts.org,
    meta: metaForReport(meta, 'r5'),
    mandatNo: opts.mandatNo,
    mandatDate: opts.mandatDate,
    subject_ar,
    subject_fr,
    paymentMode_ar,
    paymentMode_fr,
    employeesLabel_ar: workerKindLabel(slice.workerKind, 'ar'),
    employeesLabel_fr: workerKindLabel(slice.workerKind, 'fr'),
    bankLabel_ar: bankAr ?? paymentMode_ar,
    bankLabel_fr: bankFr ?? paymentMode_fr,
  });

  const r6Chahadat = buildTresorChahadatAdaaDocument({
    year: opts.year,
    month: opts.month,
    org: opts.org,
    meta: metaForReport(meta, 'r6'),
    mandatNo: opts.mandatNo,
    mandatDate: opts.mandatDate,
    channel: slice.channel,
    workerKind: slice.workerKind,
    paymentMode_ar,
    paymentMode_fr,
    employeesLabel_ar: workerKindLabel(slice.workerKind, 'ar'),
    employeesLabel_fr: workerKindLabel(slice.workerKind, 'fr'),
    bankLabel_ar: bankAr ?? paymentMode_ar,
    bankLabel_fr: bankFr ?? paymentMode_fr,
  });

  const totalBase = filtered.reduce((s, x) => s + (x.calc.baseImposable ?? 0), 0);
  const totalIrg = filtered.reduce((s, x) => s + (x.calc.irg ?? 0), 0);
  const totalSs = filtered.reduce((s, x) => s + (x.calc.ss ?? 0), 0);
  const rIrg = buildDeclarationG50Document({
    year: opts.year,
    month: opts.month,
    org: opts.org,
    ordonnateurCode: opts.meta.ordonnateur_code,
    headcount: filtered.length,
    totalBase,
    totalIrg,
    totalSs,
    nif: opts.meta.nif,
    mandatNo: opts.mandatNo,
    quittanceNo: opts.mandatNo,
    paymentMode: paymentMode_fr,
    workerType: workerKindLabel(slice.workerKind, 'fr'),
  });

  return {
    slice,
    mandatNo: opts.mandatNo,
    headcount: filtered.length,
    r1,
    r2,
    r4Avis,
    r4BankAvis,
    r5Ichar,
    r6Chahadat,
    r3Cnas,
    r3CnasDetail,
    r3CosGlobal,
    r3Cos,
    rIrg,
  };
}

/** Build packs for selected / all non-empty slices (no print). */
export async function buildTresorDossierPacks(
  options: TresorDossierOptions,
): Promise<TresorDossierResult> {
  const slips = await loadSlipsForMonth(options.year, options.month);
  if (slips.length === 0) {
    return { ok: false, messageKey: 'tresor.noRun', tone: 'error' };
  }
  const built = await buildSlipInputs(slips, options.year, options.month);
  const org = await loadOrgHeader();
  const meta = await loadTresorMeta();

  const allow =
    !options.sliceIds?.length ? null : new Set(options.sliceIds);

  // Packs (R1–R6): respect slice checkboxes.
  // Group 7: always global for the month (all non-empty types), independent of selection.
  const packs: TresorSlicePack[] = [];
  type HawalaSliceIn = Parameters<typeof buildTresorHawalaTableDocument>[0]['slices'][number];
  const group7Slices: HawalaSliceIn[] = [];
  let globalIndex = 0;
  for (const slice of TRESOR_SLICE_ORDER) {
    const filtered = filterSlipsForTresorSlice(built, slice);
    if (filtered.length === 0) continue;
    // Number only non-empty slices in the month, before applying checkbox filter:
    // empty methods are skipped, while unchecked existing methods keep their reserved number.
    const mandatNo = tresorMandatNoForSlice(
      options.mandatNoStart,
      globalIndex,
      options.incrementPerSlice,
    );
    globalIndex += 1;
    const slips = filtered.map((s) => ({
      calc: s.calc,
      paymentMethodCode: s.paymentMethodCode,
      paymentMethodLabel: s.bankLabel_ar || s.bankLabel_fr,
      isContractuel: s.isContractuel,
      oeuvreSocial: s.oeuvreSocial,
    }));
    group7Slices.push({
      workerKind: slice.workerKind,
      channel: slice.channel,
      mandatNo,
      slips,
    });

    const id = tresorSliceId(slice);
    if (allow && !allow.has(id)) continue;
    if (options.hawalaTableOnly) continue;
    const pack = buildPackForSlice(built, slice, {
      year: options.year,
      month: options.month,
      mandatNo,
      mandatDate: options.mandatDate,
      org,
      meta,
    });
    if (pack) packs.push(pack);
  }

  if (group7Slices.length === 0) {
    return { ok: false, messageKey: 'tresor.noSlices', tone: 'error' };
  }
  if (!options.hawalaTableOnly && packs.length === 0) {
    return { ok: false, messageKey: 'tresor.noSlices', tone: 'error' };
  }
  const wantTable = options.includeHawalaTable !== false;
  const want14100 = options.includeCnas14100 !== false;
  const want25Sanad = options.includeCnas25Sanad !== false;
  const want25Bayan = options.includeCnas25Bayan !== false;
  const allHawalaSlips = group7Slices.flatMap((s) => s.slips);
  const group7MandatNo = tresorMandatNoForSlice(
    options.mandatNoStart,
    group7Slices.length,
    true,
  );
  // Single source of truth for the month's 25% CNAS total: sum of per-slice 25%
  // lines from بيان 25% so حوالة 14100, سند 25%, بيان 25%, and جدول الحوالات match to 0.00 DA.
  const cnas25BayanDoc =
    want25Bayan || want14100 || want25Sanad || wantTable
      ? buildTresorCnas25BayanDocument({
          slices: group7Slices.map((s) => ({
            workerKind: s.workerKind,
            channel: s.channel,
            mandatNo: s.mandatNo,
            slips: s.slips.map((x) => ({
              calc: x.calc,
              paymentMethodCode: x.paymentMethodCode,
              isContractuel: s.workerKind === 'contractuel' || x.isContractuel,
            })),
          })),
          year: options.year,
          month: options.month,
          parentHawalaNo: group7MandatNo,
          mandatDate: options.mandatDate,
          org,
          meta: metaForReport(meta, 'cnas25Bayan'),
        })
      : null;
  const sharedCnas25Total = cnas25BayanDoc?.totalPatronal;
  const cnas14100Doc =
    want14100 || wantTable
      ? buildTresorCnas14100Document({
          slips: allHawalaSlips,
          year: options.year,
          month: options.month,
          mandatNo: group7MandatNo,
          mandatDate: options.mandatDate,
          org,
          meta: metaForReport(meta, 'cnas14100'),
          amountOverride: sharedCnas25Total,
        })
      : null;
  const cnas14100 = want14100 ? cnas14100Doc : null;
  const hawalaTable = wantTable
    ? buildTresorHawalaTableDocument({
        slices: group7Slices,
        year: options.year,
        month: options.month,
        tableDate: options.mandatDate,
        org,
        meta: metaForReport(meta, 'hawalaTable'),
        cnas14100: cnas14100Doc
          ? {
              mandatNo: group7MandatNo,
              amount: cnas14100Doc.net,
              article: tresorCnas14100Article(meta),
            }
          : null,
      })
    : null;
  const cnas25Sanad = want25Sanad
    ? buildTresorCnas25SanadDocument({
        slips: allHawalaSlips,
        year: options.year,
        month: options.month,
        mandatNo: group7MandatNo,
        mandatDate: options.mandatDate,
        org,
        meta: metaForReport(meta, 'cnas25Sanad'),
        amountOverride: sharedCnas25Total,
      })
    : null;
  const cnas25Bayan = want25Bayan ? cnas25BayanDoc : null;
  return {
    ok: true,
    messageKey: 'tresor.packsReady',
    messageParams: { count: packs.length },
    tone: 'ok',
    packs,
    hawalaTable,
    cnas14100,
    cnas25Sanad,
    cnas25Bayan,
  };
}

async function printSlicePack(
  pack: TresorSlicePack,
  locale: DocumentLocale,
  reports?: TresorSliceReportFlags,
): Promise<boolean> {
  if (tresorReportOn(reports, 'includeR1') && pack.r1.length > 0) {
    if (!(await openPaieListPrint(pack.r1, locale))) return false;
  }
  if (tresorReportOn(reports, 'includeR2') && pack.r2) {
    if (!(await openTresorRecapPrint(pack.r2, locale))) return false;
  }
  if (tresorReportOn(reports, 'includeR4') && pack.r4Avis.length > 0) {
    if (!(await openTresorAvisPrint(pack.r4Avis, locale))) return false;
  }
  if (tresorReportOn(reports, 'includeR4Bank') && pack.r4BankAvis.length > 0) {
    if (!(await openTresorBankAvisPrint(pack.r4BankAvis, locale))) return false;
  }
  if (tresorReportOn(reports, 'includeR5') && pack.r5Ichar) {
    if (!(await openTresorIcharPrint(pack.r5Ichar, locale))) return false;
  }
  if (tresorReportOn(reports, 'includeR6')) {
    if (!(await openTresorChahadatPrint(pack.r6Chahadat, locale))) return false;
  }
  {
    const wantCnas = tresorReportOn(reports, 'includeR3Cnas') && pack.r3Cnas.length > 0;
    const wantCnasDetail =
      tresorReportOn(reports, 'includeR3CnasDetail') && pack.r3CnasDetail.length > 0;
    if (wantCnas && wantCnasDetail) {
      if (!(await openCnasBundlePrint(pack.r3Cnas, pack.r3CnasDetail, locale))) return false;
    } else if (wantCnas) {
      if (!(await openCnasPrint(pack.r3Cnas, locale))) return false;
    } else if (wantCnasDetail) {
      if (!(await openCnasDetailPrint(pack.r3CnasDetail, locale))) return false;
    }
  }
  {
    const wantCosGlobal =
      tresorReportOn(reports, 'includeR3CosGlobal') && pack.r3CosGlobal.length > 0;
    const wantCos = tresorReportOn(reports, 'includeR3Cos') && pack.r3Cos.length > 0;
    if (wantCosGlobal && wantCos) {
      if (!(await openCosBundlePrint(pack.r3CosGlobal, pack.r3Cos, locale))) return false;
    } else if (wantCosGlobal) {
      if (!(await openCosGlobalPrint(pack.r3CosGlobal, locale))) return false;
    } else if (wantCos) {
      if (!(await openCosPrint(pack.r3Cos, locale))) return false;
    }
  }
  if (tresorReportOn(reports, 'includeRIrg') && pack.rIrg) {
    if (!(await openDeclarationG50Print(pack.rIrg, locale))) return false;
  }
  return true;
}

/** Group 7 extras: 14100 then جدول الحوالات (future reports go here). */
async function printGroup7(
  built: TresorDossierResult,
  options: TresorDossierOptions,
): Promise<boolean> {
  if (options.includeCnas14100 !== false && built.cnas14100) {
    if (!(await openTresorCnas14100Print(built.cnas14100, options.locale))) {
      return false;
    }
  }
  if (options.includeCnas25Sanad !== false && built.cnas25Sanad) {
    if (!(await openTresorCnas25SanadPrint(built.cnas25Sanad, options.locale))) {
      return false;
    }
  }
  if (options.includeCnas25Bayan !== false && built.cnas25Bayan) {
    if (!(await openTresorCnas25BayanPrint(built.cnas25Bayan, options.locale))) {
      return false;
    }
  }
  if (options.includeHawalaTable !== false && built.hawalaTable) {
    if (!(await openTresorHawalaTablePrint(built.hawalaTable, options.locale))) {
      return false;
    }
  }
  return true;
}

/** Build + print packs in order R1→R2→R4→R5→R6→R3 per slice, then group 7. */
export async function runTresorDossier(
  options: TresorDossierOptions,
): Promise<TresorDossierResult> {
  savePrintLocale(options.locale);
  const built = await buildTresorDossierPacks({
    ...options,
    includeHawalaTable: options.includeHawalaTable,
    includeCnas14100: options.includeCnas14100,
  });
  if (!built.ok) return built;

  if (options.hawalaTableOnly) {
    if (
      !built.hawalaTable &&
      !built.cnas14100 &&
      !built.cnas25Sanad &&
      !built.cnas25Bayan
    ) {
      return { ok: false, messageKey: 'tresor.noSlices', tone: 'error' };
    }
    const okG7 = await printGroup7(built, options);
    if (!okG7) {
      return {
        ok: false,
        messageKey: 'tresor.printBlocked',
        messageParams: { printed: 0, total: 1 },
        tone: 'error',
        hawalaTable: built.hawalaTable,
        cnas14100: built.cnas14100,
        cnas25Sanad: built.cnas25Sanad,
        cnas25Bayan: built.cnas25Bayan,
      };
    }
    return {
      ok: true,
      messageKey: 'tresor.hawalaTableOnlyOk',
      messageParams: { count: built.hawalaTable?.rows.length ?? 0 },
      tone: 'ok',
      hawalaTable: built.hawalaTable,
      cnas14100: built.cnas14100,
      cnas25Sanad: built.cnas25Sanad,
      cnas25Bayan: built.cnas25Bayan,
      printedSlices: 0,
    };
  }

  if (!built.packs) return built;

  let printed = 0;
  for (const pack of built.packs) {
    const ok = await printSlicePack(pack, options.locale, options.reports);
    if (!ok) {
      return {
        ok: false,
        messageKey: 'tresor.printBlocked',
        messageParams: { printed, total: built.packs.length },
        tone: 'error',
        packs: built.packs,
        printedSlices: printed,
        hawalaTable: built.hawalaTable,
        cnas14100: built.cnas14100,
        cnas25Sanad: built.cnas25Sanad,
        cnas25Bayan: built.cnas25Bayan,
      };
    }
    printed += 1;
  }

  const extra = built.cnas14100 && options.includeCnas14100 !== false ? 1 : 0;
  const okG7 = await printGroup7(built, options);
  if (!okG7) {
    return {
      ok: false,
      messageKey: 'tresor.printBlocked',
      messageParams: { printed, total: built.packs.length },
      tone: 'error',
      packs: built.packs,
      printedSlices: printed,
      hawalaTable: built.hawalaTable,
      cnas14100: built.cnas14100,
      cnas25Sanad: built.cnas25Sanad,
      cnas25Bayan: built.cnas25Bayan,
    };
  }

  return {
    ok: true,
    messageKey: 'tresor.printOk',
    messageParams: { count: printed },
    tone: 'ok',
    packs: built.packs,
    printedSlices: printed + extra,
    hawalaTable: built.hawalaTable,
    cnas14100: built.cnas14100,
    cnas25Sanad: built.cnas25Sanad,
    cnas25Bayan: built.cnas25Bayan,
  };
}
