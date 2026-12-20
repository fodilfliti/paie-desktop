/**
 * Labels from paie_new r_cos.fr3 (سند الإيرادات — œuvre sociale detail list).
 */
export const COS_AR = {
  title: 'سند الإيرادات',
  /** Œuvre sociale / COS contribution. */
  titleSub: 'دفع مساهمة الخدمات الاجتماعية',
  branch: 'الفرع',
  employeesSection: 'قسم المستخدمين',
  model: 'النمـــــودج',
  chapter: 'البــــاب',
  ordonnateur: 'الأمر بالصرف',
  individualSubs: 'دفع مساهمة الخدمات الاجتماعية',
  accountNo: 'رقم الحســـــاب',
  month: 'الشــــــهر',
  sheetNo: 'رقم الورقة',
  deductionLine: 'الإقتطاع المبين في الحوالة رقم',
  amountEstimate: 'و مبلغه يقدر بـ',
  da: 'دج',
  registrationNo: 'رقم التسجيل',
  fullName: 'الإسم و اللقب',
  amount: 'المبلغ',
  amountInWordsPrefix: 'يحدد هذا السند بمبلغ',
  headcount: 'عدد الموظفين :',
  /** COS sanad shows this debt only (not 9% / 25%). */
  osAmount: 'مبلغ مساهمة الخدمات الاجتماعية :',
  /** Kept for legacy fields; not printed on the COS sanad body. */
  ninePct: 'مبلغ الضمان الاجتماعي بنسبة 9٪ :',
  total: 'المجموع :',
  activity: 'النشاط',
  subActivity: 'النشاط الفرعي',
  placeLine: 'تلمسان في : ...............',
  ordonnateurSign: ': الأمر بالصرف',
  employeesTitulaire: ' مرسمين ',
  employeesContractuel: ' متعاقدين ',
  employeesMixed: ' مستخدمون ',
  defaultOrdonnateurCode: '107413',
  defaultChapitre: '02145/125',
  /** Empty — use Admin `tresor.cos_account`; never print a fake number. */
  defaultAccount: '',
} as const;

export const COS_FR = {
  title: 'Titre de recettes',
  titleSub: 'Paiement de la contribution aux œuvres sociales',
  branch: 'Article',
  employeesSection: 'Personnel',
  model: 'Modèle',
  chapter: 'Chapitre',
  ordonnateur: 'Ordonnateur',
  individualSubs: 'Paiement de la contribution aux œuvres sociales',
  accountNo: 'N° de compte',
  month: 'Mois',
  sheetNo: 'N° feuille',
  deductionLine: 'Retenue portée sur le mandat n°',
  amountEstimate: 'd’un montant de',
  da: 'DA',
  registrationNo: 'N° d’immatriculation',
  fullName: 'Nom et prénom',
  amount: 'Montant',
  amountInWordsPrefix: 'Arrêté le présent titre à',
  headcount: 'Nombre d’agents :',
  osAmount: 'Montant de la contribution aux œuvres sociales :',
  ninePct: 'Montant sécurité sociale à 9 % :',
  total: 'Total :',
  activity: 'Activité',
  subActivity: 'Sous-activité',
  placeLine: 'Tlemcen, le ……………',
  ordonnateurSign: 'Ordonnateur :',
  employeesTitulaire: 'Titulaires',
  employeesContractuel: 'Contractuels',
  employeesMixed: 'Agents',
  defaultOrdonnateurCode: '107413',
  defaultChapitre: '02145/125',
  defaultAccount: '',
} as const;

export type CosLabels = typeof COS_AR | typeof COS_FR;

export function cosLabels(locale: 'ar' | 'fr'): CosLabels {
  return locale === 'fr' ? COS_FR : COS_AR;
}

/** 9/100 line on COS global (same rate as CNAS employee 9%). */
export const COS_NINE_PCT_RATE = 0.09;
