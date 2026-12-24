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

/**
 * Print `.page` min-height = printable height minus this slack. A page exactly as
 * tall as the printable area overflows by sub-pixel rounding and Chromium emits a
 * blank page after every `break-after: page`.
 */
export const PRINT_MIN_HEIGHT_SLACK_MM = 1;

/** A3 landscape sheet 420×297 − 10mm margins. */
export const A3_PRINTABLE = { widthMm: 400, heightMm: 277 } as const;

/** A4 portrait 210×297 − 10mm margins. */
export const A4_PORTRAIT_PRINTABLE = { widthMm: 190, heightMm: 277 } as const;

/** A4 landscape 297×210 − 10mm margins. */
export const A4_LANDSCAPE_PRINTABLE = { widthMm: 277, heightMm: 190 } as const;

/** Mandat FR3 sheet 320×320 − L/R 25 − T/B 10 → printable 270×300. */
export const MANDAT_320_PRINTABLE = { widthMm: 270, heightMm: 300 } as const;

/**
 * Wide continuous fanfold (Epson LQ-2080 / tractor) = Windows "US Std Fanfold":
 * 14⅞″ × 11″ = 377.8 × 279.4 mm, fed wide-side first. Windows form is Portrait with
 * width > height — do not send Landscape or the driver rotates the data.
 * (Kind id stays `continuous-15x11` for saved prefs.)
 */
export const CONTINUOUS_15X11_SHEET = { widthMm: 377.8, heightMm: 279.4 } as const;
/** 377.8×279.4 − margins T/B 10, L 8, R 32 (LQ-2080 hardware: 345.3 mm printable width). */
export const CONTINUOUS_15X11_PRINTABLE = { widthMm: 337.8, heightMm: 259.4 } as const;

export type PrintPageKind =
  | 'a3-landscape'
  | 'a4-portrait'
  | 'a4-landscape'
  | 'continuous-15x11'
  | 'mandat-320';

/** Paper forms a report can be printed on (user choice in preview / settings). */
export const PRINT_PAPER_FORMS: {
  kind: PrintPageKind;
  labelAr: string;
  labelFr: string;
}[] = [
  // French paper terms in both UI languages (familiar to Algerian accountants).
  { kind: 'a4-portrait', labelAr: 'A4 Portrait', labelFr: 'A4 Portrait' },
  { kind: 'a4-landscape', labelAr: 'A4 Paysage', labelFr: 'A4 Paysage' },
  { kind: 'a3-landscape', labelAr: 'A3 Paysage', labelFr: 'A3 Paysage' },
  {
    kind: 'continuous-15x11',
    labelAr: 'Papier continu / Listing 15×11 (LQ-2080)',
    labelFr: 'Papier continu / Listing 15×11 (LQ-2080)',
  },
];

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
  if (kind === 'continuous-15x11') {
    // EPSON LQ-2080 (136 col): driver printable area is only 345.3 mm of the
    // 377.8 mm sheet (left 3.1 mm, right 29.4 mm unprintable) — anything laid
    // out beyond ~348 mm from the left edge is clipped (name column, header labels).
    return { top: 10, right: 32, bottom: 10, left: 8 };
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
  if (kind === 'continuous-15x11') return { ...CONTINUOUS_15X11_SHEET };
  if (kind === 'mandat-320') return { widthMm: 320, heightMm: 320 };
  return { widthMm: 210, heightMm: 297 };
}

function pageSizeCss(kind: PrintPageKind): string {
  if (kind === 'a3-landscape') return 'A3 landscape';
  if (kind === 'a4-landscape') return 'A4 landscape';
  if (kind === 'continuous-15x11') {
    return `${CONTINUOUS_15X11_SHEET.widthMm}mm ${CONTINUOUS_15X11_SHEET.heightMm}mm`;
  }
  if (kind === 'mandat-320') return '320mm 320mm';
  return 'A4 portrait';
}

function printable(kind: PrintPageKind): { widthMm: number; heightMm: number } {
  if (kind === 'a3-landscape') return A3_PRINTABLE;
  if (kind === 'a4-landscape') return A4_LANDSCAPE_PRINTABLE;
  if (kind === 'continuous-15x11') return CONTINUOUS_15X11_PRINTABLE;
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

/** In-page `n / total` — bottom of the printable `.page` box (not mid-sheet). */
export const PRINT_PAGE_NUM_CSS = `
.ojor-pn {
  position: absolute;
  left: 0;
  bottom: 0;
  z-index: 5;
  font-family: Arial, "Segoe UI", Tahoma, sans-serif;
  font-size: calc(8pt + 2px);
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

  // Support independent page counters per `data-pn-group="..."` (e.g. global 1/1 + detail 1/N).
  const groupOf = (open: string): string => {
    const m = /\bdata-pn-group\s*=\s*["']([^"']+)["']/i.exec(open);
    return m ? m[1]! : '';
  };
  const totals = new Map<string, number>();
  for (const open of matches) {
    const g = groupOf(open);
    totals.set(g, (totals.get(g) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  let out = html.replace(pageOpen, (open) => {
    const g = groupOf(open);
    const total = totals.get(g)!;
    const n = (seen.get(g) ?? 0) + 1;
    seen.set(g, n);
    if (total <= 1) return open;
    return `${open}<div class="ojor-pn" aria-hidden="true">${n} / ${total}</div>`;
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
  /*
   * Keep the same printable box as screen preview. min-height:auto collapses
   * short landscape pages so .ojor-pn sits mid-sheet (~80% empty below).
   * G50A already fills the box — same geometry, no special case.
   */
  .page {
    position: relative;
    box-sizing: border-box;
    width: ${widthMm}mm !important;
    max-width: 100%;
    min-height: ${heightMm - PRINT_MIN_HEIGHT_SLACK_MM}mm !important;
    margin: 0 !important;
    padding: 0 !important;
    box-shadow: none !important;
    overflow: visible;
  }
  /* Prefer one sheet per .page section; lists still chunk in JS (15/page). */
  .page.break {
    break-after: page;
    page-break-after: always;
  }
}
`.trim();
}

const GEO_START = '/*OJOR-GEO-START*/';
const GEO_END = '/*OJOR-GEO-END*/';

/**
 * Layout box (printable mm) a report is designed for. Default = A3 landscape
 * printable (400×277). Large-print reports declare a taller box.
 */
export interface PageDesign {
  widthMm: number;
  heightMm: number;
}

const DESIGN_RE = /\/\*OJOR-DESIGN:(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)\*\//;

function designMarker(design?: PageDesign): string {
  if (!design) return '';
  return `/*OJOR-DESIGN:${design.widthMm}x${design.heightMm}*/`;
}

/** Combined `@page` + screen/print page box CSS (marked so paper form can be swapped). */
export function pageGeometryCss(kind: PrintPageKind, design?: PageDesign): string {
  const marker = designMarker(design);
  // Fixed-geometry reports (no design box) are never zoomed here; the A3 default
  // design only applies when `retargetPageGeometry` moves a wide report elsewhere.
  const fit = design ? fitToPaperCss(kind, design) : '';
  return `${GEO_START}\n${marker}\n${pageAtRules(kind)}\n${pageBoxCss(kind)}\n${fit}\n${GEO_END}`;
}

/**
 * Swap the paper form of an already-built report (`@page size`, printable box).
 * No-op when the HTML has no `pageGeometryCss` block.
 */
export function retargetPageGeometry(html: string, kind: PrintPageKind): string {
  const a = html.indexOf(GEO_START);
  const b = html.indexOf(GEO_END);
  if (a < 0 || b < a) return html;
  const m = DESIGN_RE.exec(html.slice(a, b));
  const design = m ? { widthMm: Number(m[1]), heightMm: Number(m[2]) } : undefined;
  return (
    html.slice(0, a) +
    `${GEO_START}\n${designMarker(design)}\n${pageAtRules(kind)}\n${pageBoxCss(kind)}\n${fitToPaperCss(kind, design)}\n` +
    html.slice(b)
  );
}

/**
 * Wide reports are laid out for a design box (default A3 landscape printable,
 * 400×277 mm: header = meta + identity + LOLF tables, 20 columns, 48 mm name
 * column). On another sheet they must be scaled, not reflowed — otherwise the
 * header labels and the first (name) column are cut off. Returns 1 when the
 * design box already fits.
 */
export function fitScaleFor(kind: PrintPageKind, design: PageDesign = A3_PRINTABLE): number {
  const p = printable(kind);
  const k = Math.min(p.widthMm / design.widthMm, p.heightMm / design.heightMm, 1);
  return Math.round(k * 10000) / 10000;
}

/**
 * CSS that zooms the design box onto the target printable box. The page box is
 * `printable / k` wide so the zoomed page fills the sheet exactly.
 */
export function fitToPaperCss(kind: PrintPageKind, design: PageDesign = A3_PRINTABLE): string {
  const k = fitScaleFor(kind, design);
  if (k >= 1) return '';
  const p = printable(kind);
  const inv = Math.round((1 / k) * 10000) / 10000;
  const w = Math.round((p.widthMm / k) * 100) / 100;
  const minH = Math.round(((p.heightMm - PRINT_MIN_HEIGHT_SLACK_MM) / k) * 100) / 100;
  return `/* fit design box -> ${kind} (scale ${k}) */
.page {
  width: ${w}mm !important;
  max-width: none !important;
  min-height: ${minH}mm !important;
  zoom: ${k};
}
.ojor-pn { zoom: ${inv}; }`;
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
  if (kind === 'continuous-15x11') {
    return fr
      ? `Impression : papier continu « US Std Fanfold » (14⅞×11 po), mode Portrait dans le pilote (${marginNote}).`
      : `للطباعة: ورق مستمر « US Std Fanfold » (14⅞×11 بوصة)، وضع عمودي في تعريف الطابعة (${marginNote}).`;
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
