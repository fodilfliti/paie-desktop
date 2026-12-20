/**
 * Large-print overrides for the two treasury reports read by the comptable
 * (R1 بيان الراتب, R2 حوالة الدفع T1). Treasury readers have eyesight problems and
 * the dot-matrix output is thin, so: header data ×1.5, bolder text, bigger key
 * figures, roomier total rows, amount-in-words 22px.
 *
 * Both reports are laid out in the design box below and are zoomed to the real
 * paper by `pageGeometry` (see `PageDesign`), so sizes here are design sizes.
 * Append AFTER the report's own CSS (same specificity, later wins).
 */

/**\n * Design box (printable mm) of the large-print reports: wider and taller than A3 so the\n * 20-column list (20-digit account, big numbers) fits at design size; zoomed onto the paper.\n */
export const TRESOR_LARGE_PRINT_DESIGN = { widthMm: 452, heightMm: 335 } as const;

export const TRESOR_LARGE_PRINT_CSS = `
/* ===== LARGE PRINT (comptable): header ×1.5, bolder, amount-in-words 22px ===== */
.meta-kv, .hdr-row .meta-kv { font-size: 13.5pt; line-height: 1.35; }
.meta-kv .kv { margin: 0 0 2px; }
.meta-kv .k, .meta-kv .v { font-weight: 700; }
.hdr-row table.mid2,
.hdr-row table.box2 { width: 112mm; font-size: 13.5pt; }
.hdr-row table.lolf3 { width: 150mm; font-size: 13.5pt; }
.hdr-row table.mid2 td,
.hdr-row table.box2 td,
.hdr-row table.lolf3 th,
.hdr-row table.lolf3 td {
  padding: 1.4mm 2mm;
  font-weight: 600;
  line-height: 1.2;
}
.hdr-row table.lolf3 th { font-size: 13pt; }
.hdr-row table.mid2 td.lab,
.hdr-row table.box2 td.lab,
.hdr-row table.lolf3 th { font-weight: 700; }
/* Titles + government header: republic AR/FR +2px, form title and sub-title much bigger. */
.hdr-text .republic { font-size: calc(11pt + 6px); }
.top .republic { font-size: calc(12pt + 6px); }
.hdr-text .republic-fr { font-size: calc(9pt + 6px); }
.top .republic-fr { font-size: calc(9.5pt + 6px); }
.hdr-text .t1, .top .form-id { font-size: 20pt; font-weight: 700; margin-top: 3px; }
.hdr-text .t2, .top .scope { font-size: 14pt; font-weight: 600; margin-top: 2px; }
.words { font-size: 22px; line-height: 1.35; }
`.trim();
