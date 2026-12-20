/**
 * Shared rendement print/export runner — MenuBar popup + Rendement CommandBar.
 */
import {
  buildMandatPriDocuments,
  buildPriExportFile,
  buildRendementListDocument,
  filterByPayrollScope,
  matchesBankAsciiChannel,
  liveCareerJoinSql,
  matchesWorkerScope,
  payFieldSql,
  type PaymentChannelFilter,
  type BankExportFormat,
  type RendementQuarter,
  type WorkerScope,
} from '@paie/shared';
import { queryAll } from '../../db/client';
import type { DocumentLocale } from '../../types/printTemplate';
import { loadBankAsciiConfig } from '../export/loadBankAsciiConfig';
import { saveBankExportFile } from '../export/saveTextFile';
import { loadOrgHeader } from '../print/loadOrgHeader';
import {
  openMandatPriPrint,
  openRendementListPrint,
  savePrintLocale,
} from '../print/openDecomptePrint';
import {
  decodeFieldValue,
  loadWorkerForCalc,
  PAY_EMP_COLS_SQL,
  PAY_METHOD_JOIN_SQL,
  PAY_SNAP_JOIN_SQL,
  parseDa,
} from './payrollCalc';
import {
  priChannelForKind,
  type RendementReportKind,
} from './rendementReports';

export interface RendementReportOptions {
  year: number;
  quarter: RendementQuarter;
  workerScope: WorkerScope;
  paymentChannel: PaymentChannelFilter;
  locale: DocumentLocale;
  bordereau: string;
  exportFormat: BankExportFormat;
}

export interface RendementReportResult {
  ok: boolean;
  messageKey: string;
  messageParams?: Record<string, string | number>;
  tone: 'ok' | 'error';
}

interface PeriodRow {
  id: string;
  year: number;
  quarter: number;
  status: string;
}

interface LineRow {
  id: string;
  employee_id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
  note: number;
  net: number;
  ss: number;
  irg: number;
  brut_mensuel: number;
  brut_trimestriel: number;
  employment_type: string | null;
  filiere_code: string | null;
  payment_method_code: string | null;
  marital_status: string | null;
  grade_ar: string | null;
  grade_fr: string | null;
  category_no: number | null;
  echelon: number | null;
  base_index: number | null;
}

export async function listRendementPeriods(): Promise<PeriodRow[]> {
  return queryAll<PeriodRow>(
    `SELECT id, year, quarter, status FROM rendement_periods WHERE is_deleted=0
     ORDER BY year DESC, quarter DESC`,
  );
}

async function loadLines(periodId: string): Promise<LineRow[]> {
  return queryAll<LineRow>(
    `SELECT l.id, l.employee_id, l.note, l.absence_days,
            l.brut_mensuel, l.brut_trimestriel, l.ss, l.irg,
            l.absence_deduction, l.net, l.net_mensuel,
            e.matricule, e.last_name_ar, e.first_name_ar,
            e.last_name_fr, e.first_name_fr, ${payFieldSql('marital_status')} AS marital_status,
            ${PAY_EMP_COLS_SQL},
            pm.code AS payment_method_code,
            g.name_ar AS grade_ar, g.name_fr AS grade_fr,
            ${payFieldSql('category_no')} AS category_no,
            ${payFieldSql('echelon')} AS echelon,
            ${payFieldSql('base_index')} AS base_index
     FROM rendement_lines l
     JOIN employees e ON e.id = l.employee_id
     ${PAY_SNAP_JOIN_SQL}
     ${PAY_METHOD_JOIN_SQL}
     ${liveCareerJoinSql('e', 'c')}
     LEFT JOIN ref_grade g ON g.id = ${payFieldSql('grade_id')} AND g.is_deleted = 0
     WHERE l.period_id=? AND l.is_deleted=0
     ORDER BY e.last_name_ar`,
    [periodId],
  );
}

function fail(messageKey: string, messageParams?: Record<string, string | number>): RendementReportResult {
  return { ok: false, messageKey, messageParams, tone: 'error' };
}

function ok(messageKey: string, messageParams?: Record<string, string | number>): RendementReportResult {
  return { ok: true, messageKey, messageParams, tone: 'ok' };
}

function paymentModeLabels(
  channel: PaymentChannelFilter,
): { ar: string; fr: string } {
  if (channel === 'CCP') return { ar: 'CCP', fr: 'CCP' };
  if (channel === 'TRESOR') return { ar: 'خزينة', fr: 'Trésor' };
  if (channel === 'BANKS') return { ar: 'بنوك', fr: 'Banques' };
  return { ar: 'الكل', fr: 'Tous' };
}

function employeesLabels(scope: WorkerScope): { ar: string; fr: string } {
  if (scope === 'titulaire') return { ar: 'مرسمون', fr: 'Titulaires' };
  if (scope === 'contractuel') return { ar: 'متعاقدون', fr: 'Contractuels' };
  return { ar: 'مستخدمون', fr: 'Agents' };
}

function fullName(line: LineRow, locale: DocumentLocale): string {
  if (locale === 'fr') {
    const fr = `${line.last_name_fr ?? ''} ${line.first_name_fr ?? ''}`.trim();
    if (fr) return fr;
  }
  return `${line.last_name_ar ?? ''} ${line.first_name_ar ?? ''}`.trim();
}

export async function runRendementReport(
  kind: RendementReportKind,
  options: RendementReportOptions,
): Promise<RendementReportResult> {
  const periods = await listRendementPeriods();
  const period = periods.find(
    (p) => p.year === options.year && p.quarter === options.quarter,
  );
  if (!period) {
    return fail('rendement.needPeriod');
  }

  const lines = await loadLines(period.id);
  const scope = {
    workerScope: options.workerScope,
    paymentChannel: options.paymentChannel,
  };
  const scoped = filterByPayrollScope(lines, scope);
  savePrintLocale(options.locale);

  const channel = priChannelForKind(kind);
  if (channel) {
    const channelLines = lines.filter(
      (line) =>
        matchesWorkerScope(line, options.workerScope) &&
        matchesBankAsciiChannel(line.payment_method_code, channel),
    );
    if (channelLines.length === 0) {
      return fail('payroll.exportChannelEmpty');
    }
    const config = await loadBankAsciiConfig();
    const rows = [];
    for (const line of channelLines) {
      const worker = await loadWorkerForCalc(line.employee_id);
      const lnFr = (line.last_name_fr ?? '').trim();
      const fnFr = (line.first_name_fr ?? '').trim();
      const lnAr = (line.last_name_ar ?? '').trim();
      const fnAr = (line.first_name_ar ?? '').trim();
      const name =
        lnFr || fnFr ? `${lnFr} ${fnFr}`.trim() : `${lnAr} ${fnAr}`.trim();
      const accountRaw = await decodeFieldValue(worker?.bank_account_enc ?? null);
      const account = accountRaw === '—' ? '' : accountRaw;
      rows.push({ account, net: parseDa(line.net), fullName: name });
    }
    const result = buildPriExportFile({
      channel,
      rows,
      year: options.year,
      quarter: options.quarter,
      bordereau: options.bordereau,
      config,
      format: options.exportFormat,
    });
    if (result.included === 0) {
      return fail('payroll.exportNoValidRows');
    }
    const saved = await saveBankExportFile(
      result.filename,
      result.text,
      options.exportFormat,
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

  if (kind === 'print-rendement-list') {
    if (scoped.length === 0) {
      return fail('rendement.printEmpty');
    }
    const org = await loadOrgHeader();
    const locale = options.locale;
    const pay = paymentModeLabels(options.paymentChannel);
    const emp = employeesLabels(options.workerScope);
    const doc = buildRendementListDocument({
      year: options.year,
      quarter: options.quarter,
      org,
      paymentMode_ar: pay.ar,
      paymentMode_fr: pay.fr,
      employeesLabel_ar: emp.ar,
      employeesLabel_fr: emp.fr,
      rows: scoped.map((line) => ({
        matricule: line.matricule ?? '',
        fullName: fullName(line, locale),
        gradeLabel:
          locale === 'fr'
            ? line.grade_fr || line.grade_ar || ''
            : line.grade_ar || line.grade_fr || '',
        note: parseDa(line.note),
        categoryNo: line.category_no != null ? String(line.category_no) : '',
        baseIndex: line.base_index != null ? String(line.base_index) : '',
        echelon: line.echelon != null ? String(line.echelon) : '',
        maritalStatus: line.marital_status ?? '',
        brutMensuel: parseDa(line.brut_mensuel),
        brutTrimestriel: parseDa(line.brut_trimestriel),
        ss: parseDa(line.ss),
        irg: parseDa(line.irg),
        net: parseDa(line.net),
      })),
    });
    if (!doc) {
      return fail('rendement.printEmpty');
    }
    if (!(await openRendementListPrint(doc, locale))) {
      return fail('rendement.printBlocked');
    }
    return ok('rendement.printListOpened', { count: doc.headcount });
  }

  if (kind === 'print-mandat-pri') {
    if (scoped.length === 0) {
      return fail('rendement.printEmpty');
    }
    const org = await loadOrgHeader();
    const slips = scoped.map((line) => {
      const code = (line.payment_method_code ?? '').toUpperCase() || '—';
      const isContractuel =
        (line.filiere_code ?? '').toLowerCase() === 'contractuel' ||
        (line.employment_type ?? '').toLowerCase().includes('contract');
      return {
        net: parseDa(line.net),
        ss: parseDa(line.ss),
        brut: parseDa(line.brut_trimestriel),
        irg: parseDa(line.irg),
        paymentMethodCode: line.payment_method_code,
        bankLabel_ar: code,
        bankLabel_fr: code,
        isContractuel,
      };
    });
    const docs = buildMandatPriDocuments({
      year: options.year,
      quarter: options.quarter,
      org,
      slips,
    });
    if (docs.length === 0) {
      return fail('rendement.printEmpty');
    }
    if (!(await openMandatPriPrint(docs, options.locale))) {
      return fail('rendement.printBlocked');
    }
    return ok('rendement.printMandatOpened', { count: docs.length });
  }

  return fail('rendement.printBlocked');
}
