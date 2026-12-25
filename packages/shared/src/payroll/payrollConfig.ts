/**
 * Runtime-editable payroll calculation parameters.
 * Stored in SQLite (`app_settings` key `payroll.params_v1` + `ref_category_scale`)
 * and loaded once into memory at app startup (~5 KB RAM, zero DB calls during calc).
 * `pointValueDa` is owned by `ref_point_value` (References page) and overridden on load.
 */
import type { CategoryScaleRow } from './categoryScale';

export interface IrgBandConfig {
  annualFrom: number;
  annualTo: number | null;
  rate: number;
}

export interface IndemnityRatesConfig {
  adminIsaa: number;
  adminIfsLow: number;
  adminIfsHigh: number;
  adminIfsHighFromCat: number;
  techIra: number;
  techNuisance: number;
  techIfsLow: number;
  techIfsHigh: number;
  techIfsHighFromCat: number;
  contractIsaa: number;
  contractGradeRate: number;
}

export interface PayrollRuntimeConfig {
  pointValueDa: number;
  contractIepPerYear: number;
  cnasEmployeeRate: number;
  afPerChild: number;
  suNoChildren: number;
  suWithChildren: number;
  majorationPerChildOver10: number;
  majorationMaxChildren: number;
  afMaxAgeYears: number;
  majorationMinAgeYears: number;
  ifcByCategory: Record<number, number>;
  ifcDefaultHighCat: number;
  indemnityRates: IndemnityRatesConfig;
  irgBands: IrgBandConfig[];
}

export const PAYROLL_PARAMS_SETTING_KEY = 'payroll.params_v1';

export const DEFAULT_PAYROLL_CONFIG: PayrollRuntimeConfig = {
  pointValueDa: 45,
  contractIepPerYear: 14,
  cnasEmployeeRate: 0.09,
  afPerChild: 300,
  suNoChildren: 5.5,
  suWithChildren: 800,
  majorationPerChildOver10: 11.25,
  majorationMaxChildren: 3,
  afMaxAgeYears: 22,
  majorationMinAgeYears: 10,
  ifcByCategory: {
    1: 7700,
    2: 7400,
    3: 6900,
    4: 6400,
    5: 5700,
    6: 5000,
    7: 3800,
    8: 3800,
    9: 3100,
    10: 3100,
  },
  ifcDefaultHighCat: 1500,
  indemnityRates: {
    adminIsaa: 0.1,
    adminIfsLow: 0.25,
    adminIfsHigh: 0.4,
    adminIfsHighFromCat: 11,
    techIra: 0.2,
    techNuisance: 0.2,
    techIfsLow: 0.3,
    techIfsHigh: 0.4,
    techIfsHighFromCat: 11,
    contractIsaa: 0.1,
    contractGradeRate: 0.25,
  },
  irgBands: [
    { annualFrom: 0, annualTo: 240000, rate: 0 },
    { annualFrom: 240000, annualTo: 480000, rate: 0.23 },
    { annualFrom: 480000, annualTo: 960000, rate: 0.27 },
    { annualFrom: 960000, annualTo: 1920000, rate: 0.3 },
    { annualFrom: 1920000, annualTo: 3840000, rate: 0.33 },
    { annualFrom: 3840000, annualTo: null, rate: 0.35 },
  ],
};

function cloneConfig(c: PayrollRuntimeConfig): PayrollRuntimeConfig {
  return {
    ...c,
    ifcByCategory: { ...c.ifcByCategory },
    indemnityRates: { ...c.indemnityRates },
    irgBands: c.irgBands.map((b) => ({ ...b })),
  };
}

let activeConfig: PayrollRuntimeConfig = cloneConfig(DEFAULT_PAYROLL_CONFIG);

export function getPayrollConfig(): PayrollRuntimeConfig {
  return activeConfig;
}

export function mergePayrollConfig(
  partial?: Partial<PayrollRuntimeConfig> | null,
): PayrollRuntimeConfig {
  if (!partial) return cloneConfig(DEFAULT_PAYROLL_CONFIG);
  const d = DEFAULT_PAYROLL_CONFIG;
  return {
    pointValueDa: Number.isFinite(partial.pointValueDa) ? Number(partial.pointValueDa) : d.pointValueDa,
    contractIepPerYear: Number.isFinite(partial.contractIepPerYear) ? Number(partial.contractIepPerYear) : d.contractIepPerYear,
    cnasEmployeeRate: Number.isFinite(partial.cnasEmployeeRate) ? Number(partial.cnasEmployeeRate) : d.cnasEmployeeRate,
    afPerChild: Number.isFinite(partial.afPerChild) ? Number(partial.afPerChild) : d.afPerChild,
    suNoChildren: Number.isFinite(partial.suNoChildren) ? Number(partial.suNoChildren) : d.suNoChildren,
    suWithChildren: Number.isFinite(partial.suWithChildren) ? Number(partial.suWithChildren) : d.suWithChildren,
    majorationPerChildOver10: Number.isFinite(partial.majorationPerChildOver10)
      ? Number(partial.majorationPerChildOver10)
      : d.majorationPerChildOver10,
    majorationMaxChildren: Number.isFinite(partial.majorationMaxChildren)
      ? Number(partial.majorationMaxChildren)
      : d.majorationMaxChildren,
    afMaxAgeYears: Number.isFinite(partial.afMaxAgeYears) ? Number(partial.afMaxAgeYears) : d.afMaxAgeYears,
    majorationMinAgeYears: Number.isFinite(partial.majorationMinAgeYears)
      ? Number(partial.majorationMinAgeYears)
      : d.majorationMinAgeYears,
    ifcByCategory: {
      ...d.ifcByCategory,
      ...(partial.ifcByCategory ?? {}),
    },
    ifcDefaultHighCat: Number.isFinite(partial.ifcDefaultHighCat)
      ? Number(partial.ifcDefaultHighCat)
      : d.ifcDefaultHighCat,
    indemnityRates: {
      ...d.indemnityRates,
      ...(partial.indemnityRates ?? {}),
    },
    irgBands:
      Array.isArray(partial.irgBands) && partial.irgBands.length > 0
        ? partial.irgBands.map((b) => ({
            annualFrom: Number(b.annualFrom) || 0,
            annualTo: b.annualTo == null ? null : Number(b.annualTo),
            rate: Number(b.rate) || 0,
          }))
        : d.irgBands.map((b) => ({ ...b })),
  };
}

export function setPayrollConfig(
  partial?: Partial<PayrollRuntimeConfig> | null,
): PayrollRuntimeConfig {
  activeConfig = mergePayrollConfig(partial);
  return activeConfig;
}

export function resetPayrollConfig(): PayrollRuntimeConfig {
  activeConfig = cloneConfig(DEFAULT_PAYROLL_CONFIG);
  return activeConfig;
}

/** Which workers a parameter applies to. */
export type PayrollParamScope = 'all' | 'titulaire' | 'contractuel';

/**
 * `percent` values are stored as fractions (0.09) and shown/typed as percents (9).
 * `permilleYear` is stored as ‰ per year (14) and shown as % per year (1.4).
 */
export type PayrollParamKind = 'percent' | 'permilleYear' | 'da' | 'int';

export interface PayrollParamFieldSpec {
  /** Top-level key, or `indemnityRates.<key>`. */
  path: string;
  scope: PayrollParamScope;
  group: string;
  kind: PayrollParamKind;
  label_ar: string;
  hint_ar: string;
  /** Limits in display units (percent fields: 0–100). */
  min: number;
  max: number;
}

export const PAYROLL_PARAM_FIELDS: PayrollParamFieldSpec[] = [
  { path: 'cnasEmployeeRate', scope: 'all', group: 'الضمان الاجتماعي', kind: 'percent', label_ar: 'اقتطاع الضمان الاجتماعي (CNAS)', hint_ar: 'يُقتطع من الأجر الخاضع للضريبة. القيمة الحالية 9.', min: 0, max: 100 },
  { path: 'afPerChild', scope: 'all', group: 'المنح العائلية', kind: 'da', label_ar: 'المنحة العائلية لكل طفل', hint_ar: 'تُضرب في عدد الأطفال المؤهلين.', min: 0, max: 100000 },
  { path: 'suWithChildren', scope: 'all', group: 'المنح العائلية', kind: 'da', label_ar: 'الأجر الوحيد (مع أطفال)', hint_ar: 'للمتزوج والزوجة ماكثة بالبيت ولديه أطفال.', min: 0, max: 100000 },
  { path: 'suNoChildren', scope: 'all', group: 'المنح العائلية', kind: 'da', label_ar: 'الأجر الوحيد (بدون أطفال)', hint_ar: 'للمتزوج والزوجة ماكثة بالبيت دون أطفال.', min: 0, max: 100000 },
  { path: 'majorationPerChildOver10', scope: 'all', group: 'المنح العائلية', kind: 'da', label_ar: 'الزيادة لكل طفل فوق 10 سنوات', hint_ar: 'تُدفع لكل طفل عمره 10 سنوات أو أكثر.', min: 0, max: 10000 },
  { path: 'majorationMaxChildren', scope: 'all', group: 'المنح العائلية', kind: 'int', label_ar: 'أقصى عدد أطفال للزيادة', hint_ar: 'عدد الأطفال الذين تُحسب لهم الزيادة كحد أقصى.', min: 0, max: 20 },
  { path: 'afMaxAgeYears', scope: 'all', group: 'المنح العائلية', kind: 'int', label_ar: 'السن الأقصى للمنح (الذكور)', hint_ar: 'الابن الذي بلغ هذا السن لا يُحسب.', min: 1, max: 30 },
  { path: 'majorationMinAgeYears', scope: 'all', group: 'المنح العائلية', kind: 'int', label_ar: 'السن الأدنى للزيادة', hint_ar: 'الطفل يُحسب في الزيادة ابتداءً من هذا السن.', min: 0, max: 29 },
  { path: 'ifcDefaultHighCat', scope: 'all', group: 'التعويض الجزافي IFC', kind: 'da', label_ar: 'IFC للأصناف التي ليس لها مبلغ خاص', hint_ar: 'يُطبق على كل صنف لم يُحدَّد له مبلغ في سلم الأصناف (عادة 11 فما فوق).', min: 0, max: 1000000 },

  { path: 'indemnityRates.adminIsaa', scope: 'titulaire', group: 'الشعبة الإدارية', kind: 'percent', label_ar: 'ISAA', hint_ar: 'نسبة من الراتب الرئيسي (القاعدي + الخبرة).', min: 0, max: 100 },
  { path: 'indemnityRates.adminIfsHighFromCat', scope: 'titulaire', group: 'الشعبة الإدارية', kind: 'int', label_ar: 'عتبة الصنف لـ IFS العليا', hint_ar: 'الحد الفاصل بين IFS الصغرى والعليا (مثال: 11 تعني الصنف 11 فما فوق).', min: 1, max: 30 },
  { path: 'indemnityRates.adminIfsLow', scope: 'titulaire', group: 'الشعبة الإدارية', kind: 'percent', label_ar: 'IFS للأصناف الصغرى', hint_ar: 'للأصناف الأقل من عتبة الصنف أعلاه.', min: 0, max: 100 },
  { path: 'indemnityRates.adminIfsHigh', scope: 'titulaire', group: 'الشعبة الإدارية', kind: 'percent', label_ar: 'IFS للأصناف العليا', hint_ar: 'للأصناف ابتداءً من عتبة الصنف أعلاه.', min: 0, max: 100 },
  { path: 'indemnityRates.techIra', scope: 'titulaire', group: 'الشعبة التقنية', kind: 'percent', label_ar: 'IRA / TP', hint_ar: 'نسبة من الراتب الرئيسي.', min: 0, max: 100 },
  { path: 'indemnityRates.techNuisance', scope: 'titulaire', group: 'الشعبة التقنية', kind: 'percent', label_ar: 'تعويض الضرر', hint_ar: 'نسبة من الراتب الرئيسي.', min: 0, max: 100 },
  { path: 'indemnityRates.techIfsHighFromCat', scope: 'titulaire', group: 'الشعبة التقنية', kind: 'int', label_ar: 'عتبة الصنف لـ IFS العليا', hint_ar: 'الحد الفاصل بين IFS الصغرى والعليا (مثال: 11 تعني الصنف 11 فما فوق).', min: 1, max: 30 },
  { path: 'indemnityRates.techIfsLow', scope: 'titulaire', group: 'الشعبة التقنية', kind: 'percent', label_ar: 'IFS للأصناف الصغرى', hint_ar: 'للأصناف الأقل من عتبة الصنف أعلاه.', min: 0, max: 100 },
  { path: 'indemnityRates.techIfsHigh', scope: 'titulaire', group: 'الشعبة التقنية', kind: 'percent', label_ar: 'IFS للأصناف العليا', hint_ar: 'للأصناف ابتداءً من عتبة الصنف أعلاه.', min: 0, max: 100 },

  { path: 'contractIepPerYear', scope: 'contractuel', group: 'الخبرة', kind: 'permilleYear', label_ar: 'الخبرة لكل سنة عمل', hint_ar: 'مثال: 1.4 × 16 سنة = 22.4 % من الراتب القاعدي.', min: 0, max: 10 },
  { path: 'indemnityRates.contractIsaa', scope: 'contractuel', group: 'العلاوات', kind: 'percent', label_ar: 'ISAA', hint_ar: 'نسبة من الراتب الرئيسي.', min: 0, max: 100 },
  { path: 'indemnityRates.contractGradeRate', scope: 'contractuel', group: 'العلاوات', kind: 'percent', label_ar: 'علاوة الرتبة', hint_ar: 'لعون الوقاية، عامل مهني، عون الخدمة، حارس، سائق.', min: 0, max: 100 },
];

export function readPayrollParam(cfg: PayrollRuntimeConfig, path: string): number {
  // No `|| 0`: an empty / invalid input must stay NaN so validation blocks the save.
  if (path.startsWith('indemnityRates.')) {
    return Number(cfg.indemnityRates[path.slice(15) as keyof IndemnityRatesConfig]);
  }
  return Number((cfg as unknown as Record<string, number>)[path]);
}

export function writePayrollParam(
  cfg: PayrollRuntimeConfig,
  path: string,
  value: number,
): PayrollRuntimeConfig {
  if (path.startsWith('indemnityRates.')) {
    return { ...cfg, indemnityRates: { ...cfg.indemnityRates, [path.slice(15)]: value } };
  }
  return { ...cfg, [path]: value };
}

/** Stored value → value shown to the user. */
export function toDisplayValue(kind: PayrollParamKind, stored: number): number {
  if (kind === 'percent') return Math.round(stored * 100 * 10000) / 10000;
  if (kind === 'permilleYear') return Math.round((stored / 10) * 10000) / 10000;
  return stored;
}

/** Value typed by the user → stored value. */
export function fromDisplayValue(kind: PayrollParamKind, shown: number): number {
  if (kind === 'percent') return Math.round((shown / 100) * 1e8) / 1e8;
  if (kind === 'permilleYear') return Math.round(shown * 10 * 1e6) / 1e6;
  return shown;
}

export interface PayrollParamError {
  path: string;
  message_ar: string;
}

/** Hard guards shared by the editor and JSON import. */
export function validatePayrollConfig(cfg: PayrollRuntimeConfig): PayrollParamError[] {
  const errors: PayrollParamError[] = [];
  for (const f of PAYROLL_PARAM_FIELDS) {
    const shown = toDisplayValue(f.kind, readPayrollParam(cfg, f.path));
    if (!Number.isFinite(shown)) {
      errors.push({ path: f.path, message_ar: `${f.label_ar}: قيمة غير صالحة` });
    } else if (shown < f.min || shown > f.max) {
      errors.push({ path: f.path, message_ar: `${f.label_ar}: يجب أن تكون بين ${f.min} و ${f.max}` });
    } else if (f.kind === 'int' && !Number.isInteger(shown)) {
      errors.push({ path: f.path, message_ar: `${f.label_ar}: يجب أن تكون عدداً صحيحاً` });
    }
  }
  if (cfg.majorationMinAgeYears >= cfg.afMaxAgeYears) {
    errors.push({ path: 'majorationMinAgeYears', message_ar: 'السن الأدنى للزيادة يجب أن يكون أصغر من السن الأقصى للمنح' });
  }
  for (const [cat, amount] of Object.entries(cfg.ifcByCategory)) {
    if (!Number.isFinite(amount) || amount < 0 || amount > 1000000) {
      errors.push({ path: `ifcByCategory.${cat}`, message_ar: `IFC الصنف ${cat}: يجب أن يكون بين 0 و 1000000` });
    }
  }
  errors.push(...validateIrgBands(cfg.irgBands));
  return errors;
}

export function validateIrgBands(bands: IrgBandConfig[]): PayrollParamError[] {
  const errors: PayrollParamError[] = [];
  if (bands.length === 0) {
    return [{ path: 'irgBands', message_ar: 'جدول IRG يجب أن يحتوي على شريحة واحدة على الأقل' }];
  }
  if (bands[0]!.annualFrom !== 0) {
    errors.push({ path: 'irgBands.0', message_ar: 'الشريحة 1 يجب أن تبدأ من 0' });
  }
  bands.forEach((b, i) => {
    const n = i + 1;
    const last = i === bands.length - 1;
    if (!Number.isFinite(b.rate) || b.rate < 0 || b.rate > 1) {
      errors.push({ path: `irgBands.${i}`, message_ar: `الشريحة ${n}: النسبة يجب أن تكون بين 0 و 100` });
    }
    if (last) {
      if (b.annualTo != null) {
        errors.push({ path: `irgBands.${i}`, message_ar: `الشريحة ${n}: آخر شريحة يجب أن تبقى مفتوحة (بدون حد أعلى)` });
      }
    } else {
      if (b.annualTo == null || !Number.isFinite(b.annualTo) || b.annualTo <= b.annualFrom) {
        errors.push({ path: `irgBands.${i}`, message_ar: `الشريحة ${n}: الحد الأعلى يجب أن يكون أكبر من ${b.annualFrom}` });
      } else if (bands[i + 1]!.annualFrom !== b.annualTo) {
        errors.push({ path: `irgBands.${i + 1}`, message_ar: `الشريحة ${n + 1}: يجب أن تبدأ من ${b.annualTo}` });
      }
    }
  });
  return errors;
}

/** Make every band start where the previous one ends and keep the last one open. */
export function chainIrgBands(bands: IrgBandConfig[]): IrgBandConfig[] {
  return bands.map((b, i) => ({
    annualFrom: i === 0 ? 0 : Number(bands[i - 1]!.annualTo) || 0,
    annualTo: i === bands.length - 1 ? null : b.annualTo,
    rate: b.rate,
  }));
}

export interface PayrollParamsBundle {
  format: 'ojordesk-payroll-params';
  version: 1;
  exportedAt: string;
  config: PayrollRuntimeConfig;
  categoryScale: CategoryScaleRow[];
}

export function serializePayrollParamsBundle(
  config: PayrollRuntimeConfig,
  categoryScale: CategoryScaleRow[],
): string {
  const bundle: PayrollParamsBundle = {
    format: 'ojordesk-payroll-params',
    version: 1,
    exportedAt: new Date().toISOString(),
    config,
    categoryScale,
  };
  return JSON.stringify(bundle, null, 2);
}

export function parsePayrollParamsBundle(rawJson: string): PayrollParamsBundle {
  const parsed = JSON.parse(rawJson) as Partial<PayrollParamsBundle>;
  if (!parsed || parsed.format !== 'ojordesk-payroll-params') {
    throw new Error('Invalid payroll params file format');
  }
  const config = mergePayrollConfig(parsed.config);
  const errors = validatePayrollConfig(config);
  if (errors.length > 0) {
    throw new Error(errors.map((e) => e.message_ar).join(' — '));
  }
  const categoryScale: CategoryScaleRow[] = Array.isArray(parsed.categoryScale)
    ? parsed.categoryScale
        .filter((r) => r && Number.isFinite(Number(r.category_no)) && Number(r.category_no) > 0)
        .map((r) => ({
          category_no: Math.trunc(Number(r.category_no)),
          base_index: Number(r.base_index) || 0,
          e1: r.e1 == null ? null : Number(r.e1),
          e2: r.e2 == null ? null : Number(r.e2),
          e3: r.e3 == null ? null : Number(r.e3),
          e4: r.e4 == null ? null : Number(r.e4),
          e5: r.e5 == null ? null : Number(r.e5),
          e6: r.e6 == null ? null : Number(r.e6),
          e7: r.e7 == null ? null : Number(r.e7),
          e8: r.e8 == null ? null : Number(r.e8),
          e9: r.e9 == null ? null : Number(r.e9),
          e10: r.e10 == null ? null : Number(r.e10),
          e11: r.e11 == null ? null : Number(r.e11),
          e12: r.e12 == null ? null : Number(r.e12),
        }))
    : [];
  return {
    format: 'ojordesk-payroll-params',
    version: 1,
    exportedAt: String(parsed.exportedAt ?? ''),
    config,
    categoryScale,
  };
}
