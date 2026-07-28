/**
 * Wide-column map from legacy t_paie* → payslip_lines codes.
 * Amounts imported as-is (no recalculation).
 */

export type PayslipLineKind = 'earning' | 'deduction';

export interface PayslipColumnDef {
  legacyColumn: string;
  code: string;
  label_ar: string;
  label_fr: string;
  kind: PayslipLineKind;
  /** header field on payslips when set */
  headerField?:
    | 'base_salary_enc'
    | 'iep_enc'
    | 'gross_enc'
    | 'ss_enc'
    | 'taxable_enc'
    | 'irg_enc'
    | 'net_enc';
  sort_order: number;
}

export const PAYSLIP_COLUMNS: PayslipColumnDef[] = [
  {
    legacyColumn: 'sb',
    code: 'BASE',
    label_ar: 'الراتب الأساسي',
    label_fr: 'Salaire de base',
    kind: 'earning',
    headerField: 'base_salary_enc',
    sort_order: 10,
  },
  {
    legacyColumn: 'exp',
    code: 'IEP',
    label_ar: 'الخبرة المهنية',
    label_fr: 'IEP',
    kind: 'earning',
    headerField: 'iep_enc',
    sort_order: 20,
  },
  {
    legacyColumn: 'prime1',
    code: 'PRIME1',
    label_ar: 'منحة 1',
    label_fr: 'Prime 1',
    kind: 'earning',
    sort_order: 30,
  },
  {
    legacyColumn: 'prime2',
    code: 'PRIME2',
    label_ar: 'منحة 2',
    label_fr: 'Prime 2',
    kind: 'earning',
    sort_order: 40,
  },
  {
    legacyColumn: 'prime_adm',
    code: 'ISAA',
    label_ar: 'منحة إدارية',
    label_fr: 'Prime administrative',
    kind: 'earning',
    sort_order: 50,
  },
  {
    legacyColumn: 'indemnite_tec',
    code: 'IRA',
    label_ar: 'تعويض تقني',
    label_fr: 'Indemnité technique',
    kind: 'earning',
    sort_order: 60,
  },
  {
    legacyColumn: 'prime_rend',
    code: 'RENDEMENT',
    label_ar: 'منحة المردودية',
    label_fr: 'Prime de rendement',
    kind: 'earning',
    sort_order: 70,
  },
  {
    legacyColumn: 'prime_resp',
    code: 'POSTE',
    label_ar: 'منحة المسؤولية',
    label_fr: 'Prime de responsabilité',
    kind: 'earning',
    sort_order: 80,
  },
  {
    legacyColumn: 'prime_eng',
    code: 'IFS',
    label_ar: 'منحة الالتزام',
    label_fr: 'Prime engagement',
    kind: 'earning',
    sort_order: 90,
  },
  {
    legacyColumn: 'prime_unique',
    code: 'SU',
    label_ar: 'الأجر الوحيد',
    label_fr: 'Salaire unique',
    kind: 'earning',
    sort_order: 100,
  },
  {
    legacyColumn: 'prime_enfant',
    code: 'AF',
    label_ar: 'المنح العائلية',
    label_fr: 'Allocations familiales',
    kind: 'earning',
    sort_order: 110,
  },
  {
    legacyColumn: 'prime_valeur',
    code: 'IFC',
    label_ar: 'تعويض جزافي',
    label_fr: 'IFC / prime valeur',
    kind: 'earning',
    sort_order: 120,
  },
  {
    legacyColumn: 's_brut',
    code: 'GROSS',
    label_ar: 'الأجر الخام',
    label_fr: 'Salaire brut',
    kind: 'earning',
    headerField: 'gross_enc',
    sort_order: 200,
  },
  {
    legacyColumn: 'imposable',
    code: 'TAXABLE',
    label_ar: 'القاعدة الخاضعة',
    label_fr: 'Imposable',
    kind: 'earning',
    headerField: 'taxable_enc',
    sort_order: 210,
  },
  {
    legacyColumn: 'sc',
    code: 'CNAS',
    label_ar: 'الضمان الاجتماعي',
    label_fr: 'CNAS',
    kind: 'deduction',
    headerField: 'ss_enc',
    sort_order: 300,
  },
  {
    legacyColumn: 'irg',
    code: 'IRG',
    label_ar: 'ضريبة الدخل',
    label_fr: 'IRG',
    kind: 'deduction',
    headerField: 'irg_enc',
    sort_order: 310,
  },
  {
    legacyColumn: 'mutuel',
    code: 'MUTUEL',
    label_ar: 'التعاضدية',
    label_fr: 'Mutuelle',
    kind: 'deduction',
    sort_order: 320,
  },
  {
    legacyColumn: 'oeuvre_social',
    code: 'OEUVRE',
    label_ar: 'الأعمال الاجتماعية',
    label_fr: 'Œuvres sociales',
    kind: 'deduction',
    sort_order: 330,
  },
  {
    legacyColumn: 'somme_j_prel',
    code: 'JOURS',
    label_ar: 'إقتطاع أيام الغياب',
    label_fr: 'Retenue jours absence',
    kind: 'deduction',
    sort_order: 335,
  },
  {
    legacyColumn: 'autre_prelv',
    code: 'OTHER_DED',
    label_ar: 'اقتطاعات أخرى',
    label_fr: 'Autres prélèvements',
    kind: 'deduction',
    sort_order: 340,
  },
  {
    legacyColumn: 's_net',
    code: 'NET',
    label_ar: 'الصافي',
    label_fr: 'Net à payer',
    kind: 'earning',
    headerField: 'net_enc',
    sort_order: 400,
  },
];

/**
 * Header adjustments on payslips (not line codes).
 * nbr_j_prel → absence_days; mutuel / oeuvre_social / autre_prelv → *_da for future recalc.
 */
export const PAYSLIP_ADJ_COLUMNS = {
  absenceDays: 'nbr_j_prel',
  mutuelle: 'mutuel',
  oeuvreSocial: 'oeuvre_social',
  otherDeduction: 'autre_prelv',
} as const;

/** Table priority when same (id_employe, annee, mois) exists in multiple archives. */
export const PAIE_TABLE_PRIORITY = ['t_paie_2023', 't_paie_2022', 't_paie'] as const;
