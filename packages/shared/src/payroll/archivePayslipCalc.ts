/**
 * Rebuild PayslipCalcResult from Paradox-imported payslip_lines so dossier /
 * R1 match the paper (ICR, archived BRUT/NET) instead of live engine formula.
 *
 * Archive discriminator: line code `BASE` (engine uses `SB`).
 */
import { floorToTen, roundToCents, type PayslipCalcResult } from './engine';

export interface ArchivePayslipLine {
  code: string;
  amount: number;
}

export function isArchivedParadoxPayslip(lines: ArchivePayslipLine[]): boolean {
  return lines.some((l) => l.code === 'BASE' || l.code === 'ICR' || l.code === 'AUTRES_IND');
}

function lineAmt(byCode: Map<string, number>, code: string): number {
  const v = byCode.get(code);
  return v != null && Number.isFinite(v) ? Number(v) : 0;
}

/**
 * Map imported Paradox element codes → engine-shaped calc for reports.
 * Prefers NET / GROSS / TAXABLE / CNAS / IRG headers when present.
 */
export function buildPayslipCalcFromArchiveLines(
  lines: ArchivePayslipLine[],
  opts?: {
    mutuelle?: number;
    oeuvreSocial?: number;
    autresPrelevements?: number;
    absenceDays?: number;
  },
): PayslipCalcResult | null {
  if (!isArchivedParadoxPayslip(lines)) return null;

  const by = new Map<string, number>();
  for (const l of lines) {
    if (!l.code) continue;
    by.set(l.code, (by.get(l.code) ?? 0) + (Number.isFinite(l.amount) ? l.amount : 0));
  }

  const sb = lineAmt(by, 'BASE');
  const iep = lineAmt(by, 'IEP');
  const salairePrincipal = roundToCents(sb + iep);

  const icr = lineAmt(by, 'ICR');
  const ipsu = lineAmt(by, 'IPSU');
  const tp = lineAmt(by, 'TP');
  const nuisance = lineAmt(by, 'NUISANCE');
  const spExtra = lineAmt(by, 'SP');
  const sujestion = lineAmt(by, 'SUJESTION');
  const autresInd = lineAmt(by, 'AUTRES_IND');

  // Taxable primes (Delphi base_imposable extras; IPSU is non-taxable)
  const taxablePrimes = roundToCents(icr + tp + nuisance + spExtra + sujestion + autresInd);
  const totalPrimes = roundToCents(taxablePrimes + ipsu);

  const indemnities = {
    isaa: 0,
    ira: 0,
    nuisance: roundToCents(nuisance),
    ifs: roundToCents(autresInd),
    ifc: roundToCents(sujestion),
  };

  const af = lineAmt(by, 'AF');
  const salaireUnique = lineAmt(by, 'SU');
  // Engine writes MAJ; older Paradox imports used MAJORATION.
  const majoration =
    lineAmt(by, 'MAJ') || lineAmt(by, 'MAJORATION');
  const totalAllocations = roundToCents(af + salaireUnique + majoration);

  const taxableFromLines = lineAmt(by, 'TAXABLE');
  const baseImposable =
    taxableFromLines > 0
      ? roundToCents(taxableFromLines)
      : roundToCents(salairePrincipal + taxablePrimes);

  const ss = lineAmt(by, 'CNAS');
  const irg = lineAmt(by, 'IRG');
  const mutuelle = opts?.mutuelle ?? lineAmt(by, 'MUTUEL');
  const oeuvreSocial = opts?.oeuvreSocial ?? lineAmt(by, 'OEUVRE');
  const retenues = lineAmt(by, 'RETENUES') + lineAmt(by, 'SOLIDARITE');
  const autresPrelevements = opts?.autresPrelevements ?? retenues;
  const absenceDays = opts?.absenceDays ?? 0;
  const absenceDeduction = 0;

  const totalPrelevements = roundToCents(
    ss + irg + mutuelle + oeuvreSocial + autresPrelevements + absenceDeduction,
  );

  // Prefer archived NET even when 0 (leave / zero-pay slips with residual ICR lines).
  // Only recompute when the NET line is absent.
  const net = by.has('NET')
    ? roundToCents(lineAmt(by, 'NET'))
    : roundToCents(baseImposable - totalPrelevements + totalAllocations);

  return {
    sb: roundToCents(sb),
    iep: roundToCents(iep),
    salairePrincipal,
    indemnities,
    totalPrimes,
    primePoste: roundToCents(ipsu),
    rendementMensuel: 0,
    baseImposable,
    ss: roundToCents(ss),
    imposable: floorToTen(baseImposable - ss),
    irg: roundToCents(irg),
    af: roundToCents(af),
    salaireUnique: roundToCents(salaireUnique),
    majoration: roundToCents(majoration),
    totalAllocations,
    mutuelle: roundToCents(mutuelle),
    oeuvreSocial: roundToCents(oeuvreSocial),
    autresPrelevements: roundToCents(autresPrelevements),
    absenceDays,
    absenceDeduction,
    absenceFactor: 1,
    absenceReduction: 0,
    totalPrelevements,
    net,
  };
}
