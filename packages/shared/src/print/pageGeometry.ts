/**
 * Shared FR3 print page geometry baseline.
 * Margins 10mm (FastReport default). A3 landscape printable ≈ 400×277mm.
 * WebView2 may ignore @page size — print hints tell the user to pick paper.
 */

export const PRINT_MARGIN_MM = 10;

/** A3 landscape sheet 420×297 − 10mm margins. */
export const A3_PRINTABLE = { widthMm: 400, heightMm: 277 } as const;

/** A4 portrait 210×297 − 10mm margins. */
export const A4_PORTRAIT_PRINTABLE = { widthMm: 190, heightMm: 277 } as const;

/** A4 landscape 297×210 − 10mm margins. */
export const A4_LANDSCAPE_PRINTABLE = { widthMm: 277, heightMm: 190 } as const;

export type PrintPageKind = 'a3-landscape' | 'a4-portrait' | 'a4-landscape';

export type PrintLocale = 'ar' | 'fr';

function pageSizeCss(kind: PrintPageKind): string {
  if (kind === 'a3-landscape') return 'A3 landscape';
  if (kind === 'a4-landscape') return 'A4 landscape';
  return 'A4 portrait';
}

function printable(kind: PrintPageKind): { widthMm: number; heightMm: number } {
  if (kind === 'a3-landscape') return A3_PRINTABLE;
  if (kind === 'a4-landscape') return A4_LANDSCAPE_PRINTABLE;
  return A4_PORTRAIT_PRINTABLE;
}

/** `@page { size: …; margin: 10mm; }` */
export function pageAtRules(kind: PrintPageKind): string {
  return `@page { size: ${pageSizeCss(kind)}; margin: ${PRINT_MARGIN_MM}mm; }`;
}

/**
 * Screen `.page` fixed box + `.print-hint`; print resets width and hides hint.
 * Callers keep their own body fonts / table rules.
 */
export function pageBoxCss(kind: PrintPageKind): string {
  const { widthMm, heightMm } = printable(kind);
  return `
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
    width: ${widthMm}mm;
    min-height: ${heightMm}mm;
    margin: 0 auto 6mm;
    padding: 3mm;
    background: #fff;
    box-shadow: 0 1px 6px rgba(0,0,0,.28);
  }
}
@media print {
  body { background: #fff !important; padding: 0 !important; }
  .print-hint { display: none !important; }
  .page {
    width: auto !important;
    min-height: auto !important;
    margin: 0 !important;
    padding: 0 !important;
    box-shadow: none !important;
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
  if (kind === 'a3-landscape') {
    return fr
      ? `Impression : choisir A3 + Paysage dans la boîte de dialogue (marge ${PRINT_MARGIN_MM} mm).`
      : `للطباعة: اختر A3 وأفقي في نافذة الطباعة (هامش ${PRINT_MARGIN_MM} مم).`;
  }
  if (kind === 'a4-landscape') {
    return fr
      ? `Impression : choisir A4 + Paysage (marge ${PRINT_MARGIN_MM} mm).`
      : `للطباعة: اختر A4 وأفقي (هامش ${PRINT_MARGIN_MM} مم).`;
  }
  return fr
    ? `Impression : choisir A4 + Portrait (marge ${PRINT_MARGIN_MM} mm).`
    : `للطباعة: اختر A4 وعمودي (هامش ${PRINT_MARGIN_MM} مم).`;
}

/** Escaped hint block for HTML body (hidden on print via CSS). */
export function printPaperHintHtml(locale: PrintLocale, kind: PrintPageKind): string {
  const text = printPaperHintText(locale, kind)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<div class="print-hint">${text}</div>`;
}
