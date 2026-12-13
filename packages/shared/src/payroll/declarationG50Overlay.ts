/**
 * G50 (GN50A) overlay — positions on legacy impots.jpg (968×719 px).
 * Calibrated from Paie_old QRIRG QuickReport + filled DTN sample.
 */
export const G50_TEMPLATE_SIZE = { width: 968, height: 719 } as const;

export interface G50OverlayBox {
  id: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  align?: 'left' | 'center' | 'right';
  fontPt?: number;
  bold?: boolean;
  letterSpacing?: string;
}

/** Percentage boxes (left, top, width, height). */
export const G50_OVERLAY_FIELDS: G50OverlayBox[] = [
  { id: 'wilaya', leftPct: 28, topPct: 5.2, widthPct: 22, heightPct: 2.2, fontPt: 7.5 },
  { id: 'inspection', leftPct: 28, topPct: 7.2, widthPct: 28, heightPct: 2.2, fontPt: 7.5 },
  { id: 'recette', leftPct: 28, topPct: 9.2, widthPct: 28, heightPct: 2.2, fontPt: 7.5 },
  { id: 'commune', leftPct: 28, topPct: 11.2, widthPct: 22, heightPct: 2.2, fontPt: 7.5 },
  { id: 'monthFr', leftPct: 11.5, topPct: 15.2, widthPct: 10, heightPct: 2.8, fontPt: 8, bold: true },
  { id: 'year', leftPct: 23, topPct: 15.2, widthPct: 8, heightPct: 2.8, fontPt: 8, bold: true },
  {
    id: 'nif',
    leftPct: 39,
    topPct: 23.2,
    widthPct: 28,
    heightPct: 2.8,
    fontPt: 9,
    bold: true,
    letterSpacing: '0.45em',
    align: 'center',
  },
  { id: 'taxpayer', leftPct: 62, topPct: 12.2, widthPct: 35, heightPct: 3.2, fontPt: 8, align: 'right' },
  { id: 'activity', leftPct: 62, topPct: 16.2, widthPct: 35, heightPct: 2.8, fontPt: 8, align: 'right' },
  { id: 'address', leftPct: 62, topPct: 20.2, widthPct: 35, heightPct: 2.8, fontPt: 7.5, align: 'right' },
  { id: 'taxableBase', leftPct: 52, topPct: 63.2, widthPct: 18, heightPct: 2.8, fontPt: 8, align: 'right' },
  { id: 'irgAmount', leftPct: 82, topPct: 63.2, widthPct: 14, heightPct: 2.8, fontPt: 8, bold: true, align: 'right' },
  { id: 'table4Total', leftPct: 82, topPct: 67.2, widthPct: 14, heightPct: 2.8, fontPt: 8, bold: true, align: 'right' },
  { id: 'recapTotal', leftPct: 18, topPct: 88.2, widthPct: 16, heightPct: 3, fontPt: 9, bold: true, align: 'right' },
  { id: 'certDate', leftPct: 56, topPct: 91.5, widthPct: 28, heightPct: 2.8, fontPt: 8, align: 'left' },
];

export function g50BoxStyle(box: G50OverlayBox): string {
  const parts = [
    `left:${box.leftPct}%`,
    `top:${box.topPct}%`,
    `width:${box.widthPct}%`,
    `height:${box.heightPct}%`,
  ];
  if (box.align === 'right') parts.push('text-align:right');
  else if (box.align === 'center') parts.push('text-align:center');
  if (box.fontPt) parts.push(`font-size:${box.fontPt}pt`);
  if (box.bold) parts.push('font-weight:700');
  if (box.letterSpacing) parts.push(`letter-spacing:${box.letterSpacing}`);
  return parts.join(';');
}

export function formatG50Nif(nif: string): string {
  const digits = nif.replace(/\D/g, '');
  return digits.split('').join(' ');
}

export function formatG50Amount(n: number): string {
  if (!Number.isFinite(n)) return '';
  return n.toLocaleString('fr-DZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export const G50_DEFAULT_TAX_OFFICE = {
  wilaya_fr: 'Tlemcen',
  inspection_fr: 'Abou Tachfine',
  recette_fr: 'Abou Tachfine',
  commune_fr: 'Tlemcen',
  activity_ar: 'ادارية',
  address_ar: 'حي باستور - مقر الولاية',
} as const;
