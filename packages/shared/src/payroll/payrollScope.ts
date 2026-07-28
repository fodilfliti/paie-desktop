/**
 * Payroll / rendement list + print scope (legacy paie_new / Paie_old).
 * Worker type: مرسمين | متعاقدون | الكل
 * Payment: CCP | BEA | BDL | BNA | CNEP | ORDER | الكل
 */

export type WorkerScope = 'all' | 'titulaire' | 'contractuel';

export type PaymentMethodCode =
  | 'all'
  | 'CCP'
  | 'BEA'
  | 'BDL'
  | 'BNA'
  | 'CNEP'
  | 'ORDER';

export const PAYMENT_METHOD_CODES: Exclude<PaymentMethodCode, 'all'>[] = [
  'CCP',
  'BEA',
  'BDL',
  'BNA',
  'CNEP',
  'ORDER',
];

export interface PayrollListScope {
  workerScope: WorkerScope;
  paymentMethodCode: PaymentMethodCode;
}

export const DEFAULT_PAYROLL_SCOPE: PayrollListScope = {
  workerScope: 'all',
  paymentMethodCode: 'all',
};

export interface ScopeEmployeeFields {
  employment_type?: string | null;
  filiere_code?: string | null;
  /** ref_payment_method.code */
  payment_method_code?: string | null;
}

function isContractuelEmp(emp: ScopeEmployeeFields): boolean {
  const raw = String(emp.employment_type ?? '').toLowerCase();
  if (raw.includes('contrat') || raw.includes('متعاق')) return true;
  if (emp.filiere_code === 'contractuel') return true;
  if (String(emp.filiere_code ?? '').includes('متعاق')) return true;
  return false;
}

/** Legacy: مرسمين ≈ not contractuel; متعاقدون ≈ contractuel. */
export function matchesWorkerScope(
  emp: ScopeEmployeeFields,
  scope: WorkerScope,
): boolean {
  if (scope === 'all') return true;
  const isCont = isContractuelEmp(emp);
  if (scope === 'contractuel') return isCont;
  return !isCont;
}

export function matchesPaymentMethod(
  emp: ScopeEmployeeFields,
  code: PaymentMethodCode,
): boolean {
  if (code === 'all') return true;
  const c = (emp.payment_method_code ?? '').trim().toUpperCase();
  return c === code;
}

export function matchesPayrollScope(
  emp: ScopeEmployeeFields,
  scope: PayrollListScope,
): boolean {
  return (
    matchesWorkerScope(emp, scope.workerScope) &&
    matchesPaymentMethod(emp, scope.paymentMethodCode)
  );
}

export function filterByPayrollScope<T extends ScopeEmployeeFields>(
  rows: T[],
  scope: PayrollListScope,
): T[] {
  return rows.filter((r) => matchesPayrollScope(r, scope));
}
