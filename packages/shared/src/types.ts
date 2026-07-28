/** Shared role codes used by desktop + server. */
export type RoleCode = 'admin' | 'accountant' | 'personnel';

export type EmploymentType = 'permanent' | 'contractual' | 'vacataire';

export type FiliereCode = 'administratif' | 'technique' | 'contractuel';

export type PaymentMethodCode = 'CCP' | 'BEA' | 'BDL' | 'BNA' | 'CNEP' | 'ORDER';

export const POINT_VALUE_DA = 45 as const;

export const SENSITIVE_FIELD_KEYS = [
  'base_salary',
  'bonuses',
  'deductions',
  'net_salary',
  'bank_account_number',
] as const;
