/** Shared role codes used by desktop + server. */
export type RoleCode = 'admin' | 'accountant' | 'personnel';

export type EmploymentType = 'permanent' | 'contractual' | 'vacataire';

export type FiliereCode = 'administratif' | 'technique' | 'contractuel';

/** Individual payment method codes stored on employees (ref_payment_method). */
export type PaymentMethodCode =
  | 'CCP'
  | 'BEA'
  | 'BDL'
  | 'BNA'
  | 'CNEP'
  | 'ORDER'
  | 'TRESOR'
  | 'CPA'
  | 'BADR'
  | 'TRUST'
  | 'SG'
  | 'AGB';

export const POINT_VALUE_DA = 45 as const;
/** Unused by the engine: contractuel IEP is NBRE_IEP ‰ of the base (see calculateContractuelIep). */
export const CONTRACTUEL_IEP_POINT_VALUE_DA = 18 as const;

export const SENSITIVE_FIELD_KEYS = [
  'base_salary',
  'bonuses',
  'deductions',
  'net_salary',
  'bank_account_number',
] as const;
