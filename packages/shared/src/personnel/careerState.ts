/**
 * Career-state gates for attestation travail vs expérience (legacy type_etat).
 */

export const CAREER_STATES = [
  'employé',
  'retraité',
  'transféré',
  'mise_dispo',
  'détaché',
  'démissioné',
] as const;

export type CareerState = (typeof CAREER_STATES)[number];

const EXPERIENCE_STATES = new Set<string>([
  'retraité',
  'transfere',
  'transféré',
  'mise_dispo',
  'detache',
  'détaché',
  'demissione',
  'démissioné',
  'retraite',
]);

function norm(raw: string | null | undefined): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

/** Normalize stored value for comparisons (accents stripped). */
export function normalizeCareerState(raw: string | null | undefined): string {
  const n = norm(raw);
  if (!n || n === 'employe' || n === 'active' || n === '1') return 'employé';
  if (n.includes('retrait')) return 'retraité';
  if (n.includes('transfert') || n === 'transfere') return 'transféré';
  if (n.includes('dispo')) return 'mise_dispo';
  if (n.includes('detach')) return 'détaché';
  if (n.includes('demiss')) return 'démissioné';
  return String(raw ?? '').trim() || 'employé';
}

/** Legacy attestation_expClick: blocked while still « employé ». */
export function canPrintExperience(careerState: string | null | undefined): boolean {
  const n = norm(careerState);
  if (!n || n === 'employe' || n === 'active' || n === '1') return false;
  return EXPERIENCE_STATES.has(n) || EXPERIENCE_STATES.has(normalizeCareerState(careerState));
}

/** Legacy attestation_travailClick: employé or transféré. */
export function canPrintWorkAttestation(careerState: string | null | undefined): boolean {
  const s = normalizeCareerState(careerState);
  return s === 'employé' || s === 'transféré';
}
