/**
 * Precision print templates for pre-printed official Algerian forms.
 * Coordinates are in millimeters from the top-left of the physical page
 * unless `unit` is set to `pt` or `px`.
 */

export type PrintUnit = 'mm' | 'pt' | 'px';

export type PageFormat =
  | 'A4_PORTRAIT'
  | 'A4_LANDSCAPE'
  | 'A5_PORTRAIT'
  | 'THERMAL_80MM';

export type DocumentLocale = 'ar' | 'fr';

export interface CalibrationOffsets {
  /** Horizontal shift applied to all fields (mm). */
  offsetX: number;
  /** Vertical shift applied to all fields (mm). */
  offsetY: number;
  /** Uniform scale (1 = 100%). */
  scale: number;
  /** Rotation degrees (rare; usually 0). */
  rotationDeg: number;
}

export interface PrintFieldStyle {
  fontSize: number;
  lineHeight: number;
  fontFamily?: 'arabic' | 'latin' | 'mono';
  fontWeight?: 'normal' | 'bold';
  align?: 'left' | 'center' | 'right' | 'start' | 'end';
  maxWidth?: number;
  color?: string;
}

/** Absolute-positioned text slot on a pre-printed form. */
export interface PrintFieldTemplate {
  id: string;
  /** Binding key into payslip/payload data, e.g. `employee.fullName`. */
  dataKey: string;
  label?: { ar: string; fr: string };
  x: number;
  y: number;
  unit?: PrintUnit;
  style: PrintFieldStyle;
  /** When true, field is omitted from overlay background print (text-only). */
  textOnly?: boolean;
  /** Optional RTL override for this field. */
  dir?: 'rtl' | 'ltr' | 'auto';
}

export interface PrintBackground {
  /** Scanned form image path under assets/forms (preview/calibration only). */
  previewImagePath?: string;
  /** Physical page width in mm. */
  pageWidthMm: number;
  /** Physical page height in mm. */
  pageHeightMm: number;
  /** When printing on pre-printed paper, background image must NOT be drawn. */
  printBackground: boolean;
}

export interface PrintTemplate {
  id: string;
  code: string;
  name: { ar: string; fr: string };
  format: PageFormat;
  localeDefault: DocumentLocale;
  background: PrintBackground;
  calibration: CalibrationOffsets;
  fields: PrintFieldTemplate[];
  /** Legacy cross-check notes (paie_new / Paie_old field names). */
  legacyNotes?: string;
  version: number;
  updatedAt: string;
}

export interface PrintJobPayload {
  templateId: string;
  locale: DocumentLocale;
  /** Flat or nested values resolved by `dataKey`. */
  data: Record<string, unknown>;
  /** Override calibration for this device/printer without mutating template. */
  calibrationOverride?: Partial<CalibrationOffsets>;
  mode: 'preview' | 'print' | 'calibrate';
}

export const PAGE_SIZE_MM: Record<PageFormat, { width: number; height: number }> = {
  A4_PORTRAIT: { width: 210, height: 297 },
  A4_LANDSCAPE: { width: 297, height: 210 },
  A5_PORTRAIT: { width: 148, height: 210 },
  THERMAL_80MM: { width: 80, height: 200 },
};

export function applyCalibration(
  x: number,
  y: number,
  cal: CalibrationOffsets,
): { x: number; y: number } {
  return {
    x: (x + cal.offsetX) * cal.scale,
    y: (y + cal.offsetY) * cal.scale,
  };
}
