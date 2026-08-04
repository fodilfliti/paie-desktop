/**
 * Open تفصيل الحساب in a separate Tauri WebviewWindow (FastReport-style).
 * Browser fallback: window.open → hidden iframe if blocked.
 */
import {
  buildDecompteHtml,
  buildBulletinHtml,
  buildMandatHtml,
  buildCnasHtml,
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
  type AllocationDocument,
  type AttestationDocument,
  type BulletinDocument,
  type CnasDocument,
  type CompteEmpDocument,
  type CongeDocument,
  type CosDocument,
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
} from '@paie/shared';

export type { DocumentLocale };

export {
  buildDecompteHtml,
  buildBulletinHtml,
  buildMandatHtml,
  buildCnasHtml,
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
const IFRAME_ID = 'ojor-decompte-print-frame';
const PRINT_WINDOW_LABEL = 'print';

export interface PrintPayload {
  html: string;
  title: string;
  locale: DocumentLocale;
  /** Report kind id (decompte, bulletin, mandat, …) */
  kind: string;
  /** FR3 filename for field overlay calibration (P0). */
  fr3OverlayKey?: string | null;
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
 * Print uses @page margins — body padding must be 0 when printing.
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
  html, body { background: #fff !important; }
  body { padding: 0 !important; }
  .fr3-overlay { display: none !important; }
}
</style>
`;

/**
 * Strip document title so Chromium print header does not show
 * "تفصيل الحساب · localhost:1420/#print".
 * Also inject screen-only preview padding (does not change printed @page margins).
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
  if (!/data-ojor-preview-pad/.test(out)) {
    if (/<\/head>/i.test(out)) {
      out = out.replace(/<\/head>/i, `${PREVIEW_SCREEN_CSS}</head>`);
    } else if (/<body[\s>]/i.test(out)) {
      out = out.replace(/<body([^>]*)>/i, `<body$1>${PREVIEW_SCREEN_CSS}`);
    } else {
      out = `${PREVIEW_SCREEN_CSS}${out}`;
    }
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

  return out;
}

export function storePrintPayload(payload: PrintPayload): void {
  try {
    const full: PrintPayload = {
      ...payload,
      fr3OverlayKey:
        payload.fr3OverlayKey ?? PRINT_KIND_FR3_OVERLAY[payload.kind] ?? null,
    };
    localStorage.setItem(PRINT_PAYLOAD_KEY, JSON.stringify(full));
  } catch {
    /* ignore quota */
  }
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

export function clearPrintPayload(): void {
  try {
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

function ensurePrintFrame(): HTMLIFrameElement {
  let frame = document.getElementById(IFRAME_ID) as HTMLIFrameElement | null;
  if (!frame) {
    frame = document.createElement('iframe');
    frame.id = IFRAME_ID;
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText =
      'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
    document.body.appendChild(frame);
  }
  return frame;
}

function printViaIframe(html: string): boolean {
  const frame = ensurePrintFrame();
  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  if (!win || !doc) return false;
  doc.open();
  doc.write(preparePrintHtml(html));
  doc.close();
  try {
    doc.title = '';
  } catch {
    /* ignore */
  }
  const trigger = () => {
    try {
      win.focus();
      win.print();
    } catch {
      /* ignore */
    }
  };
  if (doc.readyState === 'complete') {
    setTimeout(trigger, 50);
  } else {
    frame.onload = () => setTimeout(trigger, 50);
  }
  return true;
}

function printViaBrowserWindow(html: string, _title: string): boolean {
  const popup = window.open('', '_blank', 'width=920,height=1100');
  if (!popup) return false;
  popup.document.open();
  popup.document.write(preparePrintHtml(html));
  popup.document.close();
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
  return true;
}

async function openTauriPrintWindow(title: string): Promise<boolean> {
  try {
    const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow');
    const existing = await WebviewWindow.getByLabel(PRINT_WINDOW_LABEL);
    if (existing) {
      try {
        await existing.close();
      } catch {
        /* ignore */
      }
      // brief pause so label can be reused
      await new Promise((r) => setTimeout(r, 80));
    }
    const w = new WebviewWindow(PRINT_WINDOW_LABEL, {
      url: printPageUrl(),
      title,
      width: title.includes('Mandat') || title.includes('حوالة') ? 1200 : 920,
      height: title.includes('Mandat') || title.includes('حوالة') ? 900 : 1100,
      resizable: true,
      focus: true,
      center: true,
    });
    return await new Promise<boolean>((resolve) => {
      const ok = () => resolve(true);
      const fail = () => resolve(false);
      w.once('tauri://created', ok);
      w.once('tauri://error', fail);
      setTimeout(() => resolve(true), 1500);
    });
  } catch {
    return false;
  }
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
  storePrintPayload({ html, title, locale, kind: 'decompte' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'bulletin' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'mandat' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'mandat' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'rendementList' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'cnas' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'cos' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'paieList' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
    locale === 'fr' ? 'Mandat récap Trésorerie' : 'حوالة ملخص الخزينة';
  storePrintPayload({ html, title, locale, kind: 'tresorRecap' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
}

/** Open DECL1 — 301 bis IRG list. */
export async function openDeclaration301Print(
  doc: Declaration301Document,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildDeclaration301Html(doc, locale);
  const title = locale === 'fr' ? 'État IRG 301 bis' : 'حالة IRG 301 مكرر';
  storePrintPayload({ html, title, locale, kind: 'decl301' });
  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }
  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
}

/** Open DECL3 — G50 IRG remittance. */
export async function openDeclarationG50Print(
  doc: DeclarationG50Document,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildDeclarationG50Html(doc, locale);
  const title = locale === 'fr' ? 'Récap IRG G50' : 'ملخص IRG G50';
  storePrintPayload({ html, title, locale, kind: 'declG50' });
  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }
  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
}

/** Open DECL2 — DAS annuelle summary. */
export async function openDeclarationDasPrint(
  doc: DeclarationDasDocument,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildDeclarationDasHtml(doc, locale);
  const title = locale === 'fr' ? 'DAS annuelle' : 'التصريح السنوي DAS';
  storePrintPayload({ html, title, locale, kind: 'declDas' });
  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }
  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'etatsMatrices' });
  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }
  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
}

/** Open EM — fiche d'engagement. */
export async function openFicheEngagementPrint(
  doc: FicheEngagementDocument,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildFicheEngagementHtml(doc, locale);
  const title = locale === 'fr' ? "Fiche d'engagement" : 'بطاقة الالتزام';
  storePrintPayload({ html, title, locale, kind: 'ficheEngagement' });
  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }
  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
}

/** Open RAP — état modificatif des rappels. */
export async function openRappelPrint(
  doc: RappelDocument,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildRappelHtml(doc, locale);
  const title = locale === 'fr' ? 'État modificatif des rappels' : 'حالة تعديل الرواتب';
  storePrintPayload({ html, title, locale, kind: 'rappels' });
  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }
  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
}

/** Open EFF — état des effectifs. */
export async function openEtatEffectifsPrint(
  doc: EffectifDocument,
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const html = buildEtatEffectifsHtml(doc, locale);
  const title = locale === 'fr' ? 'État des effectifs' : 'حالة تعداد الموظفين';
  storePrintPayload({ html, title, locale, kind: 'etatEffectifs' });
  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }
  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'mandat' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'settlementList' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'settlementSs' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'settlementIrg' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'settlementAffS' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'settlementAffSCheque' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'settlementAffSBancaire' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'settlement0711' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'compteEmp' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'allocation' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'prelevements' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'attestation' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'listTitCont' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'ficheEmploye' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'experience' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'listeAbsence' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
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
  storePrintPayload({ html, title, locale, kind: 'conge' });

  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }

  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
}

export async function openListeMaladiePrint(
  docs: ListeMaladieDocument | ListeMaladieDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildListeMaladieHtml(list[0]!, locale);
  const title = locale === 'fr' ? 'Liste des congés maladie' : 'قائمة العطل المرضية';
  storePrintPayload({ html, title, locale, kind: 'listeMaladie' });
  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }
  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
}

export async function openListeRetraitePrint(
  docs: ListeRetraiteDocument | ListeRetraiteDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildListeRetraiteHtml(list[0]!, locale);
  const title = locale === 'fr' ? 'Liste des retraités' : 'قائمة المتقاعدين';
  storePrintPayload({ html, title, locale, kind: 'listeRetraite' });
  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }
  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
}

export async function openListByRefPrint(
  docs: ListByRefDocument | ListByRefDocument[],
  locale: DocumentLocale = 'ar',
): Promise<boolean> {
  const list = Array.isArray(docs) ? docs : [docs];
  if (list.length === 0) return false;
  const html = buildListByRefHtml(list[0]!, locale);
  const title = locale === 'fr' ? 'Liste des agents' : 'قائمة المستخدمين';
  storePrintPayload({ html, title, locale, kind: 'listByRef' });
  if (isTauriRuntime()) {
    const ok = await openTauriPrintWindow(title);
    if (ok) return true;
  }
  if (printViaBrowserWindow(html, title)) return true;
  return printViaIframe(html);
}

export function loadPrintLocale(fallback: DocumentLocale = 'ar'): DocumentLocale {
  try {
    const v = localStorage.getItem(PRINT_LOCALE_KEY);
    if (v === 'ar' || v === 'fr') return v;
  } catch {
    /* ignore */
  }
  return fallback;
}

export function savePrintLocale(locale: DocumentLocale): void {
  try {
    localStorage.setItem(PRINT_LOCALE_KEY, locale);
  } catch {
    /* ignore */
  }
}
