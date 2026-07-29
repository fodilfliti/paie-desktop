/**
 * بطاقة موظف / Fiche employé — r_employe.fr3
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';

export interface FicheEmployeInput {
  matricule: string;
  lastNameAr: string;
  firstNameAr: string;
  lastNameFr: string;
  firstNameFr: string;
  nin: string;
  birthDate: string;
  birthPlace: string;
  address: string;
  phone: string;
  cnas: string;
  hireDate: string;
  employmentType: string;
  statusCode: string;
  filiere: string;
  serviceLabel: string;
  gradeLabel: string;
  categoryNo: string;
  echelon: string;
  baseIndex: string;
  maritalStatus: string;
  childrenCount: string;
}

export interface FicheEmployeDocument {
  org: OrgHeader;
  printDate: string;
  fields: FicheEmployeInput;
  legacyFr3: string;
}

export const FICHE_EMPLOYE_AR = {
  title: 'بطاقة موظف',
  matricule: 'رقم التسجيل',
  lastNameAr: 'اللقب (عربي)',
  firstNameAr: 'الاسم (عربي)',
  lastNameFr: 'اللقب (لاتيني)',
  firstNameFr: 'الاسم (لاتيني)',
  nin: 'رقم التعريف الوطني',
  birthDate: 'تاريخ الميلاد',
  birthPlace: 'مكان الميلاد',
  address: 'العنوان',
  phone: 'الهاتف',
  cnas: 'رقم الضمان الاجتماعي',
  hireDate: 'تاريخ التوظيف',
  employmentType: 'نوع التوظيف',
  status: 'الحالة',
  filiere: 'الشعبة',
  service: 'المصلحة',
  grade: 'الرتبة',
  category: 'الصنف',
  echelon: 'الدرجة',
  baseIndex: 'النقطة الأساسية',
  marital: 'الحالة العائلية',
  children: 'عدد الأبناء',
} as const;

export const FICHE_EMPLOYE_FR = {
  title: 'Fiche employé',
  matricule: 'Matricule',
  lastNameAr: 'Nom (AR)',
  firstNameAr: 'Prénom (AR)',
  lastNameFr: 'Nom (FR)',
  firstNameFr: 'Prénom (FR)',
  nin: 'NIN',
  birthDate: 'Date de naissance',
  birthPlace: 'Lieu de naissance',
  address: 'Adresse',
  phone: 'Téléphone',
  cnas: 'N° CNAS',
  hireDate: "Date d'entrée",
  employmentType: "Type d'emploi",
  status: 'Statut',
  filiere: 'Filière',
  service: 'Service',
  grade: 'Grade',
  category: 'Catégorie',
  echelon: 'Échelon',
  baseIndex: 'Indice de base',
  marital: 'Situation familiale',
  children: "Nombre d'enfants",
} as const;

export type FicheEmployeLabels = typeof FICHE_EMPLOYE_AR | typeof FICHE_EMPLOYE_FR;

export function ficheEmployeLabels(locale: 'ar' | 'fr'): FicheEmployeLabels {
  return locale === 'fr' ? FICHE_EMPLOYE_FR : FICHE_EMPLOYE_AR;
}

export function buildFicheEmployeDocument(opts: {
  input: FicheEmployeInput;
  org?: Partial<OrgHeader>;
  printDate?: string;
}): FicheEmployeDocument {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  return {
    org,
    printDate,
    fields: opts.input,
    legacyFr3: 'r_employe.fr3',
  };
}
