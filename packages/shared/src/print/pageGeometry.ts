/**
 * Shared FR3 print page geometry baseline.
 * Default margins 10mm. A3 landscape printable ≈ 400×277mm.
 * Mandat (حوالة): custom 320×320 landscape, margins 10/25/10/25 (FR3).
 * WebView2 may ignore @page size — print hints tell the user to pick paper.
 *
 * Use real `@page` margins (not body padding) so page 2+ keep a top inset.
 * Page numbers are stamped on each `.page` via `stampPrintPageNumbers` (WebView2
 * Print / ShowPrintUI often skip CSS `@page` margin-box `counter(page)`).
 * Keep all margins at 10mm so list reports do not spill to an extra sheet.
 */

export const PRINT_MARGIN_MM = 10;

/** A3 landscape sheet 420×297 − 10mm margins. */
export const A3_PRINTABLE = { widthMm: 400, heightMm: 277 } as const;

/** A4 portrait 210×297 − 10mm margins. */
export const A4_PORTRAIT_PRINTABLE = { widthMm: 190, heightMm: 277 } as const;

/** A4 landscape 297×210 − 10mm margins. */
export const A4_LANDSCAPE_PRINTABLE = { widthMm: 277, heightMm: 190 } as const;

/** Mandat FR3 sheet 320×320 − L/R 25 − T/B 10 → printable 270×300. */
export const MANDAT_320_PRINTABLE = { widthMm: 270, heightMm: 300 } as const;

export type PrintPageKind =
  | 'a3-landscape'
  | 'a4-portrait'
  | 'a4-landscape'
  | 'mandat-320';

export type PrintLocale = 'ar' | 'fr';

export interface PageMarginsMm {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

function marginsFor(kind: PrintPageKind): PageMarginsMm {
  // Keep bottom = top (10mm). A larger bottom for page numbers steals content
  // height and can push بيان الراتب / last boxes onto an extra blank page.
  if (kind === 'mandat-320') {
    return { top: 10, right: 25, bottom: 10, left: 25 };
  }
  return {
    top: PRINT_MARGIN_MM,
    right: PRINT_MARGIN_MM,
    bottom: PRINT_MARGIN_MM,
    left: PRINT_MARGIN_MM,
  };
}

function sheetMm(kind: PrintPageKind): { widthMm: number; heightMm: number } {
  if (kind === 'a3-landscape') return { widthMm: 420, heightMm: 297 };
  if (kind === 'a4-landscape') return { widthMm: 297, heightMm: 210 };
  if (kind === 'mandat-320') return { widthMm: 320, heightMm: 320 };
  return { widthMm: 210, heightMm: 297 };
}

function pageSizeCss(kind: PrintPageKind): string {
  if (kind === 'a3-landscape') return 'A3 landscape';
  if (kind === 'a4-landscape') return 'A4 landscape';
  if (kind === 'mandat-320') return '320mm 320mm';
  return 'A4 portrait';
}

function printable(kind: PrintPageKind): { widthMm: number; heightMm: number } {
  if (kind === 'a3-landscape') return A3_PRINTABLE;
  if (kind === 'a4-landscape') return A4_LANDSCAPE_PRINTABLE;
  if (kind === 'mandat-320') return MANDAT_320_PRINTABLE;
  return A4_PORTRAIT_PRINTABLE;
}

function marginCss(kind: PrintPageKind): string {
  const m = marginsFor(kind);
  if (m.top === m.right && m.right === m.bottom && m.bottom === m.left) {
    return `${m.top}mm`;
  }
  return `${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm`;
}

/**
 * Clear Chromium auto header/footer slots. Real page numbers are stamped on
 * `.page` (see `stampPrintPageNumbers`) — margin-box counters are unreliable
 * on WebView2 Print / ShowPrintUI.
 */
function pageMarginBoxesCss(): string {
  return `
  @top-left { content: none; }
  @top-center { content: none; }
  @top-right { content: none; }
  @bottom-left { content: none; }
  @bottom-center { content: none; }
  @bottom-right { content: none; }`;
}

/** In-page `n / total` — reliable under WebView2 print (auto + one-by-one). */
export const PRINT_PAGE_NUM_CSS = `
.ojor-pn {
  position: absolute;
  left: 0;
  bottom: 1mm;
  z-index: 5;
  font-family: Arial, "Segoe UI", Tahoma, sans-serif;
  font-size: 8pt;
  line-height: 1;
  color: #333;
  pointer-events: none;
  user-select: none;
}
`.trim();

/**
 * Stamp `i / n` into each `.page` / `section.page` / `div.page`.
 * Idempotent (`data-ojor-pn-stamped`).
 */
export function stampPrintPageNumbers(html: string): string {
  if (/data-ojor-pn-stamped/i.test(html)) return html;

  const pageOpen =
    /<(section|div)\b([^>]*\bclass\s*=\s*["'][^"']*\bpage\b[^"']*["'][^>]*)>/gi;
  const matches = html.match(pageOpen);
  if (!matches || matches.length === 0) return html;

  const total = matches.length;
  let i = 0;
  let out = html.replace(pageOpen, (open) => {
    i += 1;
    return `${open}<div class="ojor-pn" aria-hidden="true">${i} / ${total}</div>`;
  });

  const style = `<style data-ojor-pn-css>${PRINT_PAGE_NUM_CSS}</style>`;
  if (!/data-ojor-pn-css/i.test(out)) {
    if (/<\/head>/i.test(out)) {
      out = out.replace(/<\/head>/i, `${style}</head>`);
    } else if (/<body\b/i.test(out)) {
      out = out.replace(/<body([^>]*)>/i, `<body$1>${style}`);
    } else {
      out = `${style}${out}`;
    }
  }

  if (/<html\b/i.test(out)) {
    out = out.replace(/<html\b/i, '<html data-ojor-pn-stamped');
  } else {
    out = `<!-- data-ojor-pn-stamped -->${out}`;
  }
  return out;
}

/** `@page { size: …; margin: …; …footer page n… }` — margins apply on every sheet. */
export function pageAtRules(kind: PrintPageKind): string {
  return `@page {
  size: ${pageSizeCss(kind)};
  margin: ${marginCss(kind)};
${pageMarginBoxesCss()}
}`;
}

/**
 * Screen `.page` fixed box + `.print-hint`; print resets width and hides hint.
 * Callers keep their own body fonts / table rules.
 */
export function pageBoxCss(kind: PrintPageKind): string {
  const { widthMm, heightMm } = printable(kind);
  return `
${PRINT_PAGE_NUM_CSS}
.print-hint {
  display: none;
  margin: 0 0 6mm;
  padding: 3mm 4mm;
  border: 1px solid #7a8fa3;
  background: #eef2f7;
  font-size: 9pt;
  font-weight: 600;
  text-align: center;
}
@media screen {
  body { background: #b8c4d0; padding: 6mm; }
  .print-hint {
    display: block;
    max-width: ${widthMm}mm;
    margin-left: auto;
    margin-right: auto;
  }
  .page {
    position: relative;
    width: ${widthMm}mm;
    min-height: ${heightMm}mm;
    margin: 0 auto 6mm;
    padding: 3mm;
    background: #fff;
    box-shadow: 0 1px 6px rgba(0,0,0,.28);
  }
}
@media print {
  body { background: #fff !important; padding: 0 !important; margin: 0 !important; }
  .print-hint { display: none !important; }
  .page {
    position: relative;
    width: auto !important;
    min-height: auto !important;
    margin: 0 !important;
    padding: 0 !important;
    box-shadow: none !important;
  }
  /* Prefer one sheet per .page section; lists still chunk in JS (15/page). */
  .page.break {
    break-after: page;
    page-break-after: always;
  }
}
`.trim();
}

/** Combined `@page` + screen/print page box CSS. */
export function pageGeometryCss(kind: PrintPageKind): string {
  return `${pageAtRules(kind)}\n${pageBoxCss(kind)}`;
}

export function printPaperHintText(locale: PrintLocale, kind: PrintPageKind): string {
  const fr = locale === 'fr';
  const m = marginsFor(kind);
  const marginNote =
    m.left === m.right && m.top === m.bottom && m.left === m.top
      ? fr
        ? `marge ${m.top} mm`
        : `هامش ${m.top} مم`
      : fr
        ? `marges H/B ${m.top} mm, G/D ${m.left} mm`
        : `هوامش أعلى/أسفل ${m.top} مم، يمين/يسار ${m.left} مم`;

  if (kind === 'a3-landscape') {
    return fr
      ? `Impression : papier continu Trésor / A3 + Paysage (${marginNote}).`
      : `للطباعة: ورق مستمر للخزينة / A3 وأفقي (${marginNote}).`;
  }
  if (kind === 'a4-landscape') {
    return fr
      ? `Impression : choisir A4 + Paysage (${marginNote}).`
      : `للطباعة: اختر A4 وأفقي (${marginNote}).`;
  }
  if (kind === 'mandat-320') {
    const sheet = sheetMm(kind);
    return fr
      ? `Impression : papier ${sheet.widthMm}×${sheet.heightMm} mm (حوالة) — ${marginNote}. Si absent: format personnalisé.`
      : `للطباعة: ورق ${sheet.widthMm}×${sheet.heightMm} مم (حوالة) — ${marginNote}. إن لم يوجد: مقاس مخصص.`;
  }
  return fr
    ? `Impression : choisir A4 + Portrait (${marginNote}).`
    : `للطباعة: اختر A4 وعمودي (${marginNote}).`;
}

/** Escaped hint block for HTML body (hidden on print via CSS). */
export function printPaperHintHtml(locale: PrintLocale, kind: PrintPageKind): string {
  const text = printPaperHintText(locale, kind)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<div class="print-hint">${text}</div>`;
}

export { marginsFor as printMarginsFor, sheetMm as printSheetMm };
