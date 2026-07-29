/**
 * شهادة خبرة / Attestation d'expérience — r_experience.fr3
 * Past tense: worked from hire date to separation date.
 */
import { DEFAULT_ORG_HEADER, type OrgHeader } from '../config/orgHeader';
import { canPrintExperience } from './careerState';

export interface ExperienceInput {
  fullName: string;
  birthDate: string;
  birthPlace: string;
  gradeLabel: string;
  hireDate: string;
  endDate: string;
  attestationNo: string;
  attestationYear: number;
}

export interface ExperienceDocument {
  org: OrgHeader;
  printDate: string;
  fullName: string;
  birthDate: string;
  birthPlace: string;
  gradeLabel: string;
  hireDate: string;
  endDate: string;
  attestationNo: string;
  attestationYear: number;
  legacyFr3: string;
}

export const EXPERIENCE_AR = {
  title: 'شهادة عمل',
  refPrefix: 'رقم :',
  refSuffix: '/ م.ا.ا / م.م.س.ل.و',
  weCertify: 'يشهد بأن السيد (ة)',
  bornOn: 'المولود (ة) بتاريخ',
  bornAt: 'بـ',
  workedAs: 'إشتغل (ت) بصفته (ها)',
  worksAt: 'بمديرية المواصلات السلكية و اللاسلكية الوطنية',
  from: 'من',
  to: 'إلى',
  closing:
    'سلمت هذه الشهادة بناء على طلب المعني(ة) للإدلاء بها عند الحاجة.',
  placeLe: 'تلمسان في',
  director: 'المدير',
} as const;

export const EXPERIENCE_FR = {
  title: "Attestation d'expérience",
  refPrefix: 'N° :',
  refSuffix: '/ D.T.N / W.T.L',
  weCertify: 'Atteste que M./Mme',
  bornOn: 'Né(e) le',
  bornAt: 'à',
  workedAs: 'a exercé en qualité de',
  worksAt: 'à la direction des transmissions nationales',
  from: 'du',
  to: 'au',
  closing:
    "La présente attestation est établie à la demande de l'intéressé pour servir et faire valoir ce que de droit.",
  placeLe: 'Tlemcen le',
  director: 'Le directeur',
} as const;

export type ExperienceLabels = typeof EXPERIENCE_AR | typeof EXPERIENCE_FR;

export function experienceLabels(locale: 'ar' | 'fr'): ExperienceLabels {
  return locale === 'fr' ? EXPERIENCE_FR : EXPERIENCE_AR;
}

export { canPrintExperience };

export function buildExperienceDocument(opts: {
  input: ExperienceInput;
  org?: Partial<OrgHeader>;
  printDate?: string;
}): ExperienceDocument {
  const org: OrgHeader = { ...DEFAULT_ORG_HEADER, ...opts.org };
  const printDate =
    opts.printDate ??
    new Date().toISOString().slice(0, 10).replace(/-/g, '/');
  return {
    org,
    printDate,
    fullName: opts.input.fullName.trim(),
    birthDate: opts.input.birthDate.trim(),
    birthPlace: opts.input.birthPlace.trim(),
    gradeLabel: opts.input.gradeLabel.trim() || '—',
    hireDate: opts.input.hireDate.trim(),
    endDate: opts.input.endDate.trim(),
    attestationNo: opts.input.attestationNo,
    attestationYear: opts.input.attestationYear,
    legacyFr3: 'r_experience.fr3',
  };
}
