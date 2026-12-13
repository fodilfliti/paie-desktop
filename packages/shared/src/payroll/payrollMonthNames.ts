/** Algerian payroll month names (AR / FR) for printed reports. */

export const PAYROLL_MONTHS_AR = [
  '',
  'جانفي',
  'فيفري',
  'مارس',
  'أفريل',
  'ماي',
  'جوان',
  'جويلية',
  'أوت',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
] as const;

export const PAYROLL_MONTHS_FR = [
  '',
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
] as const;

export function payrollMonthNameAr(month: number): string {
  const m = Math.trunc(month);
  return PAYROLL_MONTHS_AR[m] ?? String(month);
}

export function payrollMonthNameFr(month: number): string {
  const m = Math.trunc(month);
  return PAYROLL_MONTHS_FR[m] ?? String(month);
}

export function payrollMonthYearAr(month: number, year: number): string {
  return `${payrollMonthNameAr(month)} ${year}`;
}

export function payrollMonthYearFr(month: number, year: number): string {
  return `${payrollMonthNameFr(month)} ${year}`;
}

/** e.g. prefix `مرتب شهر ` → `مرتب شهر أوت 2026` */
export function payrollSubjectAr(prefix: string, month: number, year: number): string {
  return `${prefix}${payrollMonthNameAr(month)} ${year}`;
}

/** e.g. prefix `Paiement salaires ` → `Paiement salaires août 2026` */
export function payrollSubjectFr(prefix: string, month: number, year: number): string {
  return `${prefix}${payrollMonthNameFr(month)} ${year}`;
}
