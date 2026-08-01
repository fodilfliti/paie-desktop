/**
 * Parse FastReport `.fr3` page meta and field boxes.
 * PaperWidth/Height and margins are millimetres.
 * Memo/Shape Left/Top/Width/Height are FR pixels (96 dpi) → mm via frUnitsToMm.
 */

/** FastReport design units → mm (96 units = 1 inch). */
export function frUnitsToMm(units: number): number {
  return (units * 25.4) / 96;
}

/** FR3 uses French decimal commas: "453,5436" → 453.5436 */
export function parseFrNumber(raw: string | undefined | null): number | null {
  if (raw == null || raw === '') return null;
  const n = Number(String(raw).trim().replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export interface Fr3PageMeta {
  paperWidthMm: number;
  paperHeightMm: number;
  landscape: boolean;
  leftMarginMm: number;
  rightMarginMm: number;
  topMarginMm: number;
  bottomMarginMm: number;
}

export interface Fr3FieldBox {
  name: string;
  kind: 'memo' | 'shape';
  leftMm: number;
  topMm: number;
  widthMm: number;
  heightMm: number;
  text?: string;
}

const PAGE_RE =
  /<TfrxReportPage\b([^>]*)>/i;
const ATTR_RE = /(\w+(?:\.\w+)*)="([^"]*)"/g;

function attrsFromTag(tagInner: string): Record<string, string> {
  const out: Record<string, string> = {};
  ATTR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTR_RE.exec(tagInner))) {
    out[m[1]] = m[2];
  }
  return out;
}

export function parseFr3PageMeta(xml: string): Fr3PageMeta | null {
  const m = xml.match(PAGE_RE);
  if (!m) return null;
  const a = attrsFromTag(m[1]);
  const paperWidthMm = parseFrNumber(a.PaperWidth) ?? 210;
  const paperHeightMm = parseFrNumber(a.PaperHeight) ?? 297;
  return {
    paperWidthMm,
    paperHeightMm,
    landscape: /poLandscape/i.test(a.Orientation ?? ''),
    leftMarginMm: parseFrNumber(a.LeftMargin) ?? 10,
    rightMarginMm: parseFrNumber(a.RightMargin) ?? 10,
    topMarginMm: parseFrNumber(a.TopMargin) ?? 10,
    bottomMarginMm: parseFrNumber(a.BottomMargin) ?? 10,
  };
}

const FIELD_RE =
  /<(TfrxMemoView|TfrxShapeView)\b([^>]*)(?:\/>|>([\s\S]*?)<\/\1>)/gi;

export function parseFr3FieldBoxes(xml: string): Fr3FieldBox[] {
  const boxes: Fr3FieldBox[] = [];
  FIELD_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = FIELD_RE.exec(xml))) {
    const tag = m[1];
    const a = attrsFromTag(m[2]);
    const left = parseFrNumber(a.Left);
    const top = parseFrNumber(a.Top);
    const width = parseFrNumber(a.Width);
    const height = parseFrNumber(a.Height);
    if (left == null || top == null || width == null || height == null) continue;
    const textAttr = a.Text ?? '';
    boxes.push({
      name: a.Name || `${tag}_${boxes.length}`,
      kind: tag.toLowerCase().includes('memo') ? 'memo' : 'shape',
      leftMm: frUnitsToMm(left),
      topMm: frUnitsToMm(top),
      widthMm: frUnitsToMm(width),
      heightMm: frUnitsToMm(height),
      text: textAttr ? textAttr.replace(/&#13;&#10;/g, '\n').slice(0, 80) : undefined,
    });
  }
  return boxes;
}

export function summarizeFr3(xml: string): {
  page: Fr3PageMeta | null;
  memoCount: number;
  shapeCount: number;
  fields: Fr3FieldBox[];
} {
  const fields = parseFr3FieldBoxes(xml);
  return {
    page: parseFr3PageMeta(xml),
    memoCount: fields.filter((f) => f.kind === 'memo').length,
    shapeCount: fields.filter((f) => f.kind === 'shape').length,
    fields,
  };
}

/** CSS overlay for calibration (absolute boxes inside `.page`). */
export function fr3OverlayCss(fields: Fr3FieldBox[], maxFields = 120): string {
  const slice = fields.slice(0, maxFields);
  const rules = slice
    .map((f, i) => {
      const safe = f.name.replace(/[^a-zA-Z0-9_-]/g, '_');
      return `.fr3-overlay .fr3-box-${i}[data-name="${safe}"] {
  left: ${f.leftMm.toFixed(2)}mm;
  top: ${f.topMm.toFixed(2)}mm;
  width: ${f.widthMm.toFixed(2)}mm;
  height: ${f.heightMm.toFixed(2)}mm;
}`;
    })
    .join('\n');
  return `
.fr3-overlay {
  display: none;
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 50;
}
body.fr3-overlay-on .fr3-overlay { display: block; }
.fr3-overlay .fr3-box {
  position: absolute;
  box-sizing: border-box;
  border: 1px dashed rgba(200, 40, 40, 0.85);
  background: rgba(255, 80, 80, 0.08);
  font-size: 6pt;
  color: #a00;
  overflow: hidden;
  white-space: nowrap;
  padding: 0 1px;
  line-height: 1.1;
}
${rules}
`.trim();
}

export function fr3OverlayHtml(fields: Fr3FieldBox[], maxFields = 120): string {
  const slice = fields.slice(0, maxFields);
  const boxes = slice
    .map((f, i) => {
      const safe = f.name.replace(/[^a-zA-Z0-9_-]/g, '_');
      const label = f.name.length > 18 ? f.name.slice(0, 16) + '…' : f.name;
      return `<div class="fr3-box fr3-box-${i}" data-name="${safe}" title="${f.name}">${label}</div>`;
    })
    .join('\n');
  return `<div class="fr3-overlay" aria-hidden="true">${boxes}</div>`;
}
