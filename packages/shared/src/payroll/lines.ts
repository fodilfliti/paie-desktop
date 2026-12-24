/**
 * Build normalized payslip_lines from engine result (draft/calculated runs).
 */
import { brutComptable, type PayslipCalcResult } from './engine';

export type PayslipLineKind = 'earning' | 'deduction' | 'net' | 'info';

export interface PayslipLineDraft {
  code: string;
  label_ar: string;
  label_fr: string;
  line_kind: PayslipLineKind;
  amount: number;
  sort_order: number;
}

/** Skip zero lines except SB/IEP/SS/IRG/NET so empty primes don’t clutter. */
export function buildCalcPayslipLines(calc: PayslipCalcResult): PayslipLineDraft[] {
  const rows: PayslipLineDraft[] = [
    {
      code: 'SB',
      label_ar: 'الراتب الأساسي',
      label_fr: 'Salaire de base',
      line_kind: 'earning',
      amount: calc.sb,
      sort_order: 10,
    },
    {
      code: 'IEP',
      label_ar: 'الخبرة المهنية',
      label_fr: 'IEP',
      line_kind: 'earning',
      amount: calc.iep,
      sort_order: 20,
    },
    {
      code: 'ISAA',
      label_ar: 'منحة إدارية',
      label_fr: 'Prime administrative',
      line_kind: 'earning',
      amount: calc.indemnities.isaa,
      sort_order: 50,
    },
    {
      code: 'IRA',
      label_ar: 'تعويض تقني',
      label_fr: 'Indemnité technique',
      line_kind: 'earning',
      amount: calc.indemnities.ira,
      sort_order: 60,
    },
    {
      code: 'NUIS',
      label_ar: 'تعويض عن الضرر / تعويض الإزعاج',
      label_fr: 'Nuisance',
      line_kind: 'earning',
      amount: calc.indemnities.nuisance,
      sort_order: 65,
    },
    {
      code: 'REGIE',
      label_ar: 'علاوة مسؤول الصندوق',
      label_fr: 'Indemnité de régie',
      line_kind: 'earning',
      amount: calc.regie ?? 0,
      sort_order: 85,
    },
    {
      code: 'POSTE',
      label_ar: 'علاوة المنصب',
      label_fr: 'Prime de poste',
      line_kind: 'earning',
      amount: calc.primePoste,
      sort_order: 80,
    },
    {
      code: 'IFS',
      label_ar: 'منحة الالتزام',
      label_fr: 'IFS',
      line_kind: 'earning',
      amount: calc.indemnities.ifs,
      sort_order: 90,
    },
    {
      code: 'IFC',
      label_ar: 'المنحة الجزافية',
      label_fr: 'IFC',
      line_kind: 'earning',
      amount: calc.indemnities.ifc,
      sort_order: 120,
    },
    {
      code: 'RENDEMENT',
      label_ar: 'منحة المردودية (شهري)',
      label_fr: 'Prime rendement (mensuel)',
      line_kind: 'earning',
      amount: calc.rendementMensuel,
      sort_order: 130,
    },
    {
      code: 'GROSS',
      label_ar: 'الأجر الخام',
      label_fr: 'Salaire brut',
      line_kind: 'info',
      // Comptable BRUT = base imposable + family (AF/SU/maj); SS/IRG use base only
      amount: brutComptable(calc),
      sort_order: 200,
    },
    {
      code: 'TAXABLE',
      label_ar: 'القاعدة الخاضعة',
      label_fr: 'Imposable',
      line_kind: 'info',
      amount: calc.imposable,
      sort_order: 210,
    },
    {
      code: 'CNAS',
      label_ar: 'الضمان الاجتماعي',
      label_fr: 'CNAS 9%',
      line_kind: 'deduction',
      amount: calc.ss,
      sort_order: 300,
    },
    {
      code: 'IRG',
      label_ar: 'ضريبة الدخل',
      label_fr: 'IRG',
      line_kind: 'deduction',
      amount: calc.irg,
      sort_order: 310,
    },
    {
      code: 'MUTUEL',
      label_ar: 'التعاضدية',
      label_fr: 'Mutuelle',
      line_kind: 'deduction',
      amount: calc.mutuelle,
      sort_order: 320,
    },
    {
      code: 'OEUVRE',
      label_ar: 'الأعمال الاجتماعية',
      label_fr: 'Œuvres sociales',
      line_kind: 'deduction',
      amount: calc.oeuvreSocial,
      sort_order: 330,
    },
    {
      code: 'JOURS',
      label_ar: 'إقتطاع أيام الغياب',
      label_fr: 'Retenue jours absence',
      line_kind: 'deduction',
      amount: calc.absenceDeduction,
      sort_order: 340,
    },
    {
      code: 'OTHER_DED',
      label_ar: 'اقتطاعات شهرية — سنة جارية',
      label_fr: 'Retenues mensuelles — année N',
      line_kind: 'deduction',
      amount: calc.autresPrelevements,
      sort_order: 350,
    },
    {
      code: 'AF',
      label_ar: 'المنح العائلية',
      label_fr: 'Allocations familiales',
      line_kind: 'earning',
      amount: calc.af,
      sort_order: 400,
    },
    {
      code: 'SU',
      label_ar: 'الأجر الوحيد',
      label_fr: 'Salaire unique',
      line_kind: 'earning',
      amount: calc.salaireUnique,
      sort_order: 410,
    },
    {
      code: 'MAJ',
      label_ar: 'منحة الأبناء فوق 10',
      label_fr: 'Majoration',
      line_kind: 'earning',
      amount: calc.majoration,
      sort_order: 420,
    },
    {
      code: 'NET',
      label_ar: 'الصافي',
      label_fr: 'Net à payer',
      line_kind: 'net',
      amount: calc.net,
      sort_order: 900,
    },
  ];

  const keepAlways = new Set(['SB', 'IEP', 'CNAS', 'IRG', 'GROSS', 'TAXABLE', 'NET']);
  return rows.filter((r) => keepAlways.has(r.code) || Math.abs(r.amount) > 0.0001);
}
