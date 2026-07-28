/**
 * Exact Memo Text strings from paie_new r_decompte_{adm,tec,cont}.fr3
 * Do not invent wording — keep typos as in the template (e.g. الضمغ / عويض).
 */

export const FR3_COMMON = {
  republic: 'الجمهوريــة الجزائريــة الديمقراطيــة الشعبيــة',
  ministry: 'وزارة الداخليـة و الجــماعـات المـحليـة و التـهيئـة العــمرانيـة',
  direction: 'المـديـرية العــامة للمـواصلات السلكـيـة و اللاسلكـيـة الوطنيـة',
  office: 'مديرية المواصلات السلكية و اللاسلكية الوطنية لولاية تلمسان',
  officeSecondary: 'آمر بالصرف الثانوي',
  title: 'تفصيــــل الحســـــاب',
  placeIn: ': تلمســــان فـــي',
  director: 'المديـــر',
  duration: 'المدة',
  twoMonths: 'شهرين ',
  /** OjorDesk payslips are monthly — use this instead of legacy bi-monthly «شهرين». */
  oneMonth: 'شهر',
  colGross: 'المبلغ الخام',
  colDeduction: 'مبلغ الإقتطاع',
  due: 'ما يجب تحصيله :',
  received: 'المحصل عليه :',
  sb: 'الأجر القاعدي SB ',
  iep: 'علاوة الخبرة المهنية (IEP)',
  poste: 'الزيادة الإستدلالية للمناصب العليا',
  ifc: 'العلاوة التكميلية الجزافية IFC',
  totalBase: 'مجموع الأجر الأساسي',
  totalIndemnities: 'مجموع التعويضات',
  cnas: 'الضمان الإجتماعي (9%)',
  irg: 'ضريبة الضمغ الشامل (IRG)',
  totalDeductions: 'مجموع الإقتطاعات',
  grandTotal: 'المجموع العام',
  net: 'المبلغ الصافي',
  stoppedAt: 'أوقفت هذه الحالة بمبلغ قدره  : ',
  wagesOf: ' مجموع الأجور المتعلقة بالسيد (ة)   ',
  marital: 'الحالة العائلية  ',
  grade: 'الرتبة الحالية',
  catNew: 'التنصيف الجديد',
  catOld: 'التصنيف القديم',
  indexPoints: 'الرقم الإستدلالي',
  function: 'الوظيفة',
  category: 'الصنف',
} as const;

/** Admin body labels (r_decompte_adm.fr3) */
export const FR3_ADM = {
  ...FR3_COMMON,
  ifs: 'عويض الخدمات الإدارية المشتركة 25% أو 40%',
  isaa: 'علاوة التعويض عن التبعية الخاصة للإدارة (10%)',
  legendIfs:
    ' تعويض الخدمات الإدارية المشتركة 25% أو 40% / تعويض التقنية الخاصة  30% أو 40% ',
  legendIra: 'تعويض عن العمل المتمركز / تعويض عن الإلزام و الخطر 20%',
  legendNuis: 'علاوة التعويض عن الضرر / تعويض المسؤولية الخاصة 20%',
} as const;

/** Technique (r_decompte_tec.fr3) — order: IFC → IFS → NUIS → IRA */
export const FR3_TEC = {
  ...FR3_COMMON,
  ifs: ' تعويض التقنية الخاصة  30% أو 40% ',
  nuis: 'علاوة التعويض عن الضرر / تعويض المسؤولية الخاصة 20%',
  ira: 'تعويض عن العمل المتمركز / تعويض عن الإلزام و الخطر 20%',
} as const;

/** Contractuel (r_decompte_cont.fr3) */
export const FR3_CONT = {
  ...FR3_COMMON,
  ifs: 'تعويض الخدمات الإدارية المشتركة 25% أو 40%',
  isaa: 'علاوة التعويض عن التبعية الخاصة للإدارة (10%)',
  totalIndemnities: 'مجموع التعويضات و المنح المختلفة',
} as const;

export type Fr3VariantCatalog = typeof FR3_ADM | typeof FR3_TEC | typeof FR3_CONT;

export function fr3CatalogForVariant(
  variant: 'administratif' | 'technique' | 'contractuel',
): Fr3VariantCatalog {
  if (variant === 'technique') return FR3_TEC;
  if (variant === 'contractuel') return FR3_CONT;
  return FR3_ADM;
}
