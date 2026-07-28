/**
 * Payroll / rendement list + print scope (legacy paie_new / Paie_old).
 * Worker type: مرسمين | متعاقدون | الكل
 * Payment channel: CCP | TRESOR | BANKS | الكل
 */
import {
  matchesPaymentChannel,
  PAYMENT_CHANNELS,
  type PaymentChannelFilter,
} from './paymentChannel';

export type WorkerScope = 'all' | 'titulaire' | 'contractuel';

export const PAYMENT_CHANNEL_FILTERS = PAYMENT_CHANNELS;

/** @deprecated use PAYMENT_CHANNEL_FILTERS */
export const PAYMENT_METHOD_CODES = PAYMENT_CHANNELS;

export interface PayrollListScope {
  workerScope: WorkerScope;
  /** CCP | TRESOR | BANKS | all */
  paymentChannel: PaymentChannelFilter;
}

export const DEFAULT_PAYROLL_SCOPE: PayrollListScope = {
  workerScope: 'all',
  paymentChannel: 'all',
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

function scopeChannel(scope: PayrollListScope): PaymentChannelFilter {
  return scope.paymentChannel ?? 'all';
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
  filter: PaymentChannelFilter,
): boolean {
  return matchesPaymentChannel(emp.payment_method_code, filter);
}

export function matchesPayrollScope(
  emp: ScopeEmployeeFields,
  scope: PayrollListScope,
): boolean {
  return (
    matchesWorkerScope(emp, scope.workerScope) &&
    matchesPaymentMethod(emp, scopeChannel(scope))
  );
}

export function filterByPayrollScope<T extends ScopeEmployeeFields>(
  rows: T[],
  scope: PayrollListScope,
): T[] {
  return rows.filter((r) => matchesPayrollScope(r, scope));
}

export type { PaymentChannel, PaymentChannelFilter } from './paymentChannel';
export {
  matchesPaymentChannel,
  paymentChannelOf,
  PAYMENT_CHANNELS,
} from './paymentChannel';
