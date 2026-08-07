/**
 * Epic TD — build & print Trésor dossier packs (R1→R2→R3 per slice).
 */
import {
  buildCnasDocuments,
  buildCosDocuments,
  buildPaieListDocuments,
  buildTresorMandatRecap,
  filterSlipsForTresorSlice,
  formatTresorProgramCodes,
  paymentModeLabel,
  tresorSliceId,
  tresorMandatNoForSlice,
  TRESOR_SLICE_ORDER,
  workerKindLabel,
  type CnasDocument,
  type CosDocument,
  type PaieListDocument,
  type PaieListSlipInput,
  type TresorRecapDocument,
  type TresorSliceKey,
} from '@paie/shared';
import { queryAll } from '../../db/client';
import type { DocumentLocale } from '../../types/printTemplate';
import { loadOrgHeader } from '../print/loadOrgHeader';
import { loadTresorMeta } from '../print/loadTresorMeta';
import {
  openCnasPrint,
  openCosPrint,
  openPaieListPrint,
  openTresorRecapPrint,
  savePrintLocale,
} from '../print/openDecomptePrint';
import {
  calcForWorker,
  decodeFieldValue,
  loadRendementMensuel,
  loadWorkerForCalc,
  parseDa,
  type SlipAdj,
} from './payrollCalc';
import { listPayrollRuns } from './runPayrollReport';

export { listPayrollRuns };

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
  r3Cnas: CnasDocument[];
  r3Cos: CosDocument[];
}

export interface TresorDossierResult {
  ok: boolean;
  messageKey: string;
  messageParams?: Record<string, string | number>;
  tone: 'ok' | 'error';
  packs?: TresorSlicePack[];
  printedSlices?: number;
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
            e.employment_type, e.filiere_code,
            pm.code AS payment_method_code,
            pm.name_ar AS payment_name_ar,
            pm.name_fr AS payment_name_fr
     FROM payslips p
     JOIN employees e ON e.id = p.employee_id
     LEFT JOIN ref_payment_method pm ON pm.id = e.payment_method_id AND pm.is_deleted=0
     WHERE p.run_id=? AND p.is_deleted=0
     ORDER BY e.last_name_ar`,
    [runId],
  ) as Promise<SlipRow[]>;
}

async function loadAdj(payslipId: string): Promise<SlipAdj> {
  const adjRows = await queryAll<SlipAdj & Record<string, unknown>>(
    `SELECT absence_days, mutuelle_da, oeuvre_social_da, other_deduction_da
     FROM payslips WHERE id=? AND is_deleted=0 LIMIT 1`,
    [payslipId],
  );
  return {
    absence_days: parseDa(adjRows[0]?.absence_days),
    mutuelle_da: parseDa(adjRows[0]?.mutuelle_da),
    oeuvre_social_da: parseDa(adjRows[0]?.oeuvre_social_da),
    other_deduction_da: parseDa(adjRows[0]?.other_deduction_da),
  };
}

type BuiltSlip = {
  calc: ReturnType<typeof calcForWorker>;
  fullName: string;
  account: string;
  indexNo: number | null;
  paymentMethodCode: string | null | undefined;
  bankLabel_ar: string | null;
  bankLabel_fr: string | null;
  isContractuel: boolean;
  matricule: string;
  oeuvreSocial: number;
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
    const calc = calcForWorker(worker, adj, { rendementMensuel: rend });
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
      paymentMethodCode: slip.payment_method_code,
      bankLabel_ar: slip.payment_name_ar ?? slip.payment_method_code,
      bankLabel_fr: slip.payment_name_fr ?? slip.payment_method_code,
      isContractuel: isContractuel(slip),
      matricule: slip.matricule ?? '',
      oeuvreSocial: adj.oeuvre_social_da,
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

  const lab = sliceLabel(slice);
  const subject_ar = `دفع مرتب شهر ${opts.month} ${opts.year} — ${lab.ar}`;
  const subject_fr = `Paiement salaires ${opts.month}/${opts.year} — ${lab.fr}`;
  const paymentMode_ar = paymentModeLabel(slice.channel, 'ar');
  const paymentMode_fr = paymentModeLabel(slice.channel, 'fr');
  const paymentMode = paymentMode_fr;
  const programCodes = formatTresorProgramCodes(opts.meta);

  const paieInputs: PaieListSlipInput[] = filtered.map((s) => ({
    calc: s.calc,
    fullName: s.fullName,
    account: s.account,
    indexNo: s.indexNo,
    paymentMethodCode: s.paymentMethodCode,
    bankLabel_ar: s.bankLabel_ar,
    bankLabel_fr: s.bankLabel_fr,
    isContractuel: s.isContractuel,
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
    },
  });

  const r2 = buildTresorMandatRecap({
    slips: filtered.map((s) => ({
      calc: s.calc,
      paymentMethodCode: s.paymentMethodCode,
      isContractuel: s.isContractuel,
      oeuvreSocial: s.oeuvreSocial,
    })),
    org: opts.org,
    meta: opts.meta,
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
    })),
    year: opts.year,
    month: opts.month,
    org: opts.org,
    ordonnateurCode: opts.meta.ordonnateur_code,
    accountNo: opts.meta.cnas_account || undefined,
    mandatNo: opts.mandatNo,
    mandatDate: opts.mandatDate,
    subject_ar,
    subject_fr,
  });

  const r3Cos = buildCosDocuments({
    slips: filtered.map((s) => ({
      matricule: s.matricule,
      fullName: s.fullName,
      oeuvreSocial: s.oeuvreSocial,
      paymentMethodCode: s.paymentMethodCode,
      isContractuel: s.isContractuel,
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
  });

  return {
    slice,
    mandatNo: opts.mandatNo,
    headcount: filtered.length,
    r1,
    r2,
    r3Cnas,
    r3Cos,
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

  const allow = options.sliceIds?.length
    ? new Set(options.sliceIds)
    : null;

  const packs: TresorSlicePack[] = [];
  let index = 0;
  for (const slice of TRESOR_SLICE_ORDER) {
    const id = tresorSliceId(slice);
    if (allow && !allow.has(id)) continue;
    const filtered = filterSlipsForTresorSlice(built, slice);
    if (filtered.length === 0) continue;
    const mandatNo = tresorMandatNoForSlice(
      options.mandatNoStart,
      index,
      options.incrementPerSlice,
    );
    index += 1;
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

  if (packs.length === 0) {
    return { ok: false, messageKey: 'tresor.noSlices', tone: 'error' };
  }
  return {
    ok: true,
    messageKey: 'tresor.packsReady',
    messageParams: { count: packs.length },
    tone: 'ok',
    packs,
  };
}

async function printSlicePack(
  pack: TresorSlicePack,
  locale: DocumentLocale,
): Promise<boolean> {
  if (pack.r1.length > 0) {
    if (!(await openPaieListPrint(pack.r1, locale))) return false;
  }
  if (pack.r2) {
    if (!(await openTresorRecapPrint(pack.r2, locale))) return false;
  }
  if (pack.r3Cnas.length > 0) {
    if (!(await openCnasPrint(pack.r3Cnas, locale))) return false;
  }
  if (pack.r3Cos.length > 0) {
    if (!(await openCosPrint(pack.r3Cos, locale))) return false;
  }
  return true;
}

/** Build + print packs in order R1→R2→R3 per slice. */
export async function runTresorDossier(
  options: TresorDossierOptions,
): Promise<TresorDossierResult> {
  savePrintLocale(options.locale);
  const built = await buildTresorDossierPacks(options);
  if (!built.ok || !built.packs) return built;

  let printed = 0;
  for (const pack of built.packs) {
    const ok = await printSlicePack(pack, options.locale);
    if (!ok) {
      return {
        ok: false,
        messageKey: 'tresor.printBlocked',
        messageParams: { printed, total: built.packs.length },
        tone: 'error',
        packs: built.packs,
        printedSlices: printed,
      };
    }
    printed += 1;
  }

  return {
    ok: true,
    messageKey: 'tresor.printOk',
    messageParams: { count: printed },
    tone: 'ok',
    packs: built.packs,
    printedSlices: printed,
  };
}
