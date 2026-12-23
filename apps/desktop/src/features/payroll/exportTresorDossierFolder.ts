/**
 * Save selected Trésor dossier packs + group-7 reports under a dated folder.
 * Exports one file at a time (progress + UI stays responsive).
 */
import {
  buildCnasBundleHtml,
  buildCnasDetailHtml,
  buildCnasHtml,
  buildCosBundleHtml,
  buildCosGlobalHtml,
  buildCosHtml,
  buildDeclarationG50Html,
  buildPaieListHtml,
  buildTresorAvisHtml,
  buildTresorBankAvisHtml,
  buildTresorChahadatAdaaHtml,
  buildTresorCnas14100Html,
  buildTresorCnas25BayanHtml,
  buildTresorCnas25SanadHtml,
  buildTresorHawalaTableHtml,
  buildTresorIcharHtml,
  buildTresorMandatRecapHtml,
  tresorSliceFolderLabel,
} from '@paie/shared';
import { invoke } from '@tauri-apps/api/core';
import type { DocumentLocale } from '../../types/printTemplate';
import {
  buildTresorDossierPacks,
  tresorReportOn,
  type TresorDossierOptions,
  type TresorSlicePack,
  type TresorSliceReportFlags,
} from './runTresorDossier';

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function todayStamp(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function joinPath(...parts: string[]): string {
  return parts
    .filter(Boolean)
    .join('/')
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/');
}

function safeFolderName(name: string): string {
  return name
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 80);
}

function sliceFolderName(pack: TresorSlicePack, locale: DocumentLocale): string {
  return safeFolderName(tresorSliceFolderLabel(pack.slice, locale === 'fr' ? 'fr' : 'ar'));
}

export type TresorDossierExportFile = { relativePath: string; html: string };

type ExportFile = TresorDossierExportFile;

function prepareExportHtml(html: string): string {
  let out = html.trim();
  if (!out) return '';
  if (!/<html[\s>]/i.test(out)) {
    out = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title></title></head><body>${out}</body></html>`;
  }
  if (!/charset/i.test(out)) {
    out = out.replace(/<head([^>]*)>/i, '<head$1><meta charset="utf-8"/>');
  }
  if (/<title[\s>]/i.test(out)) {
    out = out.replace(/<title[^>]*>[\s\S]*?<\/title>/i, '<title></title>');
  }
  const forceVisible = `<style data-ojor-export>
html, body { background: #fff !important; color: #000 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
@media print {
  html, body { background: #fff !important; color: #000 !important; }
  .print-hint { display: none !important; }
}
</style>`;
  if (/<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, `${forceVisible}</head>`);
  } else {
    out = forceVisible + out;
  }
  return out;
}

function doc(folder: string, fileName: string, html: string): ExportFile {
  return {
    relativePath: joinPath(folder, fileName),
    html: prepareExportHtml(html),
  };
}

function filesForPack(
  pack: TresorSlicePack,
  locale: DocumentLocale,
  reports?: TresorSliceReportFlags,
): ExportFile[] {
  const folder = sliceFolderName(pack, locale);
  const out: ExportFile[] = [];
  const L = locale === 'fr' ? 'fr' : 'ar';

  if (tresorReportOn(reports, 'includeR1') && pack.r1.length > 0) {
    out.push(
      doc(
        folder,
        L === 'fr' ? '01_R1_etat-emoluments.pdf' : '01_R1_بيان_الراتب.pdf',
        buildPaieListHtml(pack.r1, locale),
      ),
    );
  }
  if (tresorReportOn(reports, 'includeR2') && pack.r2) {
    out.push(
      doc(
        folder,
        L === 'fr' ? '02_R2_mandat-recap.pdf' : '02_R2_حوالة_ملخص.pdf',
        buildTresorMandatRecapHtml(pack.r2, locale),
      ),
    );
  }
  if (tresorReportOn(reports, 'includeR4') && pack.r4Avis.length > 0) {
    out.push(
      doc(
        folder,
        L === 'fr' ? '03_R4_avis-virement.pdf' : '03_R4_بيان_التحويل.pdf',
        buildTresorAvisHtml(pack.r4Avis, locale),
      ),
    );
  }
  if (tresorReportOn(reports, 'includeR4Bank') && pack.r4BankAvis.length > 0) {
    out.push(
      doc(
        folder,
        L === 'fr' ? '03b_R4_avis-banques.pdf' : '03b_R4_إشعار_البنوك.pdf',
        buildTresorBankAvisHtml(pack.r4BankAvis, locale),
      ),
    );
  }
  if (tresorReportOn(reports, 'includeR5') && pack.r5Ichar) {
    out.push(
      doc(
        folder,
        L === 'fr' ? '04_R5_avis-cos.pdf' : '04_R5_إشعار_أعمال_اجتماعية.pdf',
        buildTresorIcharHtml(pack.r5Ichar, locale),
      ),
    );
  }
  if (tresorReportOn(reports, 'includeR6')) {
    out.push(
      doc(
        folder,
        L === 'fr' ? '05_R6_attestation-service.pdf' : '05_R6_شهادة_أداء_الخدمة.pdf',
        buildTresorChahadatAdaaHtml(pack.r6Chahadat, locale),
      ),
    );
  }
  {
    const wantCnas = tresorReportOn(reports, 'includeR3Cnas') && pack.r3Cnas.length > 0;
    const wantCnasDetail =
      tresorReportOn(reports, 'includeR3CnasDetail') && pack.r3CnasDetail.length > 0;
    if (wantCnas && wantCnasDetail) {
      out.push(
        doc(
          folder,
          L === 'fr' ? '06_R3_cnas+detail.pdf' : '06_R3_سند_CNAS+تفصيل.pdf',
          buildCnasBundleHtml(pack.r3Cnas, pack.r3CnasDetail, locale),
        ),
      );
    } else if (wantCnas) {
      out.push(
        doc(
          folder,
          L === 'fr' ? '06_R3_cnas.pdf' : '06_R3_سند_CNAS.pdf',
          buildCnasHtml(pack.r3Cnas, locale),
        ),
      );
    } else if (wantCnasDetail) {
      out.push(
        doc(
          folder,
          L === 'fr' ? '07_R3_cnas-detail.pdf' : '07_R3_تفصيل_CNAS.pdf',
          buildCnasDetailHtml(pack.r3CnasDetail, locale),
        ),
      );
    }
  }
  {
    const wantCosGlobal =
      tresorReportOn(reports, 'includeR3CosGlobal') && pack.r3CosGlobal.length > 0;
    const wantCos = tresorReportOn(reports, 'includeR3Cos') && pack.r3Cos.length > 0;
    if (wantCosGlobal && wantCos) {
      out.push(
        doc(
          folder,
          L === 'fr' ? '08_R3_cos+detail.pdf' : '08_R3_أعمال_اجتماعية+تفصيل.pdf',
          buildCosBundleHtml(pack.r3CosGlobal, pack.r3Cos, locale),
        ),
      );
    } else if (wantCosGlobal) {
      out.push(
        doc(
          folder,
          L === 'fr' ? '08_R3_cos-global.pdf' : '08_R3_أعمال_اجتماعية_شامل.pdf',
          buildCosGlobalHtml(pack.r3CosGlobal, locale),
        ),
      );
    } else if (wantCos) {
      out.push(
        doc(
          folder,
          L === 'fr' ? '09_R3_cos.pdf' : '09_R3_أعمال_اجتماعية.pdf',
          buildCosHtml(pack.r3Cos, locale),
        ),
      );
    }
  }
  if (tresorReportOn(reports, 'includeRIrg') && pack.rIrg) {
    out.push(
      doc(
        folder,
        L === 'fr' ? '10_IRG_G50.pdf' : '10_IRG_تصريح_G50.pdf',
        buildDeclarationG50Html(pack.rIrg, locale),
      ),
    );
  }
  return out;
}

/** Let the UI paint / stay responsive. */
function yieldUi(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}

export type CollectTresorDossierFilesResult =
  | { ok: true; files: TresorDossierExportFile[]; printedSlices: number }
  | {
      ok: false;
      messageKey: string;
      messageParams?: Record<string, string | number>;
    };

/** Build HTML jobs for selected dossier packs + group 7 (shared by export & silent print). */
export async function collectTresorDossierFiles(
  options: TresorDossierOptions,
): Promise<CollectTresorDossierFilesResult> {
  const built = await buildTresorDossierPacks(options);
  if (!built.ok) {
    return {
      ok: false,
      messageKey: built.messageKey,
      messageParams: built.messageParams,
    };
  }

  const locale = options.locale;
  const L = locale === 'fr' ? 'fr' : 'ar';
  const files: ExportFile[] = [];

  if (!options.hawalaTableOnly && built.packs) {
    for (const pack of built.packs) {
      files.push(...filesForPack(pack, locale, options.reports));
      await yieldUi();
    }
  }

  const g7 = safeFolderName(
    L === 'fr' ? '07_Rapports_du_mois' : '07_تقارير_الشهر',
  );
  if (options.includeCnas14100 !== false && built.cnas14100) {
    files.push(
      doc(
        g7,
        L === 'fr' ? '01_mandat-14100.pdf' : '01_حوالة-14100.pdf',
        buildTresorCnas14100Html(built.cnas14100, locale),
      ),
    );
  }
  if (options.includeCnas25Sanad !== false && built.cnas25Sanad) {
    files.push(
      doc(
        g7,
        L === 'fr' ? '02_titre-recettes-25.pdf' : '02_سند_إيرادات-25.pdf',
        buildTresorCnas25SanadHtml(built.cnas25Sanad, locale),
      ),
    );
  }
  if (options.includeCnas25Bayan !== false && built.cnas25Bayan) {
    files.push(
      doc(
        g7,
        L === 'fr' ? '03_etat-cotisation-25.pdf' : '03_بيان_مساهمة-25.pdf',
        buildTresorCnas25BayanHtml(built.cnas25Bayan, locale),
      ),
    );
  }
  if (options.includeHawalaTable !== false && built.hawalaTable) {
    files.push(
      doc(
        g7,
        L === 'fr' ? '04_tableau-mandats.pdf' : '04_جدول_الحوالات.pdf',
        buildTresorHawalaTableHtml(built.hawalaTable, locale),
      ),
    );
  }

  if (files.length === 0) {
    return { ok: false, messageKey: 'tresor.exportNothing' };
  }

  return {
    ok: true,
    files,
    printedSlices: built.packs?.length ?? 0,
  };
}

export interface ExportTresorDossierFolderResult {
  ok: boolean;
  messageKey: string;
  messageParams?: Record<string, string | number>;
  tone: 'ok' | 'error';
  rootPath?: string;
}

export type ExportProgress = {
  phase: 'prepare' | 'write' | 'done';
  current: number;
  total: number;
  fileName?: string;
};

export async function pickDossierRootFolder(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const { open } = await import('@tauri-apps/plugin-dialog');
  const path = await open({
    directory: true,
    multiple: false,
    title: 'OjorDesk — Dossier Trésor',
  });
  if (path == null || Array.isArray(path)) return null;
  return path;
}

export interface ExportTresorDossierFolderOptions {
  /** Always write PDF alongside HTML (default true). */
  makePdf?: boolean;
  onProgress?: (p: ExportProgress) => void;
}

/**
 * Pick a main folder, create dated subfolder with HTML/ + PDF/ (both always),
 * write reports one-by-one. PDF via WebView2 PrintToPdf.
 */
export async function exportTresorDossierFolder(
  options: TresorDossierOptions,
  exportOpts?: ExportTresorDossierFolderOptions,
): Promise<ExportTresorDossierFolderResult> {
  if (!isTauriRuntime()) {
    return { ok: false, messageKey: 'tresor.exportNeedTauri', tone: 'error' };
  }

  const makePdf = exportOpts?.makePdf !== false;
  const onProgress = exportOpts?.onProgress;

  const mainRoot = await pickDossierRootFolder();
  if (!mainRoot) {
    return { ok: false, messageKey: 'tresor.exportCancelled', tone: 'error' };
  }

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
  const files = collected.files;
  await yieldUi();

  const monthPad = String(options.month).padStart(2, '0');
  const datedName = safeFolderName(
    `Dossier-Tresor_${todayStamp()}_${monthPad}-${options.year}`,
  );
  const dossierRoot = joinPath(mainRoot.replace(/\\/g, '/'), datedName);

  try {
    await invoke<string>('export_dossier_mkdir', { rootDir: dossierRoot });
  } catch (e) {
    return {
      ok: false,
      messageKey: 'tresor.exportFailed',
      messageParams: { detail: e instanceof Error ? e.message : String(e) },
      tone: 'error',
    };
  }

  let pdfCount = 0;
  let htmlCount = 0;
  const errors: string[] = [];
  const total = files.length;

  for (let i = 0; i < files.length; i++) {
    const f = files[i]!;
    const name = f.relativePath.split('/').pop() ?? f.relativePath;
    onProgress?.({ phase: 'write', current: i + 1, total, fileName: name });
    await yieldUi();

    if (f.html.trim().length < 80) {
      errors.push(`${name}: empty`);
      continue;
    }

    try {
      const one = await invoke<{
        rootPath: string;
        htmlPath: string;
        pdfPath: string | null;
        pdfOk: boolean;
        error: string | null;
      }>('export_dossier_one', {
        rootDir: dossierRoot,
        file: { relativePath: f.relativePath, html: f.html },
        makePdf,
      });
      htmlCount += 1;
      if (one.pdfOk) pdfCount += 1;
      if (one.error) errors.push(`${name}: ${one.error}`);
    } catch (e) {
      errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
    }

    // Free HTML string ASAP to limit peak memory.
    (f as { html: string }).html = '';
    await yieldUi();
  }

  onProgress?.({ phase: 'done', current: total, total });

  if (htmlCount === 0) {
    return {
      ok: false,
      messageKey: 'tresor.exportFailed',
      messageParams: { detail: errors[0] ?? '' },
      tone: 'error',
      rootPath: dossierRoot,
    };
  }

  const pdfMissing = makePdf && pdfCount < htmlCount;
  return {
    ok: true,
    messageKey: pdfMissing ? 'tresor.exportOkPartial' : 'tresor.exportOk',
    messageParams: {
      count: htmlCount,
      pdf: pdfCount,
      html: htmlCount,
      path: dossierRoot,
    },
    tone: pdfMissing ? 'error' : 'ok',
    rootPath: dossierRoot,
  };
}
