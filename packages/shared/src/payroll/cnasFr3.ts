/**
 * Labels from paie_new r_cnas_global.fr3 (سند الإيرادات / cotisation SS).
 */
export const CNAS_AR = {
  title: 'سند الإيــــرادات',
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
  headcount: 'عدد الموظفين :',
  ssAmount: 'مبلغ الضمان الإجتماعي :',
  employerShare: 'قسيمة صاحب العمل :',
  total: 'المجموع :',
  activity: 'النشاط',
  subActivity: 'النشاط الفرعي',
  amountInWordsPrefix: ': تحدد هذه الحالة ب',
  placeLine: '...............: تلمسان في',
  ordonnateurSign: ': الأمر بالصرف',
  employeesTitulaire: ' مرسمين ',
  employeesContractuel: ' متعاقدين ',
  employeesMixed: ' مستخدمون ',
  fullName: 'الإسم و اللقب',
  indexPoints: 'نقاط الاستدلال',
  amount: 'المبلغ',
  defaultOrdonnateurCode: '107413',
  defaultChapitre: '02145/125',
  defaultAccount: '000000123',
} as const;

export const CNAS_FR = {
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
  headcount: 'Nombre d’agents :',
  ssAmount: 'Montant sécurité sociale :',
  employerShare: 'Part patronale :',
  total: 'Total :',
  activity: 'Activité',
  subActivity: 'Sous-activité',
  amountInWordsPrefix: 'Arrêté à :',
  placeLine: 'Tlemcen, le ……………',
  ordonnateurSign: 'Ordonnateur :',
  employeesTitulaire: 'Titulaires',
  employeesContractuel: 'Contractuels',
  employeesMixed: 'Agents',
  fullName: 'Nom et prénom',
  indexPoints: 'Points d’indice',
  amount: 'Montant',
  defaultOrdonnateurCode: '107413',
  defaultChapitre: '02145/125',
  defaultAccount: '000000123',
} as const;

export type CnasLabels = typeof CNAS_AR | typeof CNAS_FR;

export function cnasLabels(locale: 'ar' | 'fr'): CnasLabels {
  return locale === 'fr' ? CNAS_FR : CNAS_AR;
}

/** Same employer rate as mandat / legacy cnas_global (s_brut × 0.25). */
export const CNAS_SS_EMPLOYER_RATE = 0.25;
