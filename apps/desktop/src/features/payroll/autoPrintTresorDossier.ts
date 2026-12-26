/**
 * Dev auto-print for Trésor dossier: build selected HTML jobs → WebView2 silent Print.
 * Paper size/orientation follow each rapport (A4 portrait/landscape). One printer, no preview/Chrome.
 */
import { invoke } from '@tauri-apps/api/core';
import { preparePrintHtml, savePrintLocale } from '../print/openDecomptePrint';
import {
  autoCopiesForKind,
  getCopiesForKind,
  loadAutoUseSavedCopies,
  PRINT_COPIES_MIN,
} from '../print/printCopyPrefs';
import {
  applyPaperForm,
  getPaperForKind,
  isCnasBundleFileName,
  kindForTresorFileName,
} from '../print/printPaperPrefs';
import {
  collectTresorDossierFiles,
  type TresorDossierExportFile,
} from './exportTresorDossierFolder';
import {
  tresorReportOn,
  type TresorDossierOptions,
  type TresorSliceReportFlags,
} from './runTresorDossier';

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function yieldUi(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}

const PRINTER_KEY = 'ojor.tresor.devPrinter';
const SPECIAL_PRINTER_KEY = 'ojor.tresor.devSpecialPrinter';

export function loadSavedDevPrinter(): string {
  try {
    return localStorage.getItem(PRINTER_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveDevPrinter(name: string): void {
  try {
    if (name) localStorage.setItem(PRINTER_KEY, name);
    else localStorage.removeItem(PRINTER_KEY);
  } catch {
    /* ignore */
  }
}

export function loadSavedDevSpecialPrinter(): string {
  try {
    return localStorage.getItem(SPECIAL_PRINTER_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveDevSpecialPrinter(name: string): void {
  try {
    if (name) localStorage.setItem(SPECIAL_PRINTER_KEY, name);
    else localStorage.removeItem(SPECIAL_PRINTER_KEY);
  } catch {
    /* ignore */
  }
}

/** True when the report kind is configured for non-A4 special paper (continuous 15×11 or A3). */
export function isSpecialPaperKind(kind: string): boolean {
  const p = getPaperForKind(kind);
  return p === 'continuous-15x11' || p === 'a3-landscape';
}

export async function listSystemPrinters(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  return invoke<string[]>('list_system_printers');
}

export type AutoPrintProgress = {
  phase: 'prepare' | 'print' | 'done';
  current: number;
  total: number;
  fileName?: string;
  copies?: number;
};

/** Copies for one collected dossier file. Switch off forces 1. */
export function copiesForCollectedDossierFile(
  fileName: string,
  useSaved = loadAutoUseSavedCopies(),
): number {
  if (!useSaved) return PRINT_COPIES_MIN;
  if (isCnasBundleFileName(fileName)) {
    return Math.max(getCopiesForKind('cnas'), getCopiesForKind('cnasDetail'));
  }
  return getCopiesForKind(kindForTresorFileName(fileName));
}

/**
 * Document-copy total implied by the current selection.
 * Combined CNAS and COS files count as one job per slice.
 */
export function estimateAutoPrintCopies(opts: {
  sliceCount: number;
  reports?: TresorSliceReportFlags;
  includeCnas14100?: boolean;
  includeCnas25Sanad?: boolean;
  includeCnas25Bayan?: boolean;
  includeHawalaTable?: boolean;
  hawalaTableOnly?: boolean;
  useSaved: boolean;
}): number {
  const copies = (kind: string) => autoCopiesForKind(kind, opts.useSaved);
  let total = 0;
  if (!opts.hawalaTableOnly && opts.sliceCount > 0) {
    const r = opts.reports;
    const add = (on: boolean, kind: string) => {
      if (on) total += opts.sliceCount * copies(kind);
    };
    add(tresorReportOn(r, 'includeR1'), 'paieList');
    add(tresorReportOn(r, 'includeR2'), 'tresorRecap');
    add(tresorReportOn(r, 'includeR4'), 'tresorAvis');
    add(tresorReportOn(r, 'includeR4Bank'), 'tresorBankAvis');
    add(tresorReportOn(r, 'includeR5'), 'tresorIchar');
    add(tresorReportOn(r, 'includeR6'), 'tresorChahadat');
    const wantCnas = tresorReportOn(r, 'includeR3Cnas');
    const wantDetail = tresorReportOn(r, 'includeR3CnasDetail');
    if (wantCnas && wantDetail) {
      total += opts.sliceCount * Math.max(copies('cnas'), copies('cnasDetail'));
    } else if (wantCnas) {
      total += opts.sliceCount * copies('cnas');
    } else if (wantDetail) {
      total += opts.sliceCount * copies('cnasDetail');
    }
    if (tresorReportOn(r, 'includeR3CosGlobal') || tresorReportOn(r, 'includeR3Cos')) {
      total += opts.sliceCount * copies('cos');
    }
    add(tresorReportOn(r, 'includeRIrg'), 'declG50');
  }
  if (opts.includeCnas14100) total += copies('tresorCnas14100');
  if (opts.includeCnas25Sanad) total += copies('tresorCnas25Sanad');
  if (opts.includeCnas25Bayan) total += copies('tresorCnas25Bayan');
  if (opts.includeHawalaTable) total += copies('tresorHawalaTable');
  return total;
}

export type AutoPrintTresorResult = {
  ok: boolean;
  messageKey: string;
  messageParams?: Record<string, string | number>;
  tone: 'ok' | 'error';
  printedSlices?: number;
  printedJobs?: number;
};

type SilentPrintResult = {
  ok: boolean;
  jobLabel: string;
  error?: string | null;
};

async function printOne(
  file: TresorDossierExportFile,
  printer: string | null,
  copies: number,
): Promise<{ ok: boolean; error?: string }> {
  const name = file.relativePath.split('/').pop() ?? file.relativePath;
  // Same paper form as manual print (per-report prefs, e.g. continuous 15×11).
  const kind = kindForTresorFileName(name);
  const res = await invoke<SilentPrintResult>('silent_print_html', {
    html: preparePrintHtml(applyPaperForm(file.html, kind)),
    printer: printer && printer.trim() ? printer.trim() : null,
    jobLabel: name,
    copies,
  });
  if (!res.ok) {
    return { ok: false, error: res.error ?? 'print failed' };
  }
  return { ok: true };
}

/**
 * Print all selected dossier documents without opening preview windows.
 * When `specialPrinter` is provided, special-paper reports (15×11 / A3) route to `specialPrinter`
 * and A4 reports route to `printer`.
 */
export async function autoPrintTresorDossier(
  options: TresorDossierOptions,
  printer: string,
  onProgress?: (p: AutoPrintProgress) => void,
  specialPrinter?: string,
): Promise<AutoPrintTresorResult> {
  if (!isTauriRuntime()) {
    return { ok: false, messageKey: 'tresor.autoPrintNeedTauri', tone: 'error' };
  }
  if (!printer.trim()) {
    return { ok: false, messageKey: 'tresor.autoPrintNeedPrinter', tone: 'error' };
  }

  savePrintLocale(options.locale);
  saveDevPrinter(printer);
  if (specialPrinter?.trim()) saveDevSpecialPrinter(specialPrinter);
  onProgress?.({ phase: 'prepare', current: 0, total: 0 });
  await yieldUi();

  const collected = await collectTresorDossierFiles(options);
  if (!collected.ok) {
    return {
      ok: false,
      messageKey: collected.messageKey,
      messageParams: collected.messageParams,
      tone: 'error',
    };
  }

  const { files, printedSlices } = collected;
  const total = files.length;
  let printed = 0;

  for (let i = 0; i < files.length; i++) {
    const f = files[i]!;
    const name = f.relativePath.split('/').pop() ?? f.relativePath;
    const kind = kindForTresorFileName(name);
    const copies = copiesForCollectedDossierFile(name);
    const targetPrinter =
      specialPrinter?.trim() && isSpecialPaperKind(kind) ? specialPrinter : printer;
    onProgress?.({ phase: 'print', current: i + 1, total, fileName: name, copies });
    await yieldUi();
    const one = await printOne(f, targetPrinter, copies);
    if (!one.ok) {
      return {
        ok: false,
        messageKey: 'tresor.autoPrintBlocked',
        messageParams: {
          printed,
          total,
          detail: one.error ?? '',
          file: name,
        },
        tone: 'error',
        printedSlices,
        printedJobs: printed,
      };
    }
    printed += 1;
  }

  onProgress?.({ phase: 'done', current: total, total });
  return {
    ok: true,
    messageKey: 'tresor.autoPrintOk',
    messageParams: { count: printed, slices: printedSlices },
    tone: 'ok',
    printedSlices,
    printedJobs: printed,
  };
}
