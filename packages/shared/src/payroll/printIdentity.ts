/**
 * Printable identity labels. Paradox marital codes (M/C/…) stay in the DB;
 * payslips must show the Arabic / French form, not the raw code.
 */
import { normalizeMaritalStatus } from './engine';

const MARITAL_FR: Record<string, string> = {
  متزوج: 'Marié(e)',
  أعزب: 'Célibataire',
  مطلق: 'Divorcé(e)',
  أرمل: 'Veuf(ve)',
};

export function printMaritalLabel(
  status: string | null | undefined,
  locale: 'ar' | 'fr',
): string {
  const canonical = normalizeMaritalStatus(status);
  if (!canonical) return (status ?? '').trim();
  return locale === 'fr' ? (MARITAL_FR[canonical] ?? canonical) : canonical;
}
