/**
 * شهادة عمل / Attestation de travail — r_travail.fr3 / r_travail_fr.fr3
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';

export interface AttestationInput {
  fullName: string;
  birthDate: string;
  birthPlace: string;
  gradeLabel: string;
  hireDate: string;
  attestationNo: string;
  attestationYear: number;
}

export interface AttestationDocument {
  org: OrgHeader;
  printDate: string;
  fullName: string;
  birthDate: string;
  birthPlace: string;
  gradeLabel: string;
  hireDate: string;
  attestationNo: string;
  attestationYear: number;
  refCode: string;
  legacyFr3: string;
}

export const ATTESTATION_AR = {
  title: 'شهادة عمل',
  refPrefix: 'رقم :',
  refSuffix: '/ ع.م.م / م.إ.و.ت',
  weCertify: 'نشهد نحن الموقعون أسفله أن السيد(ة)',
  bornOn: 'المولود(ة) في',
  bornAt: 'بـ',
  worksAt: 'يعمل(تعمل) بمديرية المواصلات الوطنية و الإعلام الآلي',
  grade: 'الرتبة ( أو )',
  since: 'منذ تاريخ',
  untilToday: 'إلى يومنا هذا',
  closing:
    '. سلمت هذه الشهادة بناء على طلب المعني(ة) للإدلاء بها عند الحاجة.',
  placeLe: 'تلمسان في',
  director: 'المدير',
} as const;

export const ATTESTATION_FR = {
  title: 'Attestation de travail',
  refPrefix: 'N° :',
  refSuffix: '/ D.T.N / W.T.L',
  weCertify:
    'Le directeur des transmissions nationales de la wilaya de Tlemcen, atteste que :',
  bornOn: 'Né(e) le',
  bornAt: 'à',
  worksAt: 'La direction des transmissions nationales',
  grade: 'Grade',
  since: 'Depuis le',
  untilToday: 'à ce jour',
  closing:
    "La présente attestation est établie à la demande de l'intéressé pour servir et faire valoir ce que de droit",
  placeLe: 'Tlemcen le',
  director: 'Le directeur',
} as const;

export type AttestationLabels = typeof ATTESTATION_AR | typeof ATTESTATION_FR;

export function attestationLabels(locale: 'ar' | 'fr'): AttestationLabels {
  return locale === 'fr' ? ATTESTATION_FR : ATTESTATION_AR;
}

export function buildAttestationDocument(opts: {
  input: AttestationInput;
  org?: Partial<OrgHeader>;
  printDate?: string;
  locale?: 'ar' | 'fr';
}): AttestationDocument {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  const legacyFr3 =
    opts.locale === 'fr' ? 'r_travail_fr.fr3' : 'r_travail.fr3';
  return {
    org,
    printDate,
    fullName: opts.input.fullName.trim(),
    birthDate: opts.input.birthDate.trim(),
    birthPlace: opts.input.birthPlace.trim(),
    gradeLabel: opts.input.gradeLabel.trim() || '—',
    hireDate: opts.input.hireDate.trim(),
    attestationNo: opts.input.attestationNo,
    attestationYear: opts.input.attestationYear,
    refCode: `${opts.input.attestationNo}/${opts.input.attestationYear}`,
    legacyFr3,
  };
}
