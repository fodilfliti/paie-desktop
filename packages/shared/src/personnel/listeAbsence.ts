/**
 * جدول الغيابات — r_liste_absence.fr3
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';

export interface ListeAbsenceRowInput {
  fullName: string;
  serviceLabel: string;
  dateFrom: string;
  dateTo: string;
  days: number;
}

export interface ListeAbsenceRow {
  lineNo: number;
  fullName: string;
  serviceLabel: string;
  dateFrom: string;
  dateTo: string;
  days: number;
}

export interface ListeAbsenceDocument {
  org: OrgHeader;
  printDate: string;
  year: number;
  month: number;
  monthLabel: string;
  rows: ListeAbsenceRow[];
  headcount: number;
  legacyFr3: string;
}

export const LISTE_ABSENCE_AR = {
  title: 'جدول الغيابات للمستخدمين',
  forMonth: 'لشهر',
  lineNo: 'الرقم',
  worker: 'الموظف (ة)',
  service: 'المصلحة',
  days: 'عدد الأيام',
  from: 'من',
  to: 'إلى',
} as const;

export const LISTE_ABSENCE_FR = {
  title: 'Tableau des absences',
  forMonth: 'Mois de',
  lineNo: 'N°',
  worker: 'Agent',
  service: 'Service',
  days: 'Jours',
  from: 'Du',
  to: 'Au',
} as const;

export type ListeAbsenceLabels = typeof LISTE_ABSENCE_AR | typeof LISTE_ABSENCE_FR;

export function listeAbsenceLabels(locale: 'ar' | 'fr'): ListeAbsenceLabels {
  return locale === 'fr' ? LISTE_ABSENCE_FR : LISTE_ABSENCE_AR;
}

const MONTH_AR = [
  '',
  'جانفي',
  'فيفري',
  'مارس',
  'أفريل',
  'ماي',
  'جوان',
  'جويلية',
  'أوت',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const MONTH_FR = [
  '',
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

export function absenceMonthLabel(month: number, locale: 'ar' | 'fr'): string {
  const m = Math.min(12, Math.max(1, Math.trunc(month)));
  return locale === 'fr' ? MONTH_FR[m]! : MONTH_AR[m]!;
}

export function buildListeAbsenceDocument(opts: {
  year: number;
  month: number;
  rows: ListeAbsenceRowInput[];
  org?: Partial<OrgHeader>;
  printDate?: string;
  locale?: 'ar' | 'fr';
}): ListeAbsenceDocument | null {
  if (opts.rows.length === 0) return null;
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const locale = opts.locale ?? 'ar';
  const rows: ListeAbsenceRow[] = opts.rows.map((r, i) => ({
    lineNo: i + 1,
    fullName: r.fullName,
    serviceLabel: r.serviceLabel || '—',
    dateFrom: r.dateFrom || '—',
    dateTo: r.dateTo || '—',
    days: r.days,
  }));
  return {
    org,
    printDate,
    year: opts.year,
    month: opts.month,
    monthLabel: absenceMonthLabel(opts.month, locale),
    rows,
    headcount: rows.length,
    legacyFr3: 'r_liste_absence.fr3',
  };
}
