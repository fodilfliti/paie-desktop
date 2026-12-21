/** Localized labels for stored codes (employment_type, filiere_code). */
import { payrollMonthNameAr, payrollMonthNameFr } from '@paie/shared';

export type EmpTypeCode = 'titulaire' | 'contractuel';
export type FiliereCode = 'administratif' | 'technique' | 'contractuel';

/** Canonical employment types in OjorDesk (legacy: مرسمين vs متعاقدون). */
export const EMP_TYPES: EmpTypeCode[] = ['titulaire', 'contractuel'];

/** Normalize legacy seed values like `employé` → titulaire. */
export function normalizeEmpType(raw: string | null | undefined): EmpTypeCode | '' {
  if (!raw) return '';
  const s = raw.toLowerCase();
  if (s.includes('contrat') || s.includes('متعاق')) return 'contractuel';
  if (s.includes('titul') || s.includes('employ') || s.includes('مرسم') || s === '1') return 'titulaire';
  return '';
}

/** Same rule as payroll: filière `contractuel` wins over a stale `employment_type`. */
export function effectiveEmpType(
  employmentType: string | null | undefined,
  filiereCode: string | null | undefined,
): EmpTypeCode | '' {
  if ((filiereCode ?? '').toLowerCase() === 'contractuel') return 'contractuel';
  return normalizeEmpType(employmentType);
}

export function empTypeLabel(code: string | null | undefined, lang: string): string {
  const n = normalizeEmpType(code) || code;
  if (lang === 'ar') {
    if (n === 'titulaire') return 'مرسم';
    if (n === 'contractuel') return 'متعاقد';
  } else {
    if (n === 'titulaire') return 'Titulaire';
    if (n === 'contractuel') return 'Contractuel';
  }
  return code ?? '—';
}

export function filiereLabel(code: string | null | undefined, lang: string): string {
  if (!code) return '—';
  if (lang === 'ar') {
    if (code === 'administratif') return 'سلك إداري';
    if (code === 'technique') return 'سلك تقني';
    if (code === 'contractuel') return 'متعاقد';
  } else {
    if (code === 'administratif') return 'Corps administratif';
    if (code === 'technique') return 'Corps technique';
    if (code === 'contractuel') return 'Contractuel';
  }
  return code;
}

export function pickArFr(
  lang: string,
  ar: string | null | undefined,
  fr: string | null | undefined,
): string {
  if (lang === 'ar') return (ar || fr || '—').trim();
  return (fr || ar || '—').trim();
}

/** e.g. `01 - جانفي` (AR) or `01 - Janvier` (FR) for month dropdowns. */
export function formatMonthOption(month: number, lang: string): string {
  const num = String(month).padStart(2, '0');
  if (lang.startsWith('fr')) {
    const fr = payrollMonthNameFr(month);
    return `${num} - ${fr.charAt(0).toUpperCase()}${fr.slice(1)}`;
  }
  return `${num} - ${payrollMonthNameAr(month)}`;
}
