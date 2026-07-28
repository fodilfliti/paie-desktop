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
  type BulletinDocument,
  type CnasDocument,
  type CosDocument,
  type DecompteDocument,
  type DocumentLocale,
  type MandatDocument,
} from '@paie/shared';

export type { DocumentLocale };

export {
  buildDecompteHtml,
  buildBulletinHtml,
  buildMandatHtml,
  buildCnasHtml,
  buildCosHtml,
};

const PRINT_PAYLOAD_KEY = 'ojor.print.payload';
const PRINT_LOCALE_KEY = 'ojor.printDocumentLocale';
const IFRAME_ID = 'ojor-decompte-print-frame';
const PRINT_WINDOW_LABEL = 'print';

export interface PrintPayload {
  html: string;
  title: string;
  locale: DocumentLocale;
  kind: 'decompte' | 'bulletin' | 'mandat' | 'cnas' | 'cos';
}

export function storePrintPayload(payload: PrintPayload): void {
  try {
    localStorage.setItem(PRINT_PAYLOAD_KEY, JSON.stringify(payload));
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
  doc.write(html);
  doc.close();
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

function printViaBrowserWindow(html: string, title: string): boolean {
  const popup = window.open('', '_blank', 'width=920,height=1100');
  if (!popup) return false;
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  popup.document.title = title;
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
