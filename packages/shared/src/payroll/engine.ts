/**
 * OjorDesk payroll engine skeleton.
 * Ported from paie_new Delphi (u_irg.pas, u_reference_tit.pas).
 * Pure functions — no DB I/O here.
 */

import { POINT_VALUE_DA } from '../types';

export type IrgCase = 'normal' | 'handicape';

export interface IrgBand {
  annualFrom: number;
  annualTo: number | null;
  rate: number;
}

export const DEFAULT_IRG_BANDS: IrgBand[] = [
  { annualFrom: 0, annualTo: 240000, rate: 0 },
  { annualFrom: 240000, annualTo: 480000, rate: 0.23 },
  { annualFrom: 480000, annualTo: 960000, rate: 0.27 },
  { annualFrom: 960000, annualTo: 1920000, rate: 0.3 },
  { annualFrom: 1920000, annualTo: 3840000, rate: 0.33 },
  { annualFrom: 3840000, annualTo: null, rate: 0.35 },
];

export const CNAS_EMPLOYEE_RATE = 0.09;
export const AF_PER_CHILD = 300;
export const SU_NO_CHILDREN = 5.5;
export const SU_WITH_CHILDREN = 800;
export const MAJORATION_PER_CHILD_OVER_10 = 11.25;
export const MAJORATION_MAX_CHILDREN = 3;

/**
 * Spouse allowances (salaire unique) apply only when married.
 * Paie_old: `xsit_fam = 'M'` + `femme_foyer = 'O'`.
 * Divorced / widowed / single → no spouse SU (children AF still paid).
 */
export function isMarriedForAllowances(maritalStatus: string | null | undefined): boolean {
  return normalizeMaritalStatus(maritalStatus) === 'متزوج';
}

/**
 * Canonical values stored / shown in the personnel form.
 * Paradox often uses M/C; UI options are Arabic.
 */
export type CanonicalMaritalStatus = 'أعزب' | 'متزوج' | 'مطلق' | 'أرمل';

export function normalizeMaritalStatus(
  maritalStatus: string | null | undefined,
): CanonicalMaritalStatus | null {
  if (!maritalStatus) return null;
  const raw = maritalStatus.trim();
  if (!raw) return null;
  const s = raw.toLowerCase();

  if (
    raw === 'متزوج' ||
    raw === 'متزوجة' ||
    raw === 'متزوّج' ||
    raw === 'متزوّجة' ||
    s === 'm' ||
    s === '1' ||
    s === 'married' ||
    s.includes('mari')
  ) {
    return 'متزوج';
  }
  if (
    raw === 'مطلق' ||
    raw === 'مطلقة' ||
    s === 'd' ||
    s.includes('divor')
  ) {
    return 'مطلق';
  }
  if (
    raw === 'أرمل' ||
    raw === 'أرملة' ||
    s === 'v' ||
    s === 'w' ||
    s.includes('veuf') ||
    s.includes('veuv') ||
    s.includes('widow')
  ) {
    return 'أرمل';
  }
  if (
    raw === 'أعزب' ||
    raw === 'عزباء' ||
    s === 'c' ||
    s === '0' ||
    s === 'single' ||
    s.includes('célib') ||
    s.includes('celib')
  ) {
    return 'أعزب';
  }
  return null;
}

/**
 * paie_new zeros majoration only for أعزب/عزباء.
 * Divorced / widowed / married with children over 10 still get majoration.
 */
export function isSingleForAllowances(maritalStatus: string | null | undefined): boolean {
  return normalizeMaritalStatus(maritalStatus) === 'أعزب';
}

/** Eligible for child majoration (>10): anyone who is not explicitly single. */
export function canReceiveMajoration(maritalStatus: string | null | undefined): boolean {
  return !isSingleForAllowances(maritalStatus);
}

export function calculateFamilyAllowance(childrenCount: number): number {
  return roundToCents(Math.max(0, childrenCount) * AF_PER_CHILD);
}

export function calculateSalaireUnique(opts: {
  spouseUnemployed: boolean;
  married: boolean;
  childrenCount: number;
}): number {
  if (!opts.spouseUnemployed || !opts.married) return 0;
  return opts.childrenCount > 0 ? SU_WITH_CHILDREN : SU_NO_CHILDREN;
}

export function calculateMajoration(opts: {
  /** Ignored: Paie_old pays majoration on children ≥ 10 whatever the marital status (031299, 031331). */
  single: boolean;
  childrenCount: number;
  childrenOver10: number;
  spouseUnemployed: boolean;
}): number {
  // paie_new: 0 children + unemployed spouse → majoration = 0
  if (opts.childrenCount === 0 && opts.spouseUnemployed) return 0;
  const over10 = Math.max(0, Number(opts.childrenOver10 ?? 0) || 0);
  const n = Math.min(over10, MAJORATION_MAX_CHILDREN);
  return roundToCents(n * MAJORATION_PER_CHILD_OVER_10);
}

/** Paie_old: AF counts children under 22 years. */
export const AF_MAX_AGE_YEARS = 22;
/** Paie_old: majoration counts children ≥10 and &lt;22. */
export const MAJORATION_MIN_AGE_YEARS = 10;

export function ageInYears(birthDate: string, asOf: Date = new Date()): number | null {
  const raw = birthDate.trim();
  if (!raw) return null;
  const b = new Date(raw.includes('T') ? raw : `${raw}T12:00:00`);
  if (Number.isNaN(b.getTime())) return null;
  let age = asOf.getFullYear() - b.getFullYear();
  const md = asOf.getMonth() - b.getMonth();
  if (md < 0 || (md === 0 && asOf.getDate() < b.getDate())) age -= 1;
  return age;
}

export type ChildDependentLike =
  | string
  | null
  | undefined
  | {
      birth_date?: string | null;
      gender?: string | null;
      is_excluded_af?: number | boolean | null;
    };

export function isMaleDependentGender(gender: string | null | undefined): boolean {
  const g = (gender ?? '').trim().toLowerCase();
  return g === 'm' || g === 'h' || g === 'male' || g === 'homme' || g === 'ذكر';
}

function childAgeIfEligible(item: ChildDependentLike, asOf: Date): number | null {
  if (!item) return null;
  if (typeof item === 'string') {
    const age = ageInYears(item, asOf);
    return age !== null && age >= 0 && age < AF_MAX_AGE_YEARS ? age : null;
  }
  if (item.is_excluded_af) return null;
  if (!item.birth_date) return null;
  const age = ageInYears(item.birth_date, asOf);
  if (age === null || age < 0) return null;
  // Boys stop at 21; girls and unset-gender children stay eligible unless excluded by checkbox.
  if (isMaleDependentGender(item.gender) && age >= AF_MAX_AGE_YEARS) return null;
  return age;
}

export function countChildrenForAf(
  items: ChildDependentLike[],
  asOf: Date = new Date(),
): number {
  return items.filter((item) => childAgeIfEligible(item, asOf) !== null).length;
}

export function countChildrenForMajoration(
  items: ChildDependentLike[],
  asOf: Date = new Date(),
): number {
  return items.filter((item) => {
    const age = childAgeIfEligible(item, asOf);
    return age !== null && age >= MAJORATION_MIN_AGE_YEARS;
  }).length;
}

/** علاوة المنصب = points poste supérieur × valeur du point */
export function calculatePrimePoste(
  posteSuperieurIndex: number | null | undefined,
  valeurPoint: number = POINT_VALUE_DA,
): number {
  const pts = Number(posteSuperieurIndex ?? 0);
  if (!Number.isFinite(pts) || pts <= 0) return 0;
  return roundToCents(pts * valeurPoint);
}

/** Round to nearest integer DA (legacy RoundTo(..., 0)). */
export function roundDa(n: number): number {
  return Math.round(n);
}

/** Round to 0.01 DA (centimes). */
/** Round to 2 decimal places using exact IEEE-754 round-half-to-even (matches Delphi Str(x:10:2)). */
export function roundToCents(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const scaled = n * 100;
  const floor = Math.floor(scaled);
  if (scaled - floor === 0.5) {
    return (floor % 2 === 0 ? floor : floor + 1) / 100;
  }
  return Math.round(scaled) / 100;
}

/** Floor imposable to tens (legacy Trunc(imposable/10)*10). */
export function floorToTen(n: number): number {
  return Math.trunc(Math.trunc(n) / 10) * 10;
}

/**
 * IRG 2022 / still current 2026 (Art. 104 CIDTA).
 * `imposable` = monthly taxable base after CNAS (same as paie_new).
 */
export function calculateIrg(
  imposableMensuel: number,
  cas: IrgCase = 'normal',
  bands: IrgBand[] = DEFAULT_IRG_BANDS,
): number {
  const soumisMens = imposableMensuel;
  const soumisAn = soumisMens * 12;

  if (soumisAn <= 360000) return 0;

  // Progressive fractions matching u_irg.pas S2..S6 construction
  let s2 = 0;
  let s3 = 0;
  let s4 = 0;
  let s5 = 0;
  let s6 = 0;

  if (soumisAn <= 480000) {
    s2 = soumisAn - 240000;
  } else {
    s2 = 240000;
    if (soumisAn <= 960000) {
      s3 = soumisAn - 480000;
    } else {
      s3 = 480000;
      if (soumisAn <= 1920000) {
        s4 = soumisAn - 960000;
      } else {
        s4 = 960000;
        if (soumisAn <= 3840000) {
          s5 = soumisAn - 1920000;
        } else {
          s5 = 1920000;
          s6 = soumisAn - 3840000;
        }
      }
    }
  }

  // Use band rates (keep structure aligned with legacy S2=23% … S6=35%)
  const r2 = bands.find((b) => b.rate === 0.23)?.rate ?? 0.23;
  const r3 = bands.find((b) => b.rate === 0.27)?.rate ?? 0.27;
  const r4 = bands.find((b) => b.rate === 0.3)?.rate ?? 0.3;
  const r5 = bands.find((b) => b.rate === 0.33)?.rate ?? 0.33;
  const r6 = bands.find((b) => b.rate === 0.35)?.rate ?? 0.35;

  const irgAn = s2 * r2 + s3 * r3 + s4 * r4 + s5 * r5 + s6 * r6;
  const irgMoisSansAbat = irgAn / 12;

  let abat40 = irgMoisSansAbat * 0.4;
  if (abat40 > 1500) abat40 = 1500;
  if (abat40 < 1000) abat40 = 1000;

  let irgMois = irgMoisSansAbat - abat40;
  let abatCasPart = irgMois;

  if (soumisMens > 30000 && soumisMens < 35000) {
    irgMois = (irgMoisSansAbat - abat40) * (137 / 51) - 27925 / 8;
  }

  if (soumisMens > 30000 && soumisMens < 42500) {
    abatCasPart = (irgMoisSansAbat - abat40) * (93 / 61) - 81213 / 41;
  } else {
    abatCasPart = irgMois;
  }

  return cas === 'normal' ? roundDa(irgMois) : roundDa(abatCasPart);
}

export function calculateCnas(baseImposable: number, rate = CNAS_EMPLOYEE_RATE): number {
  if (baseImposable <= 0) return 0;
  // Delphi 80-bit Extended 0.09 is slightly < 9/100, so exact .xx5 CNAS (e.g. 031420, 031381) rounds down.
  return roundToCents(baseImposable * rate - 1e-9);
}

export function calculateSalaireBase(pointCategorie: number, valeurPoint: number = POINT_VALUE_DA): number {
  return roundToCents(pointCategorie * valeurPoint);
}

export function calculateIep(pointEchelon: number, valeurPoint: number = POINT_VALUE_DA): number {
  return roundToCents(pointEchelon * valeurPoint);
}

/**
 * Contractuel (échelon 99) IEP: NBRE_IEP ‰ of the base — 14 ‰ (1.40 %) per year of service,
 * e.g. 16 years → 224 → 22.4 % (maj_personnel_pas.pas: xnbre_iep * xnew_base / 1000).
 */
export function calculateContractuelIep(salaireBase: number, nbreIep: number): number {
  return roundToCents((salaireBase * (Number(nbreIep) || 0)) / 1000);
}

/** IFC flat amounts by category (u_reference_tit.pas). */
export function ifcForCategory(categoryNo: number): number {
  if (categoryNo <= 0) return 0;
  if (categoryNo === 1) return 7700;
  if (categoryNo === 2) return 7400;
  if (categoryNo === 3) return 6900;
  if (categoryNo === 4) return 6400;
  if (categoryNo === 5) return 5700;
  if (categoryNo === 6) return 5000;
  if (categoryNo === 7 || categoryNo === 8) return 3800;
  if (categoryNo === 9 || categoryNo === 10) return 3100;
  return 1500; // >= 11
}

export type Filiere = 'administratif' | 'technique' | 'contractuel';

export interface IndemnityInput {
  filiere: Filiere;
  categoryNo: number;
  salairePrincipal: number; // sb + iep
  /** Grade label (AR/FR) — used for contractuel rate matrix. */
  gradeLabel?: string | null;
}

export interface IndemnityResult {
  isaa: number;
  ira: number;
  nuisance: number;
  ifs: number;
  ifc: number;
}

/**
 * Contractuel grade → indemnity rates (formula_constants.json / paie_new).
 * Matching is substring on Arabic grade name.
 */
export function contractuelRatesForGrade(gradeLabel: string | null | undefined): {
  ira: number;
  nuisance: number;
  ifs: number;
} {
  const g = (gradeLabel ?? '').trim();
  if (!g) return { ira: 0, nuisance: 0, ifs: 0 };
  if (g.includes('عون الوقاية')) return { ira: 0.25, nuisance: 0, ifs: 0 };
  if (g.includes('عامل مهني')) return { ira: 0, nuisance: 0.25, ifs: 0 };
  if (g.includes('عون الخدمة') || g.includes('حارس') || g.includes('سائق')) {
    return { ira: 0, nuisance: 0, ifs: 0.25 };
  }
  return { ira: 0, nuisance: 0, ifs: 0 };
}

export function calculateIndemnities(input: IndemnityInput): IndemnityResult {
  const sp = input.salairePrincipal;
  const ifc = ifcForCategory(input.categoryNo);
  const empty = { isaa: 0, ira: 0, nuisance: 0, ifs: 0, ifc };

  if (input.filiere === 'administratif') {
    const ifs = input.categoryNo >= 11 ? sp * 0.4 : sp * 0.25;
    return {
      ...empty,
      isaa: roundToCents(sp * 0.1),
      ifs: roundToCents(ifs),
      ifc,
    };
  }

  if (input.filiere === 'technique') {
    const ifs = input.categoryNo >= 11 ? sp * 0.4 : sp * 0.3;
    return {
      ...empty,
      ira: roundToCents(sp * 0.2),
      nuisance: roundToCents(sp * 0.2),
      ifs: roundToCents(ifs),
      ifc,
    };
  }

  // contractuel — ISAA 10% (Paradox NUISANCE field) + grade-specific + IFC
  const rates = contractuelRatesForGrade(input.gradeLabel);
  return {
    ...empty,
    isaa: roundToCents(sp * 0.1),
    ira: roundToCents(sp * rates.ira),
    nuisance: roundToCents(sp * rates.nuisance),
    ifs: roundToCents(sp * rates.ifs),
    ifc,
  };
}

export interface PayslipCalcInput {
  pointCategorie: number;
  /** Titulaire: IEP points (× point value). Contractuel: NBRE_IEP ‰ of the base. */
  pointEchelon: number;
  valeurPoint?: number;
  /** Override point value for IEP only (ignored for contractuel). */
  valeurPointIep?: number;
  filiere: Filiere;
  categoryNo: number;
  childrenCount: number;
  childrenOver10: number;
  married: boolean;
  /** أعزب/عزباء → majoration = 0; divorced/widowed still get majoration. */
  single?: boolean;
  spouseUnemployed: boolean;
  isHandicapped?: boolean;
  /** Contractuel grade name for indemnity matrix. */
  gradeLabel?: string | null;
  primePoste?: number;
  regie?: number;
  mutuelle?: number;
  oeuvreSocial?: number;
  autresPrelevements?: number;
  /** Absence / leave days withheld this month (إقتطاع العطل والغيابات). */
  absenceDays?: number;
  /** Monthly share of quarterly rendement (prime_rend_m). */
  rendementMensuel?: number;
}

export interface PayslipCalcResult {
  sb: number;
  iep: number;
  salairePrincipal: number;
  indemnities: IndemnityResult;
  totalPrimes: number;
  primePoste: number;
  regie: number;
  rendementMensuel: number;
  baseImposable: number;
  ss: number;
  imposable: number;
  irg: number;
  af: number;
  salaireUnique: number;
  majoration: number;
  totalAllocations: number;
  mutuelle: number;
  oeuvreSocial: number;
  autresPrelevements: number;
  absenceDays: number;
  /**
   * Legacy «retenue jours» line. Always 0 now: absence is applied by pro-rating the
   * salary columns (see absenceFactor), not as a separate deduction from net.
   */
  absenceDeduction: number;
  /** Share of the month paid: (30 − days) / 30, clamped 0…1. */
  absenceFactor?: number;
  /** Amount of salary base removed by the absence (full base − pro-rated base). Info only. */
  absenceReduction?: number;
  totalPrelevements: number;
  net: number;
}

/** Share of the month still paid after `absenceDays` (30-day month, clamped 0…1). */
export function absencePayFactor(absenceDays: number | null | undefined): number {
  const d = Number(absenceDays);
  if (!Number.isFinite(d) || d <= 0) return 1;
  return Math.max(0, Math.min(1, (30 - d) / 30));
}

/** Day withholding ≈ (SB+IEP)/30 × days — kept for reference / rendement-style callers. */
export function calculateAbsenceDeduction(
  salairePrincipal: number,
  absenceDays: number,
): number {
  if (!absenceDays || absenceDays <= 0) return 0;
  return roundToCents((salairePrincipal / 30) * absenceDays);
}

export function calculatePayslipReference(input: PayslipCalcInput): PayslipCalcResult {
  const valeur = input.valeurPoint ?? POINT_VALUE_DA;
  const valeurIep = input.valeurPointIep ?? valeur;
  const absenceDays = input.absenceDays ?? 0;
  // Comptable rule: absence pro-rates الرواتب / العلاوات / الزيادات (11000/12000/13000);
  // SS and IRG are then computed on that reduced base; family allowances stay whole.
  // 30 days → factor 0 → only the allowances remain (they become the net).
  const factor = absencePayFactor(absenceDays);
  const part = (n: number) => roundToCents(n * factor);

  const sbFull = calculateSalaireBase(input.pointCategorie, valeur);
  const iepFull =
    input.filiere === 'contractuel'
      ? calculateContractuelIep(sbFull, input.pointEchelon)
      : calculateIep(input.pointEchelon, valeurIep);
  const salairePrincipalFull = roundToCents(sbFull + iepFull);
  const indemnitiesFull = calculateIndemnities({
    filiere: input.filiere,
    categoryNo: input.categoryNo,
    salairePrincipal: salairePrincipalFull,
    gradeLabel: input.gradeLabel,
  });
  const primePosteFull = input.primePoste ?? 0;
  const regieFull = input.regie ?? 0;
  const rendementFull = Math.max(0, input.rendementMensuel ?? 0);
  const totalPrimesFull = roundToCents(
    indemnitiesFull.isaa +
      indemnitiesFull.ira +
      indemnitiesFull.nuisance +
      indemnitiesFull.ifs +
      indemnitiesFull.ifc +
      primePosteFull +
      regieFull +
      rendementFull,
  );
  const baseFull = roundToCents(sbFull + iepFull + totalPrimesFull);

  const sb = part(sbFull);
  const iep = part(iepFull);
  const salairePrincipal = roundToCents(sb + iep);
  const indemnities: IndemnityResult = {
    isaa: part(indemnitiesFull.isaa),
    ira: part(indemnitiesFull.ira),
    nuisance: part(indemnitiesFull.nuisance),
    ifs: part(indemnitiesFull.ifs),
    ifc: part(indemnitiesFull.ifc),
  };
  const primePoste = part(primePosteFull);
  const regie = part(regieFull);
  const rendementMensuel = part(rendementFull);
  const totalPrimes = roundToCents(
    indemnities.isaa +
      indemnities.ira +
      indemnities.nuisance +
      indemnities.ifs +
      indemnities.ifc +
      primePoste +
      regie +
      rendementMensuel,
  );
  const baseImposable = roundToCents(sb + iep + totalPrimes);
  const ss = calculateCnas(baseImposable);
  const imposable = floorToTen(baseImposable - ss);
  const irgMode = input.isHandicapped ? 'handicape' : 'normal';
  // Absence pro-rates full-month IRG by (30 - days) / 30 (matches Paie_old / DZ payroll).
  const irg =
    absenceDays > 0
      ? part(calculateIrg(floorToTen(baseFull - calculateCnas(baseFull)), irgMode))
      : calculateIrg(imposable, irgMode);
  const af = calculateFamilyAllowance(input.childrenCount);
  const salaireUnique = calculateSalaireUnique({
    spouseUnemployed: input.spouseUnemployed,
    married: input.married,
    childrenCount: input.childrenCount,
  });
  const majoration = calculateMajoration({
    single: input.single ?? false,
    childrenCount: input.childrenCount,
    childrenOver10: input.childrenOver10,
    spouseUnemployed: input.spouseUnemployed,
  });
  const totalAllocations = roundToCents(af + salaireUnique + majoration);
  const mutuelle = input.mutuelle ?? 0;
  const oeuvreSocial = input.oeuvreSocial ?? 0;
  const autres = input.autresPrelevements ?? 0;
  // Absence already applied by pro-rating the base (no second deduction from net).
  const absenceDeduction = 0;
  const absenceReduction = roundToCents(baseFull - baseImposable);
  const totalPrelevements = roundToCents(
    ss + irg + mutuelle + oeuvreSocial + autres + absenceDeduction,
  );
  const net = roundToCents(baseImposable - totalPrelevements + totalAllocations);

  return {
    sb,
    iep,
    salairePrincipal,
    indemnities,
    totalPrimes,
    primePoste,
    regie,
    rendementMensuel,
    baseImposable,
    ss,
    imposable,
    irg,
    af,
    salaireUnique,
    majoration,
    totalAllocations,
    mutuelle,
    oeuvreSocial,
    autresPrelevements: autres,
    absenceDays,
    absenceDeduction,
    absenceFactor: factor,
    absenceReduction,
    totalPrelevements,
    net,
  };
}

/**
 * Brut comptable (UI / paper BRUT): base imposable + AF + salaire unique + majoration.
 * SS/IRG stay on baseImposable only — family is display/net, not taxable.
 */
export function brutComptable(calc: PayslipCalcResult): number {
  return roundToCents(
    calc.baseImposable + calc.af + calc.salaireUnique + (calc.majoration ?? 0),
  );
}
