/**
 * Labels from paie_new r_cnas_global.fr3 (سند الإيرادات / cotisation SS).
 */
export const CNAS_AR = {
  title: 'سند الإيرادات',
  /** 9% — employee SS withholdings (CNAS). */
  titleSub: 'دفع الاشتراكات الفردية للضمان الاجتماعي',
  branch: 'الفرع',
  employeesSection: 'قسم المستخدمين',
  model: 'النمـــــودج',
  chapter: 'البــــاب',
  ordonnateur: 'الأمر بالصرف',
  individualSubs: 'دفع الاشتراكات الفردية للضمان الاجتماعي',
  accountNo: 'رقم الحســـــاب',
  month: 'الشــــــهر',
  sheetNo: 'رقم الورقة',
  deductionLine: 'الإقتطاع المبين في الحوالة رقم',
  amountEstimate: 'و مبلغه يقدر بـ',
  da: 'دج',
  headcount: 'عدد الموظفين :',
  /** Employee 9% — Arabic ٪ (Latin % often prints as «ç»). */
  ssAmount: 'مبلغ الضمان الاجتماعي بنسبة 9٪ :',
  /** Employer 25% (سند 25% only). */
  employerShare: 'مساهمات صاحب العمل بنسبة 25٪ :',
  total: 'المجموع :',
  activity: 'النشاط',
  subActivity: 'النشاط الفرعي',
  amountInWordsPrefix: 'يحدد هذا السند بمبلغ',
  placeLine: 'تلمسان في : ...............',
  ordonnateurSign: ': الأمر بالصرف',
  employeesTitulaire: ' مرسمين ',
  employeesContractuel: ' متعاقدين ',
  employeesMixed: ' مستخدمون ',
  fullName: 'الإسم و اللقب',
  indexPoints: 'نقاط الاستدلال',
  amount: 'المبلغ',
  defaultOrdonnateurCode: '107413',
  defaultChapitre: '02145/125',
  /** Empty — use Admin `tresor.cnas_account` / beneficiary; never print a fake number. */
  defaultAccount: '',
} as const;

export const CNAS_FR = {
  title: 'Titre de recettes',
  titleSub: 'Paiement des cotisations individuelles de sécurité sociale',
  branch: 'Article',
  employeesSection: 'Personnel',
  model: 'Modèle',
  chapter: 'Chapitre',
  ordonnateur: 'Ordonnateur',
  individualSubs: 'Paiement des cotisations individuelles de sécurité sociale',
  accountNo: 'N° de compte',
  month: 'Mois',
  sheetNo: 'N° feuille',
  deductionLine: 'Retenue portée sur le mandat n°',
  amountEstimate: 'd’un montant de',
  da: 'DA',
  headcount: 'Nombre d’agents :',
  ssAmount: 'Montant sécurité sociale à 9 % :',
  employerShare: 'Part patronale à 25 % :',
  total: 'Total :',
  activity: 'Activité',
  subActivity: 'Sous-activité',
  amountInWordsPrefix: 'Arrêté le présent titre à',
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
  defaultAccount: '',
} as const;

export type CnasLabels = typeof CNAS_AR | typeof CNAS_FR;

export function cnasLabels(locale: 'ar' | 'fr'): CnasLabels {
  return locale === 'fr' ? CNAS_FR : CNAS_AR;
}

/** Same employer rate as mandat / legacy cnas_global (s_brut × 0.25). */
export const CNAS_SS_EMPLOYER_RATE = 0.25;
