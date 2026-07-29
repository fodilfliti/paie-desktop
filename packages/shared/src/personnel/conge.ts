/**
 * رخصة إجازة سنوية — r_conge.fr3
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { formatAttestationNo } from './attestationSeq';

export interface CongeInput {
  fullName: string;
  gradeLabel: string;
  serviceLabel: string;
  leaveType: string;
  nature: string;
  interim: string;
  dateFrom: string;
  dateTo: string;
  daysTaken: number;
  daysRemaining: number;
  totalDays: number;
  debtYears: number;
  addressAbroad: string;
  certNo: string;
  certYear: number;
}

export interface CongeDocument {
  org: OrgHeader;
  printDate: string;
  fields: CongeInput;
  abroad: boolean;
  legacyFr3: string;
}

export const CONGE_AR = {
  title: 'رخصة إجازة سنوية',
  refPrefix: 'رقم :',
  refSuffix: '/ م.ا.ا / م.م.س.ل.و',
  fullName: 'اللقب و الإسم',
  grade: 'الرتبة',
  service: 'المصلحة',
  leaveType: 'نوعية الإجازة',
  nature: 'طبيعة الإجازة',
  interim: 'المستخلف',
  duration: 'مدة الإجازة',
  from: 'من',
  to: 'إلى',
  accepted: 'طلب الإجازة: مقبول',
  total: 'مجموع الإجازات',
  taken: 'الإجازة المؤخوذة',
  remaining: 'الإجازة المتبقية',
  debt: 'الديون (سنوات)',
  address: 'العنوان بالخارج',
  hrBox: 'خاص بمصلحة المستخدمين',
  placeLe: 'تلمسان في',
  director: 'المدير',
  daysUnit: 'يوما',
} as const;

export const CONGE_FR = {
  title: 'Autorisation de congé annuel',
  refPrefix: 'N° :',
  refSuffix: '/ D.T.N / W.T.L',
  fullName: 'Nom et prénom',
  grade: 'Grade',
  service: 'Service',
  leaveType: "Type de congé",
  nature: 'Nature',
  interim: 'Intérimaire',
  duration: 'Durée',
  from: 'Du',
  to: 'Au',
  accepted: 'Demande acceptée',
  total: 'Total des congés',
  taken: 'Congé pris',
  remaining: 'Congé restant',
  debt: 'Dettes (années)',
  address: 'Adresse à l’étranger',
  hrBox: 'Réservé au service du personnel',
  placeLe: 'Tlemcen le',
  director: 'Le directeur',
  daysUnit: 'jours',
} as const;

export type CongeLabels = typeof CONGE_AR | typeof CONGE_FR;

export function congeLabels(locale: 'ar' | 'fr'): CongeLabels {
  return locale === 'fr' ? CONGE_FR : CONGE_AR;
}

export function isAbroadNature(nature: string | null | undefined): boolean {
  const n = String(nature ?? '').trim().toLowerCase();
  if (!n) return false;
  if (n.includes('داخل') || n.includes('national') || n === 'local') return false;
  return n.includes('خارج') || n.includes('etranger') || n.includes('étranger') || n.includes('abroad');
}

export function formatLeaveCertNo(n: number): string {
  return formatAttestationNo(n);
}

export function buildCongeDocument(opts: {
  input: CongeInput;
  org?: Partial<OrgHeader>;
  printDate?: string;
}): CongeDocument {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const abroad = isAbroadNature(opts.input.nature);
  return {
    org,
    printDate,
    fields: opts.input,
    abroad,
    legacyFr3: abroad ? 'r_conge_ext.fr3' : 'r_conge.fr3',
  };
}
