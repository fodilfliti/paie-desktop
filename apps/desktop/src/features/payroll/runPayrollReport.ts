/**
 * Shared payroll print/export runner — used by MenuBar popup and Payroll CommandBar.
 */
import {
  buildAllocationDocument,
  buildBankExportFile,
  buildBulletinDocuments,
  buildCnasDocuments,
  buildCnasDetailDocuments,
  buildCompteEmpDocument,
  buildCosDocuments,
  buildCosGlobalDocuments,
  buildDecompteDocument,
  buildMandatDocuments,
  buildPaieListDocuments,
  buildPrelevementsDocument,
  buildTresorAvisDocuments,
  buildTresorSosialDocuments,
  buildTresorCnas25Document,
  buildTresorNafaqatGlobalDocuments,
  formatTresorProgramCodes,
  hawalaNextAfterPrint,
  metaForReport,
  tresorPayArticlesForKind,
  decompteVariantForFiliere,
  filterByPayrollScope,
  isActiveForPayroll,
  liveCareerJoinSql,
  matchesBankAsciiChannel,
  matchesWorkerScope,
  payFieldSql,
  type BankExportFormat,
  type PaymentChannelFilter,
  type WorkerScope,
} from '@paie/shared';
import { showCnasDetailReport } from '../../config/env';
import { queryAll } from '../../db/client';
import type { DocumentLocale } from '../../types/printTemplate';
import { loadBankAsciiConfig } from '../export/loadBankAsciiConfig';
import { saveBankExportFile } from '../export/saveTextFile';
import { loadOrgHeader } from '../print/loadOrgHeader';
import {
  openAllocationPrint,
  openBulletinPrint,
  openCnasPrint,
  openCnasDetailPrint,
  openCompteEmpPrint,
  openCosBundlePrint,
  openDecomptePrint,
  openMandatPrint,
  openPaieListPrint,
  openPrelevementsPrint,
  openTresorAvisPrint,
  openTresorSosialPrint,
  openTresorCnas25Print,
  openTresorRecapPrint,
  savePrintLocale,
} from '../print/openDecomptePrint';
import {
  loadTresorHawala,
  loadTresorMeta,
  persistTresorHawala,
} from '../print/loadTresorMeta';
import {
  bankShortLabel,
  calcForPayslipPreferArchive,
  decodeFieldValue,
  loadRendementMensuel,
  loadWorkerForCalc,
  payslipPrintIdentity,
  PAY_BANK_COLS_SQL,
  PAY_BANK_JOIN_SQL,
  PAY_EMP_COLS_SQL,
  PAY_METHOD_JOIN_SQL,
  PAY_SNAP_JOIN_SQL,
  parseDa,
  slipAdjFromRow,
  type SlipAdj,
} from './payrollCalc';
import {
  exportChannelForKind,
  isDossierOnlyPayrollReport,
  type PayrollReportKind,
} from './payrollReports';

export interface PayrollReportOptions {
  year: number;
  month: number;
  workerScope: WorkerScope;
  paymentChannel: PaymentChannelFilter;
  locale: DocumentLocale;
  bordereau: string;
  /** TXT wire file or Excel review workbook — export kinds only. */
  exportFormat?: BankExportFormat;
}

export interface PayrollReportResult {
  ok: boolean;
  /** i18n key */
  messageKey: string;
  messageParams?: Record<string, string | number>;
  tone: 'ok' | 'error';
}

interface RunRow {
  id: string;
  year: number;
  month: number;
  status: string;
}

interface SlipRow {
  id: string;
  employee_id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
  net_enc: string | null;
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

export async function listPayrollRuns(): Promise<RunRow[]> {
  return queryAll<RunRow>(
    `SELECT id, year, month, status FROM payroll_runs WHERE is_deleted=0
     ORDER BY year DESC, month DESC`,
  );
}

/**
 * Default month for payroll pages and report dialogs. Runs are newest-first.
 * Prefer the latest active month (`calculated`, i.e. being worked on), then the
 * latest `draft`, then the newest run overall. Never default to a closed/imported month
 * when an active one exists. Draft months are often accidental/empty, so they rank below calculated.
 */
export function pickDefaultPayrollRun<T extends { status?: string | null }>(
  runs: readonly T[],
): T | undefined {
  return (
    runs.find((r) => r.status === 'calculated') ??
    runs.find((r) => r.status === 'draft') ??
    runs[0]
  );
}

async function loadSlipsForRun(runId: string): Promise<SlipRow[]> {
  return queryAll<SlipRow>(
    `SELECT p.id, p.employee_id, p.net_enc,
            e.matricule, e.last_name_ar, e.first_name_ar,
            e.last_name_fr, e.first_name_fr,
            ${PAY_EMP_COLS_SQL},
            pm.code AS payment_method_code,
            pm.name_ar AS payment_name_ar,
            pm.name_fr AS payment_name_fr,
            ${PAY_BANK_COLS_SQL}
     FROM payslips p
     JOIN employees e ON e.id = p.employee_id
     ${PAY_SNAP_JOIN_SQL}
     ${PAY_METHOD_JOIN_SQL}
     ${PAY_BANK_JOIN_SQL}
     WHERE p.run_id=? AND p.is_deleted=0
     ORDER BY e.last_name_ar`,
    [runId],
  );
}

async function loadAdj(payslipId: string): Promise<SlipAdj> {
  const adjRows = await queryAll<SlipAdj>(
    `SELECT absence_days, mutuelle_da, oeuvre_social_da, other_deduction_da, monthly_ded_prior_year_da
     FROM payslips WHERE id=? AND is_deleted=0 LIMIT 1`,
    [payslipId],
  );
  return slipAdjFromRow(adjRows[0]);
}

function isContractuel(slip: SlipRow): boolean {
  return (
    (slip.filiere_code ?? '').toLowerCase() === 'contractuel' ||
    (slip.employment_type ?? '').toLowerCase().includes('contract')
  );
}

function fail(messageKey: string, messageParams?: Record<string, string | number>): PayrollReportResult {
  return { ok: false, messageKey, messageParams, tone: 'error' };
}

function ok(messageKey: string, messageParams?: Record<string, string | number>): PayrollReportResult {
  return { ok: true, messageKey, messageParams, tone: 'ok' };
}

export async function runPayrollReport(
  kind: PayrollReportKind,
  options: PayrollReportOptions,
): Promise<PayrollReportResult> {
  const locale = options.locale;
  savePrintLocale(locale);

  if (isDossierOnlyPayrollReport(kind)) {
    return fail('payroll.printDossierOnly');
  }

  // P1: employee bank list — no payroll month required
  if (kind === 'print-compte-emp') {
    const org = await loadOrgHeader();
    const employees = await queryAll<{
      id: string;
      matricule: string | null;
      last_name_ar: string | null;
      first_name_ar: string | null;
      employment_type: string | null;
      filiere_code: string | null;
      bank_account_enc: string | null;
      grade_name_ar: string | null;
      payment_method_code: string | null;
      bank_code: string | null;
      status_code: string | null;
      career_state: string | null;
    }>(
      `SELECT e.id, e.matricule, e.last_name_ar, e.first_name_ar,
              e.status_code, e.career_state,
              ${PAY_EMP_COLS_SQL}, ${payFieldSql('bank_account_enc')} AS bank_account_enc,
              pm.code AS payment_method_code,
              b.code AS bank_code,
              g.name_ar AS grade_name_ar
       FROM employees e
       ${liveCareerJoinSql('e', 'c')}
       ${PAY_SNAP_JOIN_SQL}
       LEFT JOIN ref_grade g ON g.id = ${payFieldSql('grade_id')} AND g.is_deleted=0
       ${PAY_METHOD_JOIN_SQL}
       ${PAY_BANK_JOIN_SQL}
       WHERE e.is_deleted=0
       ORDER BY g.name_ar, e.last_name_ar`,
    );
    const scoped = filterByPayrollScope(employees, {
      workerScope: options.workerScope,
      paymentChannel: 'all',
    }).filter(isActiveForPayroll);
    const rows = await Promise.all(
      scoped.map(async (e) => {
        const accountRaw = await decodeFieldValue(e.bank_account_enc);
        const payMode = (e.payment_method_code ?? e.bank_code ?? '').trim().toUpperCase();
        return {
          matricule: e.matricule ?? '',
          lastName: (e.last_name_ar ?? '').trim(),
          firstName: (e.first_name_ar ?? '').trim(),
          account: accountRaw === '—' ? '' : accountRaw,
          payMode,
          gradeLabel: (e.grade_name_ar ?? '').trim() || '—',
          isContractuel:
            (e.filiere_code ?? '').toLowerCase() === 'contractuel' ||
            (e.employment_type ?? '').toLowerCase().includes('contract'),
        };
      }),
    );
    const meta = await loadTresorMeta();
    const doc = buildCompteEmpDocument({ rows, org, ordonnateurCode: meta.ordonnateur_code });
    if (!doc) return fail('payroll.printScopeEmpty');
    if (!(await openCompteEmpPrint(doc, locale))) return fail('payroll.printBlocked');
    return ok('payroll.printCompteEmpOpened', { count: doc.headcount });
  }

  const runs = await listPayrollRuns();
  const run = runs.find((r) => r.year === options.year && r.month === options.month);
  if (!run) {
    return fail('payroll.needCreateMonth');
  }

  const slips = await loadSlipsForRun(run.id);
  const scope = {
    workerScope: options.workerScope,
    paymentChannel: options.paymentChannel,
  };
  const scopedSlips = filterByPayrollScope(slips, scope);

  const year = run.year;
  const month = run.month;
  const exportChannel = exportChannelForKind(kind);

  if (exportChannel) {
    const channelSlips = slips.filter(
      (s) =>
        matchesWorkerScope(s, options.workerScope) &&
        matchesBankAsciiChannel(s.payment_method_code, exportChannel),
    );
    if (channelSlips.length === 0) {
      return fail('payroll.exportChannelEmpty');
    }
    const config = await loadBankAsciiConfig();
    const rows = [];
    for (const slip of channelSlips) {
      const worker = await loadWorkerForCalc(slip.employee_id);
      const netRaw = await decodeFieldValue(slip.net_enc);
      const net = parseDa(netRaw === '—' ? 0 : netRaw);
      const lnFr = (slip.last_name_fr ?? '').trim();
      const fnFr = (slip.first_name_fr ?? '').trim();
      const lnAr = (slip.last_name_ar ?? '').trim();
      const fnAr = (slip.first_name_ar ?? '').trim();
      const fullName =
        lnFr || fnFr ? `${lnFr} ${fnFr}`.trim() : `${lnAr} ${fnAr}`.trim();
      const accountRaw = await decodeFieldValue(worker?.bank_account_enc ?? null);
      const account = accountRaw === '—' ? '' : accountRaw;
      rows.push({ account, net, fullName });
    }
    const result = buildBankExportFile({
      channel: exportChannel,
      rows,
      year,
      month,
      bordereau: options.bordereau,
      config,
      format: options.exportFormat ?? 'txt',
    });
    if (result.included === 0) {
      return fail('payroll.exportNoValidRows');
    }
    const saved = await saveBankExportFile(
      result.filename,
      result.text,
      options.exportFormat ?? 'txt',
    );
    if (!saved) {
      return fail('payroll.exportCancelled');
    }
    return ok('payroll.exportDone', {
      count: result.included,
      skipped: result.skipped,
      file: result.filename,
    });
  }

  if (scopedSlips.length === 0) {
    return fail('payroll.printScopeEmpty');
  }

  const org = await loadOrgHeader();

  if (kind === 'print-decompte') {
    const docs = [];
    for (const slip of scopedSlips) {
      const worker = await loadWorkerForCalc(slip.employee_id);
      if (!worker) continue;
      const adj = await loadAdj(slip.id);
      const rend = await loadRendementMensuel(slip.employee_id, year, month);
      const calc = await calcForPayslipPreferArchive(slip.id, worker, adj, { rendementMensuel: rend });
      const id = payslipPrintIdentity(worker, locale);
      docs.push(
        buildDecompteDocument({
          calc,
          year,
          month,
          org,
          employee: {
            matricule: slip.matricule ?? '',
            fullName: `${slip.last_name_ar ?? ''} ${slip.first_name_ar ?? ''}`.trim(),
            gradeLabel: id.gradeLabel,
            categoryNo: id.categoryNo,
            indexPoints: id.baseIndex,
            functionLabel: id.posteLabel ?? id.gradeLabel,
            maritalStatus: id.maritalStatus,
            filiere: decompteVariantForFiliere(worker.filiere_code),
          },
        }),
      );
    }
    if (docs.length === 0) return fail('payroll.printScopeEmpty');
    if (!(await openDecomptePrint(docs, locale))) return fail('payroll.printBlocked');
    return ok('payroll.printBatchOpened', { count: docs.length });
  }

  if (kind === 'print-bulletin' || kind === 'print-bulletin-all') {
    const sourceSlips = kind === 'print-bulletin-all' ? slips : scopedSlips;
    if (sourceSlips.length === 0) {
      return fail('payroll.printScopeEmpty');
    }
    const items = [];
    for (const slip of sourceSlips) {
      const worker = await loadWorkerForCalc(slip.employee_id);
      if (!worker) continue;
      const adj = await loadAdj(slip.id);
      const rend = await loadRendementMensuel(slip.employee_id, year, month);
      const calc = await calcForPayslipPreferArchive(slip.id, worker, adj, { rendementMensuel: rend });
      const id = payslipPrintIdentity(worker, locale);
      items.push({
        calc,
        employee: {
          matricule: slip.matricule ?? '',
          fullName: `${slip.last_name_ar ?? ''} ${slip.first_name_ar ?? ''}`.trim(),
          maritalStatus: id.maritalStatus,
          childrenCount: id.childrenCount,
          gradeLabel: id.gradeLabel,
          posteLabel: id.posteLabel,
          postePoints: id.postePoints,
          categoryNo: id.categoryNo,
          baseIndex: id.baseIndex,
          echelon: id.echelon,
          echelonIndex: id.echelonIndex,
          paymentMethod: id.paymentMethod,
          bankAccount: await decodeFieldValue(worker.bank_account_enc ?? null),
        },
      });
    }
    const docs = buildBulletinDocuments(items, {
      year,
      month,
      org,
      legacyFr3:
        kind === 'print-bulletin-all' ? 'r_paie_all.fr3' : 'r_paie_mensuelle.fr3',
    });
    if (docs.length === 0) return fail('payroll.printScopeEmpty');
    if (!(await openBulletinPrint(docs, locale))) return fail('payroll.printBlocked');
    return ok(
      kind === 'print-bulletin-all'
        ? 'payroll.printBatchBulletinAllOpened'
        : 'payroll.printBatchBulletinOpened',
      { count: docs.length },
    );
  }

  if (kind === 'print-mandat') {
    const slipInputs = [];
    for (const slip of scopedSlips) {
      const worker = await loadWorkerForCalc(slip.employee_id);
      if (!worker) continue;
      const adj = await loadAdj(slip.id);
      const rend = await loadRendementMensuel(slip.employee_id, year, month);
      const calc = await calcForPayslipPreferArchive(slip.id, worker, adj, { rendementMensuel: rend });
      slipInputs.push({
        calc,
        paymentMethodCode: slip.payment_method_code,
        bankLabel_ar: bankShortLabel(slip, 'ar'),
        bankLabel_fr: bankShortLabel(slip, 'fr'),
        bankSortOrder: slip.bank_sort_order ?? null,
        isContractuel: isContractuel(slip),
      });
    }
    const docs = buildMandatDocuments({ slips: slipInputs, year, month, org });
    if (docs.length === 0) return fail('payroll.printScopeEmpty');
    if (!(await openMandatPrint(docs, locale))) return fail('payroll.printBlocked');
    return ok('payroll.printMandatOpened', { count: docs.length });
  }

  if (kind === 'print-cnas' || kind === 'print-cnas-detail') {
    if (kind === 'print-cnas-detail' && !showCnasDetailReport()) {
      return fail('payroll.printScopeEmpty');
    }
    const slipInputs = [];
    for (const slip of scopedSlips) {
      const worker = await loadWorkerForCalc(slip.employee_id);
      if (!worker) continue;
      const adj = await loadAdj(slip.id);
      const rend = await loadRendementMensuel(slip.employee_id, year, month);
      const calc = await calcForPayslipPreferArchive(slip.id, worker, adj, { rendementMensuel: rend });
      slipInputs.push({
        calc,
        paymentMethodCode: slip.payment_method_code,
        isContractuel: isContractuel(slip),
        fullName: `${slip.last_name_ar ?? ''} ${slip.first_name_ar ?? ''}`.trim(),
        indexNo: worker.base_index ?? null,
        degree: worker.echelon_index ?? null,
        postePoints: worker.poste_superieur_index ?? null,
      });
    }
    if (kind === 'print-cnas-detail') {
      const docs = buildCnasDetailDocuments({ slips: slipInputs, year, month, org });
      if (docs.length === 0) return fail('payroll.printScopeEmpty');
      if (!(await openCnasDetailPrint(docs, locale))) return fail('payroll.printBlocked');
      return ok('payroll.printCnasDetailOpened', { count: docs.length });
    }
    const docs = buildCnasDocuments({ slips: slipInputs, year, month, org, meta: await loadTresorMeta() });
    if (docs.length === 0) return fail('payroll.printScopeEmpty');
    if (!(await openCnasPrint(docs, locale))) return fail('payroll.printBlocked');
    return ok('payroll.printCnasOpened', { count: docs.length });
  }

  if (kind === 'print-cos') {
    const slipInputs = [];
    for (const slip of scopedSlips) {
      const worker = await loadWorkerForCalc(slip.employee_id);
      if (!worker) continue;
      const adj = await loadAdj(slip.id);
      const rend = await loadRendementMensuel(slip.employee_id, year, month);
      const calc = await calcForPayslipPreferArchive(slip.id, worker, adj, { rendementMensuel: rend });
      slipInputs.push({
        matricule: slip.matricule ?? '',
        fullName: `${slip.last_name_ar ?? ''} ${slip.first_name_ar ?? ''}`.trim(),
        oeuvreSocial: adj.oeuvre_social_da,
        baseImposable: calc.baseImposable,
        paymentMethodCode: slip.payment_method_code,
        isContractuel: isContractuel(slip),
        indexNo: worker.base_index ?? null,
        degree: worker.echelon_index ?? null,
        postePoints: worker.poste_superieur_index ?? null,
      });
    }
    const tresorMeta = await loadTresorMeta();
    const globalDocs = buildCosGlobalDocuments({
      slips: slipInputs,
      year,
      month,
      org,
      meta: tresorMeta,
    });
    const docs = buildCosDocuments({ slips: slipInputs, year, month, org });
    if (globalDocs.length === 0 && docs.length === 0) return fail('payroll.printCosEmpty');
    // شامل + تفصيل in one preview when both exist.
    if (!(await openCosBundlePrint(globalDocs, docs, locale))) {
      return fail('payroll.printBlocked');
    }
    return ok('payroll.printCosOpened', { count: globalDocs.length + docs.length });
  }

  if (kind === 'print-paie-list') {
    const meta = await loadTresorMeta();
    const slipInputs = [];
    for (const slip of scopedSlips) {
      const worker = await loadWorkerForCalc(slip.employee_id);
      if (!worker) continue;
      const adj = await loadAdj(slip.id);
      const rend = await loadRendementMensuel(slip.employee_id, year, month);
      const calc = await calcForPayslipPreferArchive(slip.id, worker, adj, {
        rendementMensuel: rend,
      });
      const lnFr = (slip.last_name_fr ?? '').trim();
      const fnFr = (slip.first_name_fr ?? '').trim();
      const lnAr = (slip.last_name_ar ?? '').trim();
      const fnAr = (slip.first_name_ar ?? '').trim();
      const fullName =
        lnAr || fnAr ? `${lnAr} ${fnAr}`.trim() : `${lnFr} ${fnFr}`.trim();
      const accountRaw = await decodeFieldValue(worker.bank_account_enc ?? null);
      const account = accountRaw === '—' ? '' : accountRaw;
      slipInputs.push({
        calc,
        fullName,
        account,
        indexNo: worker.base_index,
        degree: worker.echelon_index,
        postePoints: worker.poste_superieur_index ?? null,
        maritalStatus: worker.marital_status,
        childrenCount: Number(worker.children_count ?? 0),
        paymentMethodCode: slip.payment_method_code,
        bankLabel_ar: bankShortLabel(slip, 'ar'),
        bankLabel_fr: bankShortLabel(slip, 'fr'),
        bankSortOrder: slip.bank_sort_order ?? null,
        isContractuel: isContractuel(slip),
        monthlyDedPriorYear: adj.monthly_ded_prior_year_da,
        monthlyDedCurrentYear: adj.other_deduction_da,
      });
    }
    const payArt = tresorPayArticlesForKind(
      meta,
      slipInputs.length > 0 && slipInputs.every((s) => s.isContractuel),
    );
    const docs = buildPaieListDocuments({
      slips: slipInputs,
      year,
      month,
      org,
      ordonnateurCode: meta.ordonnateur_code,
      pack: {
        treasurer_ar: meta.treasurer_ar,
        treasurer_fr: meta.treasurer_fr,
        articleSalary: payArt.article_salary,
        articleIndemnity: payArt.article_indemnity,
        articleFamily: meta.article_family,
        articleCos: meta.article_cos,
        articleOther: meta.article_other,
        accountSs: meta.account_ss,
        accountMonthlyPrior: meta.account_monthly_prior,
        accountMonthlyCurrent: meta.account_monthly_current,
        accountIrg: meta.account_irg,
        program_portfolio: meta.program_portfolio,
        program: meta.program,
        sub_program: meta.sub_program,
        activity: meta.activity,
        sub_activity: meta.sub_activity,
        program_portfolio_label_ar: meta.program_portfolio_label_ar,
        program_portfolio_label_fr: meta.program_portfolio_label_fr,
        program_label_ar: meta.program_label_ar,
        program_label_fr: meta.program_label_fr,
        sub_program_label_ar: meta.sub_program_label_ar,
        sub_program_label_fr: meta.sub_program_label_fr,
        activity_label_ar: meta.activity_label_ar,
        activity_label_fr: meta.activity_label_fr,
        sub_activity_label_ar: meta.sub_activity_label_ar,
        sub_activity_label_fr: meta.sub_activity_label_fr,
        compte_tresor: meta.compte_tresor,
        rit: meta.rit,
        nif: meta.nif,
        show_rit: metaForReport(meta, 'r1').show_rit,
        show_nif: metaForReport(meta, 'r1').show_nif,
      },
    });
    if (docs.length === 0) return fail('payroll.printScopeEmpty');
    if (!(await openPaieListPrint(docs, locale))) return fail('payroll.printBlocked');
    return ok('payroll.printPaieListOpened', { count: docs.length });
  }

  /**
   * Global نفقات الراتب — Excel `مرتب شهر…` / PAY RECAP:
   * channel net (CCP…) + articles 11110/11100 + CNAS / IRG / sosial.
   */
  if (kind === 'print-paie-global') {
    const meta = await loadTresorMeta();
    const hawala = await loadTresorHawala(year);
    const slipInputs = [];
    for (const slip of scopedSlips) {
      const worker = await loadWorkerForCalc(slip.employee_id);
      if (!worker) continue;
      const adj = await loadAdj(slip.id);
      const rend = await loadRendementMensuel(slip.employee_id, year, month);
      const calc = await calcForPayslipPreferArchive(slip.id, worker, adj, { rendementMensuel: rend });
      slipInputs.push({
        calc,
        paymentMethodCode: slip.payment_method_code,
        paymentMethodLabel: slip.payment_name_ar ?? slip.payment_method_code,
        isContractuel: isContractuel(slip),
        oeuvreSocial: adj.oeuvre_social_da,
      });
    }
    const docs = buildTresorNafaqatGlobalDocuments({
      slips: slipInputs,
      year,
      month,
      org,
      meta,
      mandatStart: String(hawala.next),
      mandatDate: new Date().toISOString().slice(0, 10).split('-').reverse().join('/'),
      incrementHawala: hawala.autoIncrement,
    });
    if (docs.length === 0) return fail('payroll.printScopeEmpty');
    if (!(await openTresorRecapPrint(docs, locale))) return fail('payroll.printBlocked');
    return ok('payroll.printPaieGlobalOpened', { count: docs.length });
  }

  if (kind === 'print-allocation') {
    const meta = await loadTresorMeta();
    const rows = [];
    for (const slip of scopedSlips) {
      const worker = await loadWorkerForCalc(slip.employee_id);
      if (!worker) continue;
      const adj = await loadAdj(slip.id);
      const rend = await loadRendementMensuel(slip.employee_id, year, month);
      const calc = await calcForPayslipPreferArchive(slip.id, worker, adj, { rendementMensuel: rend });
      rows.push({
        fullName: `${slip.last_name_ar ?? ''} ${slip.first_name_ar ?? ''}`.trim(),
        gradeLabel: (worker.grade_name_ar ?? '').trim(),
        enfants: Math.max(0, Number(worker.children_count ?? 0)),
        primeUnique: calc.salaireUnique,
        primeEnfant: calc.af,
        majoration: calc.majoration,
        isContractuel: isContractuel(slip),
        indexNo: worker.base_index,
        degree: worker.echelon_index,
        postePoints: worker.poste_superieur_index ?? null,
      });
    }
    const doc = buildAllocationDocument({
      rows,
      year,
      month,
      org,
      ordonnateurCode: meta.ordonnateur_code,
    });
    if (!doc) return fail('payroll.printScopeEmpty');
    if (!(await openAllocationPrint(doc, locale))) return fail('payroll.printBlocked');
    return ok('payroll.printAllocationOpened', { count: doc.headcount });
  }

  if (kind === 'print-prelevements') {
    const meta = await loadTresorMeta();
    const rows = [];
    for (const slip of scopedSlips) {
      const worker = await loadWorkerForCalc(slip.employee_id);
      const adj = await loadAdj(slip.id);
      rows.push({
        matricule: slip.matricule ?? '',
        lastName: (slip.last_name_ar ?? '').trim(),
        firstName: (slip.first_name_ar ?? '').trim(),
        amount: adj.oeuvre_social_da,
        indexNo: worker?.base_index ?? null,
        degree: worker?.echelon_index ?? null,
        postePoints: worker?.poste_superieur_index ?? null,
      });
    }
    const doc = buildPrelevementsDocument({
      rows,
      year,
      month,
      org,
      ordonnateurCode: meta.ordonnateur_code,
    });
    if (!doc) return fail('payroll.printScopeEmpty');
    if (!(await openPrelevementsPrint(doc, locale))) return fail('payroll.printBlocked');
    return ok('payroll.printPrelevementsOpened', { count: doc.headcount });
  }

  if (kind === 'print-tresor-avis') {
    const meta = await loadTresorMeta();
    const hawala = await loadTresorHawala(year);
    const slipInputs = [];
    for (const slip of scopedSlips) {
      const worker = await loadWorkerForCalc(slip.employee_id);
      if (!worker) continue;
      const adj = await loadAdj(slip.id);
      const rend = await loadRendementMensuel(slip.employee_id, year, month);
      const calc = await calcForPayslipPreferArchive(slip.id, worker, adj, { rendementMensuel: rend });
      const accountRaw = await decodeFieldValue(worker.bank_account_enc ?? null);
      const account = accountRaw === '—' ? '' : accountRaw;
      const lnAr = (slip.last_name_ar ?? '').trim();
      const fnAr = (slip.first_name_ar ?? '').trim();
      slipInputs.push({
        fullName: `${lnAr} ${fnAr}`.trim() || slip.matricule || '',
        account,
        net: calc.net,
        paymentMethodCode: slip.payment_method_code,
        bankLabel_ar: bankShortLabel(slip, 'ar'),
        bankLabel_fr: bankShortLabel(slip, 'fr'),
        bankSortOrder: slip.bank_sort_order ?? null,
        isContractuel: isContractuel(slip),
        indexNo: worker.base_index ?? null,
        degree: worker.echelon_index ?? null,
        postePoints: worker.poste_superieur_index ?? null,
      });
    }
    const docs = buildTresorAvisDocuments({
      slips: slipInputs,
      year,
      month,
      org,
      ordonnateurCode: meta.ordonnateur_code,
      mandatStart: hawala.next,
      autoIncrementMandat: hawala.autoIncrement,
      programCodes: formatTresorProgramCodes(meta),
      treasurer_ar: meta.treasurer_ar,
      treasurer_fr: meta.treasurer_fr,
    });
    if (docs.length === 0) return fail('payroll.printScopeEmpty');
    if (!(await openTresorAvisPrint(docs, locale))) return fail('payroll.printBlocked');
    await persistTresorHawala({
      next: hawalaNextAfterPrint(hawala.next, docs.length, hawala.autoIncrement),
      year,
      autoIncrement: hawala.autoIncrement,
    });
    return ok('payroll.printTresorAvisOpened', { count: docs.length });
  }

  if (kind === 'print-tresor-sosial') {
    const meta = await loadTresorMeta();
    const hawala = await loadTresorHawala(year);
    const slipInputs = [];
    for (const slip of scopedSlips) {
      const worker = await loadWorkerForCalc(slip.employee_id);
      if (!worker) continue;
      const adj = await loadAdj(slip.id);
      const lnAr = (slip.last_name_ar ?? '').trim();
      const fnAr = (slip.first_name_ar ?? '').trim();
      slipInputs.push({
        fullName: `${lnAr} ${fnAr}`.trim() || slip.matricule || '',
        indexNo: worker.base_index,
        degree: worker.echelon_index ?? null,
        postePoints: worker.poste_superieur_index ?? null,
        oeuvreSocial: adj.oeuvre_social_da,
        paymentMethodCode: slip.payment_method_code,
        isContractuel: isContractuel(slip),
      });
    }
    const docs = buildTresorSosialDocuments({
      slips: slipInputs,
      year,
      month,
      org,
      ordonnateurCode: meta.ordonnateur_code,
      mandatStart: hawala.next,
      autoIncrementMandat: hawala.autoIncrement,
    });
    if (docs.length === 0) return fail('payroll.printCosEmpty');
    if (!(await openTresorSosialPrint(docs, locale))) return fail('payroll.printBlocked');
    await persistTresorHawala({
      next: hawalaNextAfterPrint(hawala.next, docs.length, hawala.autoIncrement),
      year,
      autoIncrement: hawala.autoIncrement,
    });
    return ok('payroll.printTresorSosialOpened', { count: docs.length });
  }

  if (kind === 'print-tresor-cnas25') {
    const meta = await loadTresorMeta();
    const hawala = await loadTresorHawala(year);
    const slipInputs = [];
    for (const slip of scopedSlips) {
      const worker = await loadWorkerForCalc(slip.employee_id);
      if (!worker) continue;
      const adj = await loadAdj(slip.id);
      const rend = await loadRendementMensuel(slip.employee_id, year, month);
      const calc = await calcForPayslipPreferArchive(slip.id, worker, adj, { rendementMensuel: rend });
      slipInputs.push({
        calc,
        paymentMethodCode: slip.payment_method_code,
        isContractuel: isContractuel(slip),
      });
    }
    const doc = buildTresorCnas25Document({
      slips: slipInputs,
      year,
      month,
      org,
      ordonnateurCode: meta.ordonnateur_code,
      hawalaStart: hawala.next,
    });
    if (!doc) return fail('payroll.printScopeEmpty');
    if (!(await openTresorCnas25Print(doc, locale))) return fail('payroll.printBlocked');
    await persistTresorHawala({
      next: doc.hawalaNextAfter,
      year,
      autoIncrement: hawala.autoIncrement,
    });
    return ok('payroll.printTresorCnas25Opened', {
      count: doc.lines.length,
    });
  }

  return fail('payroll.printBlocked');
}
