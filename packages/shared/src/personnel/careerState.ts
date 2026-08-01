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

/** True when raw maps to a known CAREER_STATES value other than employé. */
export function isKnownInactiveCareer(raw: string | null | undefined): boolean {
  if (!raw?.trim()) return false;
  const n = normalizeCareerState(raw);
  return n !== 'employé' && (CAREER_STATES as readonly string[]).includes(n);
}

/** Canonical career for storage; unknown tokens stay employé. */
export function resolveCareerState(raw: string | null | undefined): CareerState {
  const n = normalizeCareerState(raw);
  return (CAREER_STATES as readonly string[]).includes(n) ? (n as CareerState) : 'employé';
}

/** Soft-archive flag on `employees.status_code` — list / report workforce scope. */
export type WorkforceFilter = 'active' | 'archived' | 'all';

/** Normalize status_code; missing/blank → active (`'1'`). */
export function normalizeStatusCode(raw: string | null | undefined): '1' | '0' {
  const s = String(raw ?? '1').trim() || '1';
  return s === '0' ? '0' : '1';
}

/** True when status_code means currently in the workforce (not soft-archived). */
export function isWorkforceActive(status_code?: string | null): boolean {
  return normalizeStatusCode(status_code) === '1';
}

/** Filter employees for default Active lists vs Archived / All. */
export function matchesWorkforceFilter(
  status_code: string | null | undefined,
  filter: WorkforceFilter = 'active',
): boolean {
  if (filter === 'all') return true;
  const active = isWorkforceActive(status_code);
  return filter === 'active' ? active : !active;
}

/**
 * Active for monthly payroll / rendement batch (legacy etat='1' + still employé).
 */
export function isActiveForPayroll(row: {
  status_code?: string | null;
  career_state?: string | null;
}): boolean {
  if (!isWorkforceActive(row.status_code)) return false;
  return normalizeCareerState(row.career_state) === 'employé';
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
