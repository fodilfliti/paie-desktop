/**
 * Open تفصيل الحساب in a separate Tauri WebviewWindow (FastReport-style).
 * Browser fallback: window.open → hidden iframe if blocked.
 */
import {
  buildDecompteHtml,
  buildBulletinHtml,
  buildMandatHtml,
  buildCnasHtml,
  buildCnasDetailHtml,
  buildCnasBundleHtml,
  buildCosHtml,
  buildCosGlobalHtml,
  buildCosBundleHtml,
  buildPaieListHtml,
  buildSettlementListHtml,
  buildSettlementSsHtml,
  buildSettlementIrgHtml,
  buildSettlementAffSHtml,
  buildSettlementAffSChequeHtml,
  buildSettlementAffSBancaireHtml,
  buildSettlement0711Html,
  buildCompteEmpHtml,
  buildAllocationHtml,
  buildPrelevementsHtml,
  buildAttestationHtml,
  buildListTitContHtml,
  buildFicheEmployeHtml,
  buildExperienceHtml,
  buildListeAbsenceHtml,
  buildCongeHtml,
  buildListeMaladieHtml,
  buildListeRetraiteHtml,
  buildListByRefHtml,
  buildRendementListHtml,
  type AllocationDocument,
  type AttestationDocument,
  type BulletinDocument,
  type CnasDocument,
  type CnasDetailDocument,
  type CompteEmpDocument,
  type CongeDocument,
  type CosDocument,
  type CosGlobalDocument,
  type DecompteDocument,
  type DocumentLocale,
  type ExperienceDocument,
  type FicheEmployeDocument,
  type ListByRefDocument,
  type ListTitContDocument,
  type ListeAbsenceDocument,
  type ListeMaladieDocument,
  type ListeRetraiteDocument,
  type MandatDocument,
  type PaieListDocument,
  type PrelevementsDocument,
  type RendementListDocument,
  type SettlementAffSDocument,
  type SettlementAffSChequeDocument,
  type SettlementAffSBancaireDocument,
  type Settlement0711Document,
  type SettlementIrgDocument,
  type SettlementListDocument,
  type SettlementSsDocument,
  type TresorRecapDocument,
  buildTresorMandatRecapHtml,
  buildTresorAvisHtml,
  buildTresorBankAvisHtml,
  buildTresorIcharHtml,
  buildTresorChahadatAdaaHtml,
  buildTresorSosialHtml,
  buildTresorCnas25Html,
  buildTresorHawalaTableHtml,
  buildTresorCnas14100Html,
  buildTresorCnas25SanadHtml,
  buildTresorCnas25BayanHtml,
  type TresorAvisDocument,
  type TresorBankAvisDocument,
  type TresorIcharDocument,
  type TresorChahadatAdaaDocument,
  type TresorSosialDocument,
  type TresorCnas25Document,
  type TresorHawalaTableDocument,
  type TresorCnas25SanadDocument,
  type Declaration301Document,
  type DeclarationG50Document,
  type DeclarationDasDocument,
  buildDeclaration301Html,
  buildDeclarationG50Html,
  buildDeclarationDasHtml,
  type MatrixDocument,
  type FicheEngagementDocument,
  type RappelDocument,
  type EffectifDocument,
  buildEtatsMatricesHtml,
  buildFicheEngagementHtml,
  buildRappelHtml,
  buildEtatEffectifsHtml,
  FR3_OVERLAY_MAPS,
  fr3OverlayCss,
  fr3OverlayHtml,
  stampPrintPageNumbers,
} from '@paie/shared';
import { clampPrintCopies, startingPreviewCopies } from './printCopyPrefs';

export type { DocumentLocale };

export {
  buildDecompteHtml,
  buildBulletinHtml,
  buildMandatHtml,
  buildCnasHtml,
  buildCnasDetailHtml,
  buildCosHtml,
  buildPaieListHtml,
  buildSettlementListHtml,
  buildSettlementSsHtml,
  buildSettlementIrgHtml,
  buildSettlementAffSHtml,
  buildSettlementAffSChequeHtml,
  buildSettlementAffSBancaireHtml,
  buildSettlement0711Html,
  buildCompteEmpHtml,
  buildAllocationHtml,
  buildPrelevementsHtml,
  buildAttestationHtml,
  buildListTitContHtml,
  buildFicheEmployeHtml,
  buildExperienceHtml,
  buildListeAbsenceHtml,
  buildCongeHtml,
  buildListeMaladieHtml,
  buildListeRetraiteHtml,
  buildListByRefHtml,
  buildRendementListHtml,
};

const PRINT_PAYLOAD_KEY = 'ojor.print.payload';
const PRINT_LOCALE_KEY = 'ojor.printDocumentLocale';
const PRINT_WINDOW_LABEL = 'print';

export interface PrintPayload {
  html: string;
  title: string;
  locale: DocumentLocale;
  /** Report kind id (decompte, bulletin, mandat, …) */
  kind: string;
  /** FR3 filename for field overlay calibration (P0). */
  fr3OverlayKey?: string | null;
  /** Monotonic id so a closing preview cannot wipe a newer payload. */
  seq?: number;
  /** Starting copies in preview. Direct print uses the value the clerk leaves. */
  copies?: number;
}

/** Map print kind → FR3 overlay map key (P0 form-critical). */
export const PRINT_KIND_FR3_OVERLAY: Record<string, string> = {
  mandat: 'mandat_paie.fr3',
  cnas: 'r_cnas_global.fr3',
  cos: 'r_cos.fr3',
  decompte: 'r_decompte_adm.fr3',
  bulletin: 'paie_print.fr3',
};

/**
 * Screen-only inset so preview matches print margins visually.
 * Print margins come from @page (every sheet, including page 2+ top).
 */
const PREVIEW_SCREEN_CSS = `
<style data-ojor-preview-pad>
@media screen {
  html { background: #fff !important; }
  body {
    box-sizing: border-box !important;
    margin: 0 !important;
    padding: 10mm !important;
    background: #fff !important;
    min-height: 100%;
  }
  .page {
    background: #fff;
  }
}
@media print {
  html, body { background: #fff !important; margin: 0 !important; }
  body { padding: 0 !important; }
  .fr3-overlay { display: none !important; }
}
</style>
`;

/**
 * Do not force @page { margin: 0 }. Page numbers are stamped on `.page`
 * (`stampPrintPageNumbers`) — WebView2 Print skips CSS margin-box counters.
 */
const NO_CHROME_HEADERS_CSS = `
<style data-ojor-no-chrome-hf>
/* Intentionally empty: margins from pageGeometryCss; numbers stamped on .page. */
</style>
`;

function injectHeadStyles(html: string, styles: string): string {
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${styles}</head>`);
  }
  if (/<body[\s>]/i.test(html)) {
    return html.replace(/<body([^>]*)>/i, `<body$1>${styles}`);
  }
  return `${styles}${html}`;
}

/**
 * Strip document title so Chromium print header does not show
 * "تفصيل الحساب · localhost:1420/#print".
 * Empty title + anti-chrome CSS + screen preview pad.
 * Optional FR3 field overlay for calibration (hidden unless overlayOn).
 */
export function preparePrintHtml(
  html: string,
  opts?: { fr3OverlayKey?: string | null; overlayOn?: boolean },
): string {
  let out = html;
  if (/<title[\s>]/i.test(out)) {
    out = out.replace(/<title[^>]*>[\s\S]*?<\/title>/i, '<title></title>');
  } else if (/<head[\s>]/i.test(out)) {
    out = out.replace(/<head([^>]*)>/i, '<head$1><title></title>');
  } else {
    out = `<!DOCTYPE html><html><head><title></title></head><body>${out}</body></html>`;
  }
  if (!/data-ojor-no-chrome-hf/.test(out)) {
    out = injectHeadStyles(out, NO_CHROME_HEADERS_CSS);
  }
  if (!/data-ojor-preview-pad/.test(out)) {
    out = injectHeadStyles(out, PREVIEW_SCREEN_CSS);
  }

  const key = opts?.fr3OverlayKey;
  if (key && FR3_OVERLAY_MAPS[key] && !/data-ojor-fr3-overlay/.test(out)) {
    const fields = FR3_OVERLAY_MAPS[key];
    const css = `<style data-ojor-fr3-overlay>${fr3OverlayCss(fields)}</style>`;
    const box = fr3OverlayHtml(fields).replace(
      '<div class="fr3-overlay"',
      '<div class="fr3-overlay" data-ojor-fr3-overlay',
    );
    if (/<\/head>/i.test(out)) {
      out = out.replace(/<\/head>/i, `${css}</head>`);
    }
    // Inject into first .page so boxes align with content box
    if (/\bclass="[^"]*\bpage\b[^"]*"/i.test(out)) {
      out = out.replace(/(<(?:section|div)[^>]*\bclass="[^"]*\bpage\b[^"]*"[^>]*>)/i, `$1${box}`);
    } else if (/<body([^>]*)>/i.test(out)) {
      out = out.replace(/<body([^>]*)>/i, `<body$1>${box}`);
    }
  }

  if (opts?.overlayOn) {
    out = out.replace(/<body([^>]*)class="/i, '<body$1class="fr3-overlay-on ');
    if (!/fr3-overlay-on/.test(out)) {
      out = out.replace(/<body([^>]*)>/i, '<body$1 class="fr3-overlay-on">');
    }
  }

  return stampPrintPageNumbers(out);
}

let printPayloadSeq = 0;

export function storePrintPayload(payload: PrintPayload): number {
  printPayloadSeq += 1;
  const seq = printPayloadSeq;
  try {
    const full: PrintPayload = {
      ...payload,
      seq,
      fr3OverlayKey:
        payload.fr3OverlayKey ?? PRINT_KIND_FR3_OVERLAY[payload.kind] ?? null,
    };
    localStorage.setItem(PRINT_PAYLOAD_KEY, JSON.stringify(full));
  } catch {
    /* ignore quota */
  }
  return seq;
}

export function loadPrintPayload(): PrintPayload | null {
  try {
    const raw = localStorage.getItem(PRINT_PAYLOAD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PrintPayload;
    if (!parsed?.html || typeof parsed.html !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Drop the stored print payload.
 * Pass the preview's seq so a late close cannot erase a newer report.
 */
export function clearPrintPayload(seq?: number): void {
  try {
    if (seq != null) {
      const raw = localStorage.getItem(PRINT_PAYLOAD_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as PrintPayload;
      if (typeof parsed?.seq === 'number' && parsed.seq !== seq) return;
    }
    localStorage.removeItem(PRINT_PAYLOAD_KEY);
  } catch {
    /* ignore */
  }
}

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function printPageUrl(): string {
  // Prefer hash route so the address bar is not ?print=decompte
  const u = new URL(window.location.href);
  u.search = '';
  u.hash = '#print';
  return u.toString();
}

/**
 * Fallback: print HTML from a detached about:blank iframe → system print dialog.
 * Keep real @page margins (pageGeometry). Never print srcDoc / #print shell.
 * Prefer printHtmlForUser on Tauri (WebView2 headers off).
 */
export function printHtmlViaAboutBlank(
  html: string,
  prepareOpts?: { fr3OverlayKey?: string | null; overlayOn?: boolean },
): boolean {
  const prepared = preparePrintHtml(html, prepareOpts);
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  // No srcDoc — that inherits the parent URL into print headers.
  frame.style.cssText =
    'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
  document.body.appendChild(frame);

  const cleanup = () => {
    try {
      frame.remove();
    } catch {
      /* ignore */
    }
  };

  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  if (!win || !doc) {
    cleanup();
    return false;
  }

  doc.open();
  doc.write(prepared);
  doc.close();
  try {
    doc.title = '';
  } catch {
    /* ignore */
  }

  const run = () => {
    try {
      win.focus();
      win.print();
    } catch {
      /* ignore */
    } finally {
      setTimeout(cleanup, 2000);
    }
  };
  // Wait a tick so layout/@page apply before the print dialog.
  setTimeout(run, 100);
  return true;
}

type Webview2PrintResult = {
  ok: boolean;
  jobLabel: string;
  error?: string | null;
};

/** `direct` = silent to named printer; `dialog` = Windows print options UI. */
export type PrintUserMode = 'direct' | 'dialog';

/**
 * Canonical interactive print.
 * - dialog: WebView2 ShowPrintUI (preferred printer pre-selected).
 * - direct: WebView2 silent Print to the chosen printer (no dialog).
 * Fallback: about:blank → window.print().
 */
export async function printHtmlForUser(
  html: string,
  prepareOpts?: { fr3OverlayKey?: string | null; overlayOn?: boolean },
  jobLabel = 'report',
  printer?: string | null,
  mode: PrintUserMode = 'dialog',
  copies = 1,
): Promise<boolean> {
  const prepared = preparePrintHtml(html, {
    ...prepareOpts,
    overlayOn: false,
  });
  const printerName = printer && printer.trim() ? printer.trim() : null;
  const copyCount = clampPrintCopies(copies);
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      if (mode === 'direct') {
        if (!printerName) return false;
        const res = await invoke<Webview2PrintResult>('webview2_silent_print_html', {
          html: prepared,
          jobLabel,
          printer: printerName,
          copies: copyCount,
        });
        if (res.ok) return true;
      } else {
        const res = await invoke<Webview2PrintResult>('webview2_print_html', {
          html: prepared,
          jobLabel,
          printer: printerName,
        });
        if (res.ok) return true;
      }
    } catch {
      /* fall through */
    }
  }
  return printHtmlViaAboutBlank(html, { ...prepareOpts, overlayOn: false });
}

function printViaIframe(html: string): boolean {
  return printHtmlViaAboutBlank(html);
}

/** One print job at a time so two previews cannot share the print window. */
let printQueueTail: Promise<unknown> = Promise.resolve();

/** >0 while Trésor dossier prints previews one after another. */
let sequentialPrintDepth = 0;

function enqueuePrint<T>(job: () => Promise<T>): Promise<T> {
  const run = printQueueTail.then(job, job);
  printQueueTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForBrowserPopupClosed(popup: Window): Promise<void> {
  await new Promise<void>((resolve) => {
    const tick = () => {
      try {
        if (popup.closed) {
          resolve();
          return;
        }
      } catch {
        resolve();
        return;
      }
      setTimeout(tick, 250);
    };
    tick();
  });
}

async function printViaBrowserWindow(html: string, _title: string): Promise<boolean> {
  // about:blank — empty '' often inherits opener URL into print headers (localhost/#print).
  const popup = window.open('about:blank', '_blank', 'width=920,height=1100');
  if (!popup) return false;
  try {
    popup.document.open();
    popup.document.write(preparePrintHtml(html));
    popup.document.close();
  } catch {
    try {
      popup.close();
    } catch {
      /* ignore */
    }
    return false;
  }
  // Keep <title> empty — setting document.title feeds Chromium print headers
  try {
    popup.document.title = '';
  } catch {
    /* ignore */
  }
  setTimeout(() => {
    try {
      popup.focus();
    } catch {
      /* ignore */
    }
  }, 100);
  // Trésor dossier prints one preview at a time and waits for close.
  // Interactive reports return as soon as the preview is on screen.
  if (sequentialPrintDepth > 0) {
    await waitForBrowserPopupClosed(popup);
  }
  return true;
}

type TauriWebviewWindowApi = {
  getByLabel: (
    label: string,
  ) => Promise<{ close: () => Promise<void> } | null>;
};

async function waitForTauriWindowGone(
  WebviewWindow: TauriWebviewWindowApi,
  label: string,
  timeoutMs: number,
): Promise<void> {
  const start = Date.now();
  for (;;) {
    const existing = await WebviewWindow.getByLabel(label);
    if (!existing) return;
    if (Date.now() - start > timeoutMs) {
      try {
        await existing.close();
      } catch {
        /* ignore */
      }
      await sleep(100);
      return;
    }
    await sleep(200);
  }
}

/**
 * A print window left from a previous job (HMR, crashed wait) blocks the
 * next preview. Close it before storing the new payload — its close handler
 * must not run after the new payload is written.
 */
async function closeLeftoverPrintWindow(
  WebviewWindow: TauriWebviewWindowApi,
): Promise<void> {
  const existing = await WebviewWindow.getByLabel(PRINT_WINDOW_LABEL);
  if (!existing) return;
  try {
    await existing.close();
  } catch {
    /* ignore */
  }
  await waitForTauriWindowGone(WebviewWindow, PRINT_WINDOW_LABEL, 8_000);
}

function isLandscapeHtml(html: string): boolean {
  return /size\s*:\s*[^;}]*landscape/i.test(html);
}

/**
 * Keep multi-document Trésor prints ordered: each preview stays until closed
 * before the next document opens. Interactive reports do not use this.
 */
export async function withSequentialPrintPreviews<T>(
  run: () => Promise<T>,
): Promise<T> {
  sequentialPrintDepth += 1;
  try {
    return await run();
  } finally {
    sequentialPrintDepth = Math.max(0, sequentialPrintDepth - 1);
  }
}

async function openTauriPrintWindow(
  title: string,
  html: string,
  payload: PrintPayload,
): Promise<boolean> {
  try {
    const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow');
    // A window still open here is from a previous preview. Close it, then
    // store the new payload so that close cannot wipe the new report.
    await closeLeftoverPrintWindow(WebviewWindow);
    storePrintPayload(payload);

    const wide =
      isLandscapeHtml(html) || title.includes('Mandat') || title.includes('حوالة');
    const w = new WebviewWindow(PRINT_WINDOW_LABEL, {
      url: printPageUrl(),
      title,
      width: wide ? 1280 : 920,
      height: wide ? 900 : 1100,
      resizable: true,
      focus: true,
      center: true,
    });

    const created = await new Promise<boolean>((resolve) => {
      const ok = () => resolve(true);
      const fail = () => resolve(false);
      w.once('tauri://created', ok);
      w.once('tauri://error', fail);
      setTimeout(() => resolve(true), 1500);
    });
    if (!created) return false;

    try {
      await w.setFocus();
    } catch {
      /* ignore */
    }

    // Interactive reports unlock the options dialog as soon as the preview
    // is visible. Trésor dossier still waits so the next document does not
    // replace this one.
    if (sequentialPrintDepth > 0) {
      await new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        try {
          w.once('tauri://destroyed', done);
        } catch {
          /* fall through to poll */
        }
        void waitForTauriWindowGone(WebviewWindow, PRINT_WINDOW_LABEL, 30 * 60 * 1000).then(
          done,
        );
      });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Store payload and open preview. Serialized so two jobs cannot share the
 * print window. Interactive calls resolve when the preview is on screen;
 * Trésor dossier wraps prints in withSequentialPrintPreviews and waits
 * until each preview closes.
 */
export async function openPrintPreview(payload: PrintPayload): Promise<boolean> {
  return enqueuePrint(async () => {
    const copies =
      payload.copies != null
        ? clampPrintCopies(payload.copies)
        : startingPreviewCopies(payload.kind || '');
    payload = { ...payload, copies };
    const { title, html } = payload;
    if (isTauriRuntime()) {
      const ok = await openTauriPrintWindow(title, html, payload);
      if (ok) return true;
    }
    // Browser / iframe fallback still reads the payload from localStorage.
    storePrintPayload(payload);
    if (await printViaBrowserWindow(html, title)) return true;
    return printViaIframe(html);
  });
}

/**
 * Build HTML, store payload, open separate print preview window (Tauri)
 * or browser/iframe fallback.
 */
export async function openDecomptePrint(
  docs: DecompteDocument | DecompteDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildDecompteHtml(list, locale);
  const title = locale === 'fr' ? 'Détail du compte' : 'تفصيل الحساب';
  return openPrintPreview({ html, title, locale, kind: 'decompte' });
}

/** Open بيان الراتب / Fiche de Paie in the same print preview window. */
export async function openBulletinPrint(
  docs: BulletinDocument | BulletinDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildBulletinHtml(list, locale);
  const title = locale === 'fr' ? 'Fiche de Paie' : 'بيان الراتب';
  return openPrintPreview({ html, title, locale, kind: 'bulletin' });
}

/** Open حوالة التسديد / Mandat de paiement (landscape). */
export async function openMandatPrint(
  docs: MandatDocument | MandatDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildMandatHtml(list, locale);
  const title = locale === 'fr' ? 'Mandat de paiement' : 'حوالة التسديد';
  return openPrintPreview({ html, title, locale, kind: 'mandat' });
}

/** Open حوالة المردودية / Mandat rendement (mandat_pri). */
export async function openMandatPriPrint(
  docs: MandatDocument | MandatDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildMandatHtml(list, locale);
  const title = locale === 'fr' ? 'Mandat de rendement' : 'حوالة المردودية';
  return openPrintPreview({ html, title, locale, kind: 'mandat' });
}

/** Open حالة المستفيدين من منحة المردودية (r_rendement). */
export async function openRendementListPrint(
  doc: RendementListDocument,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildRendementListHtml(doc, locale);
  const title =
    locale === 'fr'
      ? 'État des bénéficiaires — rendement'
      : 'حالة المستفيدين — المردودية';
  return openPrintPreview({ html, title, locale, kind: 'rendementList' });
}

/** Open سند الإيرادات / Titre de recettes (CNAS global). */
export async function openCnasPrint(
  docs: CnasDocument | CnasDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildCnasHtml(list, locale);
  const title = locale === 'fr' ? 'Titre de recettes' : 'سند الإيرادات';
  return openPrintPreview({ html, title, locale, kind: 'cnas' });
}

/** Open سند الإيرادات worker detail (name / نقاط الاستدلال / amount). */
export async function openCnasDetailPrint(
  docs: CnasDetailDocument | CnasDetailDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildCnasDetailHtml(list, locale);
  const title =
    locale === 'fr' ? 'Titre de recettes — détail' : 'سند الإيرادات — تفصيل';
  return openPrintPreview({ html, title, locale, kind: 'cnasDetail' });
}

/**
 * سند + تفصيل in one preview (print once) when both are selected.
 */
export async function openCnasBundlePrint(
  sanadDocs: CnasDocument | CnasDocument[],
  detailDocs: CnasDetailDocument | CnasDetailDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const sanad = Array.isArray(sanadDocs) ? sanadDocs : [sanadDocs];
  const detail = Array.isArray(detailDocs) ? detailDocs : [detailDocs];
  if (sanad.length === 0 && detail.length === 0) return false;
  if (sanad.length === 0) return openCnasDetailPrint(detail, locale);
  if (detail.length === 0) return openCnasPrint(sanad, locale);
  const html = buildCnasBundleHtml(sanad, detail, locale);
  const title =
    locale === 'fr'
      ? 'Titre de recettes + détail'
      : 'سند الإيرادات + تفصيل';
  return openPrintPreview({ html, title, locale, kind: 'cnas' });
}

/** Open سند الإيرادات COS global (OS + 9/100). */
export async function openCosGlobalPrint(
  docs: CosGlobalDocument | CosGlobalDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildCosGlobalHtml(list, locale);
  const title =
    locale === 'fr'
      ? 'Titre de recettes (COS) — global'
      : 'سند الإيرادات (أعمال اجتماعية) — شامل';
  return openPrintPreview({ html, title, locale, kind: 'cos' });
}

/** Open سند الإيرادات COS (œuvre sociale detail list). */
export async function openCosPrint(
  docs: CosDocument | CosDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildCosHtml(list, locale);
  const title =
    locale === 'fr' ? 'Titre de recettes (COS)' : 'سند الإيرادات (أعمال اجتماعية)';
  return openPrintPreview({ html, title, locale, kind: 'cos' });
}

/**
 * COS شامل + تفصيل in one preview when both are selected.
 */
export async function openCosBundlePrint(
  globalDocs: CosGlobalDocument | CosGlobalDocument[],
  detailDocs: CosDocument | CosDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const global = Array.isArray(globalDocs) ? globalDocs : [globalDocs];
  const detail = Array.isArray(detailDocs) ? detailDocs : [detailDocs];
  if (global.length === 0 && detail.length === 0) return false;
  if (global.length === 0) return openCosPrint(detail, locale);
  if (detail.length === 0) return openCosGlobalPrint(global, locale);
  const html = buildCosBundleHtml(global, detail, locale);
  const title =
    locale === 'fr'
      ? 'Titre de recettes (COS) + détail'
      : 'سند الإيرادات (أعمال اجتماعية) + تفصيل';
  return openPrintPreview({ html, title, locale, kind: 'cos' });
}

/** Open بيان بالتحويل (ETAT VIRMENT). */
export async function openTresorAvisPrint(
  docs: TresorAvisDocument | TresorAvisDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildTresorAvisHtml(list, locale);
  const title = locale === 'fr' ? 'Avis de virement' : 'بيان بالتحويل';
  return openPrintPreview({ html, title, locale, kind: 'tresorAvis' });
}

/** Open bank إشعار بالتحويل (one avis per bank, two half pages per sheet). */
export async function openTresorBankAvisPrint(
  docs: TresorBankAvisDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  if (docs.length === 0) return false;
  const html = buildTresorBankAvisHtml(docs, locale);
  const title = locale === 'fr' ? 'Avis de virement — banques / Trésor' : 'إشعار بالتحويل — البنوك / الخزينة';
  return openPrintPreview({ html, title, locale, kind: 'tresorBankAvis' });
}

/** Open R5 إشعار بالتحويل (COS institutional notice). */
export async function openTresorIcharPrint(
  doc: TresorIcharDocument,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildTresorIcharHtml(doc, locale);
  const title = locale === 'fr' ? 'Avis de virement COS' : 'إشعار بالتحويل';
  return openPrintPreview({ html, title, locale, kind: 'tresorIchar' });
}

/** Open R6 شهادة أداء الخدمة. */
export async function openTresorChahadatPrint(
  doc: TresorChahadatAdaaDocument,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildTresorChahadatAdaaHtml(doc, locale);
  const title =
    locale === 'fr' ? 'Attestation de service fait' : 'شهادة أداء الخدمة';
  return openPrintPreview({ html, title, locale, kind: 'tresorChahadat' });
}

/** Open مساهمة الخدمات الاجتماعية (SOSIAL). */
export async function openTresorSosialPrint(
  docs: TresorSosialDocument | TresorSosialDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildTresorSosialHtml(list, locale);
  const title =
    locale === 'fr' ? 'Cotisation œuvres sociales' : 'مساهمة الخدمات الاجتماعية';
  return openPrintPreview({ html, title, locale, kind: 'tresorSosial' });
}

/** Open حوالة 14100 (group 7 — one payment table, not T1 nafaqat). */
export async function openTresorCnas14100Print(
  doc: TresorRecapDocument,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildTresorCnas14100Html(doc, locale);
  const title = locale === 'fr' ? 'Mandat 14100 CNAS' : 'حوالة 14100 ضمان اجتماعي';
  return openPrintPreview({ html, title, locale, kind: 'tresorCnas14100' });
}

/** Open سند الإيرادات 25% (group 7 — all types, employer only). */
export async function openTresorCnas25SanadPrint(
  doc: TresorCnas25SanadDocument,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildTresorCnas25SanadHtml(doc, locale);
  const title =
    locale === 'fr' ? 'Titre de recettes 25 %' : 'سند الإيرادات 25%';
  return openPrintPreview({ html, title, locale, kind: 'tresorCnas25Sanad' });
}

/** Open بيان مساهمة 25% (group 7 — one table by salary hawala). */
export async function openTresorCnas25BayanPrint(
  doc: TresorCnas25Document,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildTresorCnas25BayanHtml(doc, locale);
  const title =
    locale === 'fr' ? 'État cotisation SS 25 %' : 'بيان مساهمة الضمان 25%';
  return openPrintPreview({ html, title, locale, kind: 'tresorCnas25Bayan' });
}

/** Open جدول الحوالات (7th dossier group). */
export async function openTresorHawalaTablePrint(
  doc: TresorHawalaTableDocument,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildTresorHawalaTableHtml(doc, locale);
  const title = locale === 'fr' ? 'Tableau des mandats' : 'جدول الحوالات';
  return openPrintPreview({ html, title, locale, kind: 'tresorHawalaTable' });
}

/** Open بيان مساهمة ضمان 25% multi-hawala. */
export async function openTresorCnas25Print(
  doc: TresorCnas25Document,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildTresorCnas25Html(doc, locale);
  const title =
    locale === 'fr'
      ? 'Cotisation SS 25%'
      : 'بيان مساهمة الضمان 25%';
  return openPrintPreview({ html, title, locale, kind: 'tresorCnas25' });
}

/** Open قائمة التسديد (r_paie_tresor / r_paie_global). */
export async function openPaieListPrint(
  docs: PaieListDocument | PaieListDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildPaieListHtml(list, locale);
  const isGlobal = list.some((d) => d.variant === 'global');
  const title = locale === 'fr'
    ? isGlobal
      ? 'Liste de paie (globale)'
      : 'Liste de paie'
    : isGlobal
      ? 'قائمة التسديد (شاملة)'
      : 'قائمة التسديد';
  return openPrintPreview({ html, title, locale, kind: 'paieList' });
}

/** Open R2 — mandat récap Trésorerie. */
export async function openTresorRecapPrint(
  docs: TresorRecapDocument | TresorRecapDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildTresorMandatRecapHtml(list, locale);
  const title =
    locale === 'fr'
      ? 'Nafaqat salaires (T1 / RECAP)'
      : 'نفقات الراتب (حوالة T1 / شامل)';
  return openPrintPreview({ html, title, locale, kind: 'tresorRecap' });
}

/** Open DECL1 — 301 bis IRG list. */
export async function openDeclaration301Print(
  doc: Declaration301Document,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildDeclaration301Html(doc, locale);
  const title = locale === 'fr' ? 'État IRG 301 bis' : 'حالة IRG 301 مكرر';
  return openPrintPreview({ html, title, locale, kind: 'decl301' });
}

/** Open DECL3 — G50 IRG remittance (HTML form layout). */
export async function openDeclarationG50Print(
  doc: DeclarationG50Document,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildDeclarationG50Html(doc, locale);
  const title = locale === 'fr' ? 'G50 GN50A — IRG' : 'G50 GN50A — IRG';
  return openPrintPreview({ html, title, locale, kind: 'declG50' });
}

/** Open DECL2 — DAS annuelle summary. */
export async function openDeclarationDasPrint(
  doc: DeclarationDasDocument,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildDeclarationDasHtml(doc, locale);
  const title = locale === 'fr' ? 'DAS annuelle' : 'التصريح السنوي DAS';
  return openPrintPreview({ html, title, locale, kind: 'declDas' });
}

/** Open EM — état matrice. */
export async function openEtatsMatricesPrint(
  doc: MatrixDocument,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildEtatsMatricesHtml(doc, locale);
  const title =
    locale === 'fr'
      ? doc.kind === 'complementaire'
        ? 'Matrice complémentaire'
        : 'Matrice initiale'
      : doc.kind === 'complementaire'
        ? 'المصفوفة التكميلية'
        : 'المصفوفة الأولية';
  return openPrintPreview({ html, title, locale, kind: 'etatsMatrices' });
}

/** Open EM — fiche d'engagement. */
export async function openFicheEngagementPrint(
  doc: FicheEngagementDocument,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildFicheEngagementHtml(doc, locale);
  const title = locale === 'fr' ? "Fiche d'engagement" : 'بطاقة الالتزام';
  return openPrintPreview({ html, title, locale, kind: 'ficheEngagement' });
}

/** Open RAP — état modificatif des rappels. */
export async function openRappelPrint(
  doc: RappelDocument,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildRappelHtml(doc, locale);
  const title = locale === 'fr' ? 'État modificatif des rappels' : 'حالة تعديل الرواتب';
  return openPrintPreview({ html, title, locale, kind: 'rappels' });
}

/** Open EFF — état des effectifs. */
export async function openEtatEffectifsPrint(
  doc: EffectifDocument,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildEtatEffectifsHtml(doc, locale);
  const title = locale === 'fr' ? 'État des effectifs' : 'حالة تعداد الموظفين';
  return openPrintPreview({ html, title, locale, kind: 'etatEffectifs' });
}

/** Open حوالة التسوية / Mandat décomptes. */
export async function openMandatDecPrint(
  docs: MandatDocument | MandatDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildMandatHtml(list, locale);
  const title = locale === 'fr' ? 'Mandat de décompte' : 'حوالة التسوية';
  return openPrintPreview({ html, title, locale, kind: 'mandat' });
}

/** Open قائمة التسوية (Etat NV décomptes). */
export async function openSettlementListPrint(
  docs: SettlementListDocument | SettlementListDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildSettlementListHtml(list, locale);
  const title = locale === 'fr' ? 'Liste des décomptes' : 'قائمة التسوية';
  return openPrintPreview({ html, title, locale, kind: 'settlementList' });
}

/** Open Recape S.S NV (settlement SS). */
export async function openSettlementSsPrint(
  docs: SettlementSsDocument | SettlementSsDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildSettlementSsHtml(list, locale);
  const title = locale === 'fr' ? 'SS — décomptes' : 'ضمان اجتماعي — تسوية';
  return openPrintPreview({ html, title, locale, kind: 'settlementSs' });
}

/** Open Recape IRG (settlement). */
export async function openSettlementIrgPrint(
  docs: SettlementIrgDocument | SettlementIrgDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildSettlementIrgHtml(list, locale);
  const title = locale === 'fr' ? 'IRG — décomptes' : 'Recape IRG — تسوية';
  return openPrintPreview({ html, title, locale, kind: 'settlementIrg' });
}

/** Open Virement Aff.S (settlement). */
export async function openSettlementAffSPrint(
  docs: SettlementAffSDocument | SettlementAffSDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildSettlementAffSHtml(list, locale);
  const title = locale === 'fr' ? 'Virement Aff.S' : 'تحويل Aff.S';
  return openPrintPreview({ html, title, locale, kind: 'settlementAffS' });
}

/** Open Aff.S cheque list (qreport083NVV). */
export async function openSettlementAffSChequePrint(
  docs: SettlementAffSChequeDocument | SettlementAffSChequeDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildSettlementAffSChequeHtml(list, locale);
  const title = locale === 'fr' ? 'Chèque Aff.S' : 'شيك Aff.S';
  return openPrintPreview({ html, title, locale, kind: 'settlementAffSCheque' });
}

/** Open Bancaire Aff.S 2 avis (QReport085NVVVV). */
export async function openSettlementAffSBancairePrint(
  docs: SettlementAffSBancaireDocument | SettlementAffSBancaireDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildSettlementAffSBancaireHtml(list, locale);
  const title = locale === 'fr' ? 'Bancaire Aff.S 2' : 'إشعار بنكي Aff.S 2';
  return openPrintPreview({ html, title, locale, kind: 'settlementAffSBancaire' });
}

/** Open selective 0711NV / 0711NVV IFR–mandat recap. */
export async function openSettlement0711Print(
  docs: Settlement0711Document | Settlement0711Document[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;

  const html = buildSettlement0711Html(list, locale);
  const variant = list[0]?.variant ?? '0711NV';
  const title =
    locale === 'fr'
      ? variant === '0711NVV'
        ? 'Recape Aff.S (0711NVV)'
        : 'État IFR (0711NV)'
      : variant === '0711NVV'
        ? 'Recape Aff.S (0711NVV)'
        : 'حالة IFR (0711NV)';
  return openPrintPreview({ html, title, locale, kind: 'settlement0711' });
}

/** Open قائمة الحسابات (r_compte_emp). */
export async function openCompteEmpPrint(
  docs: CompteEmpDocument | CompteEmpDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildCompteEmpHtml(list[0]!, locale);
  const title = locale === 'fr' ? 'Liste des comptes' : 'قائمة الحسابات';
  return openPrintPreview({ html, title, locale, kind: 'compteEmp' });
}

/** Open المنح العائلية (r_allocation). */
export async function openAllocationPrint(
  docs: AllocationDocument | AllocationDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildAllocationHtml(list[0]!, locale);
  const title = locale === 'fr' ? 'Allocations familiales' : 'المنح العائلية';
  return openPrintPreview({ html, title, locale, kind: 'allocation' });
}

/** Open اقتطاعات الخدمات الاجتماعية (r_prelevements). */
export async function openPrelevementsPrint(
  docs: PrelevementsDocument | PrelevementsDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildPrelevementsHtml(list[0]!, locale);
  const title =
    locale === 'fr' ? 'Prélèvements œuvre sociale' : 'اقتطاعات الخدمات الاجتماعية';
  return openPrintPreview({ html, title, locale, kind: 'prelevements' });
}

/** Open شهادة عمل / Attestation de travail (r_travail). */
export async function openAttestationPrint(
  docs: AttestationDocument | AttestationDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildAttestationHtml(list[0]!, locale);
  const title = locale === 'fr' ? 'Attestation de travail' : 'شهادة عمل';
  return openPrintPreview({ html, title, locale, kind: 'attestation' });
}

/** Open قائمة المرسمين / المتعاقدين. */
export async function openListTitContPrint(
  docs: ListTitContDocument | ListTitContDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const doc = list[0]!;
  const html = buildListTitContHtml(doc, locale);
  const title =
    locale === 'fr'
      ? doc.kind === 'contractuel'
        ? 'Liste des contractuels'
        : 'Liste des titulaires'
      : doc.kind === 'contractuel'
        ? 'قائمة المتعاقدين'
        : 'قائمة المرسمين';
  return openPrintPreview({ html, title, locale, kind: 'listTitCont' });
}

/** Open بطاقة موظف / Fiche employé. */
export async function openFicheEmployePrint(
  docs: FicheEmployeDocument | FicheEmployeDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildFicheEmployeHtml(list[0]!, locale);
  const title = locale === 'fr' ? 'Fiche employé' : 'بطاقة موظف';
  return openPrintPreview({ html, title, locale, kind: 'ficheEmploye' });
}

/** Open شهادة خبرة / Attestation d'expérience. */
export async function openExperiencePrint(
  docs: ExperienceDocument | ExperienceDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildExperienceHtml(list[0]!, locale);
  const title = locale === 'fr' ? "Attestation d'expérience" : 'شهادة خبرة';
  return openPrintPreview({ html, title, locale, kind: 'experience' });
}

/** Open جدول الغيابات. */
export async function openListeAbsencePrint(
  docs: ListeAbsenceDocument | ListeAbsenceDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildListeAbsenceHtml(list[0]!, locale);
  const title = locale === 'fr' ? 'Tableau des absences' : 'جدول الغيابات';
  return openPrintPreview({ html, title, locale, kind: 'listeAbsence' });
}

/** Open رخصة إجازة. */
export async function openCongePrint(
  docs: CongeDocument | CongeDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildCongeHtml(list[0]!, locale);
  const title = locale === 'fr' ? 'Autorisation de congé' : 'رخصة إجازة';
  return openPrintPreview({ html, title, locale, kind: 'conge' });
}

export async function openListeMaladiePrint(
  docs: ListeMaladieDocument | ListeMaladieDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildListeMaladieHtml(list[0]!, locale);
  const title = locale === 'fr' ? 'Liste des congés maladie' : 'قائمة العطل المرضية';
  return openPrintPreview({ html, title, locale, kind: 'listeMaladie' });
}

export async function openListeRetraitePrint(
  docs: ListeRetraiteDocument | ListeRetraiteDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildListeRetraiteHtml(list[0]!, locale);
  const title = locale === 'fr' ? 'Liste des retraités' : 'قائمة المتقاعدين';
  return openPrintPreview({ html, title, locale, kind: 'listeRetraite' });
}

export async function openListByRefPrint(
  docs: ListByRefDocument | ListByRefDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildListByRefHtml(list[0]!, locale);
  const title = locale === 'fr' ? 'Liste des agents' : 'قائمة المستخدمين';
  return openPrintPreview({ html, title, locale, kind: 'listByRef' });
}

/**
 * Document / report language — always Arabic by default.
 * Independent of UI language (`paie.lang`): switching the app to Français
 * does not change prints. User must pick Français in the report dialog / page.
 */
export const DEFAULT_PRINT_LOCALE: DocumentLocale = 'ar';

export function loadPrintLocale(
  _fallback: DocumentLocale = DEFAULT_PRINT_LOCALE,
): DocumentLocale {
  // Do not follow UI lang or a sticky FR preference — every new report opens in AR.
  return DEFAULT_PRINT_LOCALE;
}

export function savePrintLocale(locale: DocumentLocale): void {
  // Keep last explicit choice for debugging only; loadPrintLocale ignores it so
  // UI language switches never bleed into the next report open.
  try {
    localStorage.setItem(PRINT_LOCALE_KEY, locale);
  } catch {
    /* ignore */
  }
}
