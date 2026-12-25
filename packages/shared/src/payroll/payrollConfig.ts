/**
 * Runtime-editable payroll calculation parameters.
 * Stored in SQLite (`app_settings` key `payroll.params_v1` + `ref_category_scale`)
 * and loaded once into memory at app startup (~5 KB RAM, zero DB calls during calc).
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
