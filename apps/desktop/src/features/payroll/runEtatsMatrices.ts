/**
 * Epic EM — build & print états matrices + fiche d'engagement.
 */
import {
  buildEtatEffectifs,
  buildFicheEngagement,
  buildMatriceComplementaire,
  buildMatriceInitiale,
  engagementImputationFromMeta,
  isMarriedForAllowances,
  isSingleForAllowances,
  type MatrixSlipInput,
} from '@paie/shared';
import { queryAll } from '../../db/client';
import type { DocumentLocale } from '../../types/printTemplate';
import { loadBankAsciiConfig } from '../export/loadBankAsciiConfig';
import { loadOrgHeader } from '../print/loadOrgHeader';
import { loadTresorMeta } from '../print/loadTresorMeta';
import {
  openEtatEffectifsPrint,
  openEtatsMatricesPrint,
  openFicheEngagementPrint,
  savePrintLocale,
} from '../print/openDecomptePrint';
import {
  calcForWorker,
  loadRendementMensuel,
  loadWorkerForCalc,
  parseDa,
  type SlipAdj,
} from './payrollCalc';
import { listPayrollRuns } from './runPayrollReport';

export { listPayrollRuns };

export type MatrixReportKind = 'initiale' | 'complementaire' | 'engagement' | 'effectifs';

export interface EtatsMatricesOptions {
  kind: MatrixReportKind;
  year: number;
  month: number;
  locale: DocumentLocale;
  /** Editable placeholders for engagement */
  chapitre?: string;
  article?: string;
}

export interface EtatsMatricesResult {
  ok: boolean;
  messageKey: string;
  messageParams?: Record<string, string | number>;
  tone: 'ok' | 'error';
}

interface SlipRow {
  id: string;
  employee_id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
}

function fail(messageKey: string, messageParams?: Record<string, string | number>): EtatsMatricesResult {
  return { ok: false, messageKey, messageParams, tone: 'error' };
}

function ok(messageKey: string, messageParams?: Record<string, string | number>): EtatsMatricesResult {
  return { ok: true, messageKey, messageParams, tone: 'ok' };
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
    `SELECT p.id, p.employee_id, e.matricule, e.last_name_ar, e.first_name_ar
     FROM payslips p
     JOIN employees e ON e.id = p.employee_id
     WHERE p.run_id=? AND p.is_deleted=0
     ORDER BY e.last_name_ar`,
    [runId],
  ) as Promise<SlipRow[]>;
}

function familyStatusLabel(marital: string | null | undefined, locale: 'ar' | 'fr'): string {
  if (isMarriedForAllowances(marital)) return locale === 'fr' ? 'Marié(e)' : 'متزوج';
  if (isSingleForAllowances(marital)) return locale === 'fr' ? 'Célibataire' : 'أعزب';
  return (marital ?? '').trim() || (locale === 'fr' ? '—' : '—');
}

async function buildMatrixInputs(
  slips: SlipRow[],
  year: number,
  month: number,
): Promise<MatrixSlipInput[]> {
  const out: MatrixSlipInput[] = [];
  for (const slip of slips) {
    const worker = await loadWorkerForCalc(slip.employee_id);
    if (!worker) continue;
    const adj = await loadAdj(slip.id);
    const rend = await loadRendementMensuel(slip.employee_id, year, month);
    const calc = calcForWorker(worker, adj, { rendementMensuel: rend });
    const isContractuel =
      (worker.filiere_code ?? '').toLowerCase() === 'contractuel' ||
      (worker.employment_type ?? '').toLowerCase().includes('contract');
    out.push({
      employeeId: slip.employee_id,
      matricule: slip.matricule ?? '',
      fullName: `${slip.last_name_ar ?? ''} ${slip.first_name_ar ?? ''}`.trim(),
      gradeLabel: (worker.grade_name_ar ?? '').trim() || '—',
      familyStatus: familyStatusLabel(worker.marital_status, 'ar'),
      childrenCount: Number(worker.children_count ?? 0),
      isContractuel,
      salairePrincipal: calc.salairePrincipal,
      totalPrimes: calc.totalPrimes,
      baseImposable: calc.baseImposable,
      ss: calc.ss,
      irg: calc.irg,
      net: calc.net,
    });
  }
  return out;
}

function priorPeriod(year: number, month: number): { year: number; month: number } {
  if (month <= 1) return { year: year - 1, month: 12 };
  return { year, month: month - 1 };
}

export async function runEtatsMatrices(
  options: EtatsMatricesOptions,
): Promise<EtatsMatricesResult> {
  savePrintLocale(options.locale);
  await loadOrgHeader();
  const bankCfg = await loadBankAsciiConfig();
  const tresor = await loadTresorMeta();
  const ordonnateurCode =
    bankCfg.ordonnateurCode || tresor.ordonnateur_code || '107413';

  const slips = await loadSlipsForMonth(options.year, options.month);
  if (slips.length === 0) return fail('em.noData');
  const current = await buildMatrixInputs(slips, options.year, options.month);
  if (current.length === 0) return fail('em.noData');
  const imput = engagementImputationFromMeta(tresor);
  const programCodes = imput.programCodes;

  if (options.kind === 'initiale') {
    const doc = buildMatriceInitiale({
      slips: current,
      year: options.year,
      month: options.month,
      ordonnateurCode,
      programCodes,
    });
    if (!doc) return fail('em.noData');
    if (!(await openEtatsMatricesPrint(doc, options.locale))) return fail('em.printBlocked');
    return ok('em.printOk', { count: doc.headcount });
  }

  if (options.kind === 'complementaire') {
    const prior = priorPeriod(options.year, options.month);
    const priorSlips = await loadSlipsForMonth(prior.year, prior.month);
    const priorInputs = await buildMatrixInputs(priorSlips, prior.year, prior.month);
    const doc = buildMatriceComplementaire({
      current,
      prior: priorInputs,
      year: options.year,
      month: options.month,
      priorYear: prior.year,
      priorMonth: prior.month,
      ordonnateurCode,
      programCodes,
    });
    if (!doc) return fail('em.noChanges');
    if (!(await openEtatsMatricesPrint(doc, options.locale))) return fail('em.printBlocked');
    return ok('em.printOk', { count: doc.headcount });
  }

  if (options.kind === 'effectifs') {
    const doc = buildEtatEffectifs({
      people: current.map((s) => ({
        gradeLabel: s.gradeLabel,
        isContractuel: s.isContractuel,
      })),
      year: options.year,
      month: options.month,
      ordonnateurCode,
      programCodes,
      chapitre: options.chapitre?.trim() || imput.chapitre,
    });
    if (!doc) return fail('em.noData');
    if (!(await openEtatEffectifsPrint(doc, options.locale))) return fail('em.printBlocked');
    return ok('em.printOk', { count: doc.totalAll });
  }

  // engagement from initiale totals + Admin Trésor imputation
  const init = buildMatriceInitiale({
    slips: current,
    year: options.year,
    month: options.month,
    ordonnateurCode,
    programCodes,
  });
  if (!init) return fail('em.noData');
  const fiche = buildFicheEngagement({
    year: options.year,
    month: options.month,
    headcount: init.headcount,
    totalSp: init.totalSp,
    totalPrimes: init.totalPrimes,
    totalBase: init.totalBase,
    totalSs: init.totalSs,
    totalIrg: init.totalIrg,
    totalNet: init.totalNet,
    ordonnateurCode,
    chapitre: options.chapitre?.trim() || imput.chapitre,
    article: options.article?.trim() || imput.article,
    articleSalaryCode: options.article?.trim() || imput.articleSalaryCode,
    articleIndemnityCode: imput.articleIndemnityCode,
    articleFamilyCode: imput.articleFamilyCode,
    programCodes,
  });
  if (!fiche) return fail('em.noData');
  if (!(await openFicheEngagementPrint(fiche, options.locale))) return fail('em.printBlocked');
  return ok('em.printOk', { count: fiche.headcount });
}
