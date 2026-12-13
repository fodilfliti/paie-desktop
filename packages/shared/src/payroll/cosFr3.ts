/**
 * Labels from paie_new r_cos.fr3 (سند الإيرادات — œuvre sociale detail list).
 */
export const COS_AR = {
  title: 'ســــند الإيــــــرادات',
  branch: 'الفرع',
  employeesSection: 'قسم المستخدمين',
  model: 'النمـــــودج',
  chapter: 'البــــاب',
  ordonnateur: 'الأمر بالصرف',
  individualSubs: 'الإشتراكـــات الفرديـــــة',
  accountNo: 'رقم الحســـــاب',
  month: 'الشــــــهر',
  sheetNo: 'رقم الورقة',
  deductionLine: '...... الإقتطاع المبين في الحوالة رقم',
  amountEstimate: ': و مبلغه يقدر ب',
  registrationNo: 'رقم التسجيل',
  fullName: 'الإسم و اللقب',
  amount: 'المبلغ',
  amountInWordsPrefix: ': يحدد هذا السند ب',
  headcount: 'عدد الموظفين :',
  osAmount: 'مبلغ الإقتطاع :',
  ninePct: '9% :',
  total: 'المجموع :',
  activity: 'النشاط',
  subActivity: 'النشاط الفرعي',
  placeLine: '...............: تلمسان في',
  ordonnateurSign: ': الأمر بالصرف',
  employeesTitulaire: ' مرسمين ',
  employeesContractuel: ' متعاقدين ',
  employeesMixed: ' مستخدمون ',
  defaultOrdonnateurCode: '107413',
  defaultChapitre: '02145/125',
  defaultAccount: '000000123',
} as const;

export const COS_FR = {
  title: 'Titre de recettes',
  branch: 'Article',
  employeesSection: 'Personnel',
  model: 'Modèle',
  chapter: 'Chapitre',
  ordonnateur: 'Ordonnateur',
  individualSubs: 'Cotisations individuelles',
  accountNo: 'N° de compte',
  month: 'Mois',
  sheetNo: 'N° feuille',
  deductionLine: 'Retenue portée sur le mandat n° ……',
  amountEstimate: 'd’un montant de :',
  registrationNo: 'N° d’immatriculation',
  fullName: 'Nom et prénom',
  amount: 'Montant',
  amountInWordsPrefix: 'Arrêté à :',
  headcount: 'Nombre d’agents :',
  osAmount: 'Montant de la retenue :',
  ninePct: '9% :',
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
  defaultAccount: '000000123',
} as const;

export type CosLabels = typeof COS_AR | typeof COS_FR;

export function cosLabels(locale: 'ar' | 'fr'): CosLabels {
  return locale === 'fr' ? COS_FR : COS_AR;
}

/** 9/100 line on COS global (same rate as CNAS employee 9%). */
export const COS_NINE_PCT_RATE = 0.09;
