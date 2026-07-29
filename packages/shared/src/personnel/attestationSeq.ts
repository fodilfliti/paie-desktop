/**
 * Yearly attestation number — legacy t_travail + personnel.num_attestation / year_attestattion.
 * Reuses the employee's number if already allocated for `year`; otherwise takes
 * MAX(attestation_no) for that year across employees + 1 (or 1 if none).
 */

export interface AttestationSeqState {
  attestation_no: number | null;
  attestation_year: number | null;
}

export interface AttestationAllocation {
  /** Display form, zero-padded to 2 digits when &lt; 10 (legacy "01"). */
  displayNo: string;
  no: number;
  year: number;
  /** True when a new number was assigned (caller must persist). */
  allocated: boolean;
}

export function formatAttestationNo(n: number): string {
  if (!Number.isFinite(n) || n < 1) return '01';
  return n < 10 ? `0${Math.trunc(n)}` : String(Math.trunc(n));
}

/**
 * Decide next attestation number for an employee in `year`.
 * @param maxForYear — MAX(attestation_no) WHERE attestation_year = year (others); null if none
 */
export function allocateAttestationNumber(
  state: AttestationSeqState,
  year: number,
  maxForYear: number | null,
): AttestationAllocation {
  const y = Math.trunc(year);
  if (
    state.attestation_year === y &&
    state.attestation_no != null &&
    state.attestation_no > 0
  ) {
    return {
      no: state.attestation_no,
      year: y,
      displayNo: formatAttestationNo(state.attestation_no),
      allocated: false,
    };
  }
  const next = (maxForYear != null && maxForYear > 0 ? maxForYear : 0) + 1;
  return {
    no: next,
    year: y,
    displayNo: formatAttestationNo(next),
    allocated: true,
  };
}
