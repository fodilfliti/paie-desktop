/**
 * Export fixed-width ASCII virement `.txt` files for each selected/active Trésor
 * dossier slice (mandats 001..005...) into a user-chosen folder.
 */
import {
  buildBankExportFile,
  filterSlipsForTresorSlice,
  TRESOR_SLICE_ORDER,
  tresorMandatNoForSlice,
  tresorSliceId,
} from '@paie/shared';
import { queryAll } from '../../db/client';
import { loadBankAsciiConfig } from '../export/loadBankAsciiConfig';
import {
  decodeFieldValue,
  loadWorkerForCalc,
  PAY_EMP_COLS_SQL,
  PAY_METHOD_JOIN_SQL,
  PAY_SNAP_JOIN_SQL,
  parseDa,
} from './payrollCalc';
import { pickDossierRootFolder } from './exportTresorDossierFolder';

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function joinPath(dir: string, file: string): string {
  const cleanDir = dir.replace(/\\/g, '/').replace(/\/+$/, '');
  return `${cleanDir}/${file}`;
}

interface TxtSlipRow {
  employee_id: string;
  net_enc: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
  filiere_code: string | null;
  employment_type: string | null;
  payment_method_code: string | null;
}

export interface ExportTresorTxtFolderOptions {
  year: number;
  month: number;
  mandatNoStart: string;
  incrementPerSlice: boolean;
  sliceIds?: string[];
}

export interface ExportTresorTxtFolderResult {
  ok: boolean;
  messageKey: string;
  messageParams?: Record<string, string | number>;
  tone: 'ok' | 'error';
  rootPath?: string;
}

async function loadTxtSlipsForMonth(
  year: number,
  month: number,
): Promise<TxtSlipRow[]> {
  const runs = await queryAll<{ id: string }>(
    `SELECT id FROM payroll_runs WHERE year=? AND month=? AND is_deleted=0 LIMIT 1`,
    [year, month],
  );
  const run = runs[0];
  if (!run) return [];
  return queryAll<TxtSlipRow>(
    `SELECT p.employee_id, p.net_enc,
            e.last_name_ar, e.first_name_ar,
            e.last_name_fr, e.first_name_fr,
            ${PAY_EMP_COLS_SQL},
            pm.code AS payment_method_code
     FROM payslips p
     JOIN employees e ON e.id = p.employee_id
     ${PAY_SNAP_JOIN_SQL}
     ${PAY_METHOD_JOIN_SQL}
     WHERE p.run_id=? AND p.is_deleted=0
     ORDER BY e.last_name_ar`,
    [run.id],
  );
}

export async function exportTresorTxtFolder(
  options: ExportTresorTxtFolderOptions,
): Promise<ExportTresorTxtFolderResult> {
  if (!isTauriRuntime()) {
    return { ok: false, messageKey: 'tresor.exportNeedTauri', tone: 'error' };
  }

  const folder = await pickDossierRootFolder();
  if (!folder) {
    return { ok: false, messageKey: 'tresor.exportCancelled', tone: 'error' };
  }

  const rawSlips = await loadTxtSlipsForMonth(options.year, options.month);
  if (rawSlips.length === 0) {
    return { ok: false, messageKey: 'tresor.noRun', tone: 'error' };
  }

  const prepared = rawSlips.map((s) => ({
    ...s,
    isContractuel:
      (s.filiere_code ?? '').toLowerCase() === 'contractuel' ||
      (s.employment_type ?? '').toLowerCase().includes('contract'),
    paymentMethodCode: s.payment_method_code,
  }));

  const allow = !options.sliceIds?.length ? null : new Set(options.sliceIds);
  const config = await loadBankAsciiConfig();
  const { writeTextFile } = await import('@tauri-apps/plugin-fs');

  let globalIndex = 0;
  let writtenCount = 0;
  const writtenFiles: string[] = [];

  try {
    for (const slice of TRESOR_SLICE_ORDER) {
      const filtered = filterSlipsForTresorSlice(prepared, slice);
      if (filtered.length === 0) continue;

      const mandatNo = tresorMandatNoForSlice(
        options.mandatNoStart,
        globalIndex,
        options.incrementPerSlice,
      );
      globalIndex += 1;

      const id = tresorSliceId(slice);
      if (allow && !allow.has(id)) continue;

      const rows = [];
      for (const slip of filtered) {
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
        channel: slice.channel,
        rows,
        year: options.year,
        month: options.month,
        bordereau: mandatNo,
        config,
        format: 'txt',
      });
      if (result.included === 0) continue;

      // Trésor dossier name: {ordonnateur 6 digits}_{mandat 3 digits}_{year}.txt
      // (e.g. 107413_001_2027.txt). The shared bankExportFilename drops leading zeros.
      const fileName = `${config.ordonnateurCode}_${String(mandatNo).replace(/\D/g, '').padStart(3, '0')}_${options.year}.txt`;
      await writeTextFile(joinPath(folder, fileName), result.text);
      writtenCount += 1;
      writtenFiles.push(fileName);
    }
  } catch (e) {
    return {
      ok: false,
      messageKey: 'tresor.exportFailed',
      messageParams: { detail: e instanceof Error ? e.message : String(e) },
      tone: 'error',
    };
  }

  if (writtenCount === 0) {
    return { ok: false, messageKey: 'tresor.txtExportEmpty', tone: 'error' };
  }

  return {
    ok: true,
    messageKey: 'tresor.txtExportOk',
    messageParams: {
      count: writtenCount,
      path: folder,
      files: writtenFiles.join(', '),
    },
    tone: 'ok',
    rootPath: folder,
  };
}
