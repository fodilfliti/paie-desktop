/**
 * تفصيل الحساب (décompte) — labels/structure from paie_new
 * r_decompte_adm.fr3 / r_decompte_tec.fr3 / r_decompte_cont.fr3.
 * Amounts come from the payroll engine (same rules as calc).
 */
import type { Filiere, PayslipCalcResult } from './engine';
import { FR3_ADM, FR3_CONT, FR3_TEC, fr3CatalogForVariant } from './decompteFr3';

export type DecompteVariant = Filiere;

export type DecompteLineKind = 'pair' | 'total' | 'net';

export interface DecompteLine {
  code: string;
  label_ar: string;
  label_fr: string;
  /** ما يجب تحصيله (gross column) or due deduction. */
  amount: number;
  /** المحصل عليه — defaults to amount when omitted. */
  received?: number;
  /** Withholding on this line (مبلغ الإقتطاع). */
  deduction: number;
  deductionReceived?: number;
  section: 'earnings' | 'indemnities' | 'deductions' | 'allocations' | 'totals' | 'net';
  kind: DecompteLineKind;
}

export interface DecompteEmployeeInfo {
  matricule: string;
  fullName: string;
  gradeLabel?: string | null;
  categoryNo?: number | null;
  categoryOld?: number | null;
  indexPoints?: number | null;
  indexPointsOld?: number | null;
  functionLabel?: string | null;
  maritalStatus?: string | null;
  filiere: Filiere;
}

export interface DecompteOrgHeader {
  republic_ar: string;
  ministry_ar: string;
  direction_ar: string;
  office_ar: string;
  office_secondary_ar: string;
  place_ar: string;
  republic_fr: string;
  ministry_fr: string;
  direction_fr: string;
  office_fr: string;
  place_fr: string;
}

export interface DecompteDocument {
  variant: DecompteVariant;
  title_ar: string;
  title_fr: string;
  year: number;
  month: number;
  periodLabel_ar: string;
  periodLabel_fr: string;
  employee: DecompteEmployeeInfo;
  org: DecompteOrgHeader;
  lines: DecompteLine[];
  net: number;
  legacyFr3: string;
}

/** Institutional header — exact AR memo spacing from fr3. */
export const DEFAULT_DECOMPTE_ORG: DecompteOrgHeader = {
  republic_ar: FR3_ADM.republic,
  ministry_ar: FR3_ADM.ministry,
  direction_ar: FR3_ADM.direction,
  office_ar: FR3_ADM.office,
  office_secondary_ar: FR3_ADM.officeSecondary,
  place_ar: 'تلمسان',
  republic_fr: 'République Algérienne Démocratique et Populaire',
  ministry_fr: 'Ministère de l’Intérieur, des Collectivités Locales et de l’Aménagement du Territoire',
  direction_fr: 'Direction Générale des Transmissions Nationales',
  office_fr: 'Direction des Transmissions Nationales — Wilaya de Tlemcen',
  place_fr: 'Tlemcen',
};

const VARIANT_META: Record<
  DecompteVariant,
  { title_ar: string; title_fr: string; legacyFr3: string }
> = {
  administratif: {
    title_ar: FR3_ADM.title,
    title_fr: 'Décompte de compte',
    legacyFr3: 'r_decompte_adm.fr3',
  },
  technique: {
    title_ar: FR3_TEC.title,
    title_fr: 'Décompte de compte',
    legacyFr3: 'r_decompte_tec.fr3',
  },
  contractuel: {
    title_ar: FR3_CONT.title,
    title_fr: 'Décompte de compte',
    legacyFr3: 'r_decompte_cont.fr3',
  },
};

function periodLabelAr(year: number, month: number): string {
  const mm = String(month).padStart(2, '0');
  const lastDay = new Date(year, month, 0).getDate();
  return `من 01-${mm}-${year} إلى ${String(lastDay).padStart(2, '0')}-${mm}-${year}`;
}

function periodLabelFr(year: number, month: number): string {
  const mm = String(month).padStart(2, '0');
  const lastDay = new Date(year, month, 0).getDate();
  return `Du 01/${mm}/${year} au ${String(lastDay).padStart(2, '0')}/${mm}/${year}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function pushPair(
  lines: DecompteLine[],
  opts: {
    code: string;
    label_ar: string;
    label_fr: string;
    amount: number;
    received?: number;
    section: DecompteLine['section'];
    keepZero?: boolean;
  },
): void {
  const amount = round2(opts.amount);
  const received = round2(opts.received ?? opts.amount);
  if (!opts.keepZero && amount === 0 && received === 0) return;
  lines.push({
    code: opts.code,
    label_ar: opts.label_ar,
    label_fr: opts.label_fr,
    amount,
    received,
    deduction: 0,
    section: opts.section,
    kind: 'pair',
  });
}

function pushDeductionPair(
  lines: DecompteLine[],
  opts: {
    code: string;
    label_ar: string;
    label_fr: string;
    deduction: number;
    deductionReceived?: number;
    keepZero?: boolean;
  },
): void {
  const deduction = round2(opts.deduction);
  const deductionReceived = round2(opts.deductionReceived ?? opts.deduction);
  if (!opts.keepZero && deduction === 0 && deductionReceived === 0) return;
  lines.push({
    code: opts.code,
    label_ar: opts.label_ar,
    label_fr: opts.label_fr,
    amount: 0,
    received: 0,
    deduction,
    deductionReceived,
    section: 'deductions',
    kind: 'pair',
  });
}

function pushTotal(
  lines: DecompteLine[],
  opts: {
    code: string;
    label_ar: string;
    label_fr: string;
    amount?: number;
    deduction?: number;
  },
): void {
  lines.push({
    code: opts.code,
    label_ar: opts.label_ar,
    label_fr: opts.label_fr,
    amount: round2(opts.amount ?? 0),
    deduction: round2(opts.deduction ?? 0),
    section: 'totals',
    kind: 'total',
  });
}

/**
 * Build تفصيل الحساب rows for the worker's filière.
 * Core lines kept even at 0 so the printed form matches legacy structure.
 */
export function buildDecompteDocument(opts: {
  calc: PayslipCalcResult;
  employee: DecompteEmployeeInfo;
  year: number;
  month: number;
  org?: Partial<DecompteOrgHeader>;
}): DecompteDocument {
  const variant = opts.employee.filiere;
  const meta = VARIANT_META[variant];
  const cat = fr3CatalogForVariant(variant);
  const c = opts.calc;
  const lines: DecompteLine[] = [];

  // —— Base wage block (SB / IEP / POSTE) ——
  pushPair(lines, {
    code: 'SB',
    label_ar: cat.sb,
    label_fr: 'Salaire de base',
    amount: c.sb,
    section: 'earnings',
    keepZero: true,
  });
  pushPair(lines, {
    code: 'IEP',
    label_ar: cat.iep,
    label_fr: 'IEP',
    amount: c.iep,
    section: 'earnings',
    keepZero: true,
  });
  pushPair(lines, {
    code: 'POSTE',
    label_ar: cat.poste,
    label_fr: 'Prime de poste',
    amount: c.primePoste,
    section: 'earnings',
    keepZero: true,
  });

  const totalBase = round2(c.sb + c.iep + c.primePoste);
  pushTotal(lines, {
    code: 'TOTAL_BASE',
    label_ar: cat.totalBase,
    label_fr: 'Total salaire de base',
    amount: totalBase,
  });

  // —— Indemnities (variant-specific, fr3 order) ——
  let totalInd = 0;
  if (variant === 'administratif') {
    pushPair(lines, {
      code: 'IFC',
      label_ar: cat.ifc,
      label_fr: 'IFC',
      amount: c.indemnities.ifc,
      section: 'indemnities',
      keepZero: true,
    });
    pushPair(lines, {
      code: 'IFS',
      label_ar: FR3_ADM.ifs,
      label_fr: 'IFS admin',
      amount: c.indemnities.ifs,
      section: 'indemnities',
      keepZero: true,
    });
    pushPair(lines, {
      code: 'ISAA',
      label_ar: FR3_ADM.isaa,
      label_fr: 'ISAA',
      amount: c.indemnities.isaa,
      section: 'indemnities',
      keepZero: true,
    });
    totalInd = round2(c.indemnities.ifc + c.indemnities.ifs + c.indemnities.isaa);
  } else if (variant === 'technique') {
    pushPair(lines, {
      code: 'IFC',
      label_ar: cat.ifc,
      label_fr: 'IFC',
      amount: c.indemnities.ifc,
      section: 'indemnities',
      keepZero: true,
    });
    pushPair(lines, {
      code: 'IFS',
      label_ar: FR3_TEC.ifs,
      label_fr: 'IFS tech',
      amount: c.indemnities.ifs,
      section: 'indemnities',
      keepZero: true,
    });
    pushPair(lines, {
      code: 'NUIS',
      label_ar: FR3_TEC.nuis,
      label_fr: 'Nuisance',
      amount: c.indemnities.nuisance,
      section: 'indemnities',
      keepZero: true,
    });
    pushPair(lines, {
      code: 'IRA',
      label_ar: FR3_TEC.ira,
      label_fr: 'IRA',
      amount: c.indemnities.ira,
      section: 'indemnities',
      keepZero: true,
    });
    totalInd = round2(
      c.indemnities.ifc + c.indemnities.ifs + c.indemnities.nuisance + c.indemnities.ira,
    );
  } else {
    pushPair(lines, {
      code: 'IFC',
      label_ar: cat.ifc,
      label_fr: 'IFC',
      amount: c.indemnities.ifc,
      section: 'indemnities',
      keepZero: true,
    });
    pushPair(lines, {
      code: 'IFS',
      label_ar: FR3_CONT.ifs,
      label_fr: 'IFS contractuel',
      amount: c.indemnities.ifs,
      section: 'indemnities',
      keepZero: true,
    });
    pushPair(lines, {
      code: 'ISAA',
      label_ar: FR3_CONT.isaa,
      label_fr: 'ISAA',
      amount: c.indemnities.isaa,
      section: 'indemnities',
      keepZero: true,
    });
    // Extra contractuel indemnities (engine) — fold into total; show if non-zero
    pushPair(lines, {
      code: 'IRA',
      label_ar: FR3_TEC.ira,
      label_fr: 'IRA contractuel',
      amount: c.indemnities.ira,
      section: 'indemnities',
    });
    pushPair(lines, {
      code: 'NUIS',
      label_ar: FR3_TEC.nuis,
      label_fr: 'Nuisance contractuel',
      amount: c.indemnities.nuisance,
      section: 'indemnities',
    });
    totalInd = round2(
      c.indemnities.ifc +
        c.indemnities.ifs +
        c.indemnities.isaa +
        c.indemnities.ira +
        c.indemnities.nuisance +
        c.rendementMensuel,
    );
  }

  if (variant !== 'contractuel') {
    pushPair(lines, {
      code: 'RENDEMENT',
      label_ar: 'منحة المردودية (حصة شهرية)',
      label_fr: 'Rendement mensuel',
      amount: c.rendementMensuel,
      section: 'indemnities',
    });
    if (c.rendementMensuel) totalInd = round2(totalInd + c.rendementMensuel);
  } else if (c.rendementMensuel) {
    pushPair(lines, {
      code: 'RENDEMENT',
      label_ar: 'منحة المردودية (حصة شهرية)',
      label_fr: 'Rendement mensuel',
      amount: c.rendementMensuel,
      section: 'indemnities',
    });
  }

  pushTotal(lines, {
    code: 'TOTAL_IND',
    label_ar: cat.totalIndemnities,
    label_fr: 'Total indemnités',
    amount: totalInd,
  });

  // —— Deductions (CNAS / IRG) with due/received in الإقتطاع column ——
  pushDeductionPair(lines, {
    code: 'CNAS',
    label_ar: cat.cnas,
    label_fr: 'CNAS 9%',
    deduction: c.ss,
    keepZero: true,
  });
  pushDeductionPair(lines, {
    code: 'IRG',
    label_ar: cat.irg,
    label_fr: 'IRG',
    deduction: c.irg,
    keepZero: true,
  });
  pushDeductionPair(lines, {
    code: 'JOURS',
    label_ar: 'اقتطاع العطل والغيابات',
    label_fr: 'Absence',
    deduction: c.absenceDeduction,
  });
  pushDeductionPair(lines, {
    code: 'MUT',
    label_ar: 'التعاضدية',
    label_fr: 'Mutuelle',
    deduction: c.mutuelle,
  });
  pushDeductionPair(lines, {
    code: 'OS',
    label_ar: 'الأعمال الاجتماعية',
    label_fr: 'Œuvres sociales',
    deduction: c.oeuvreSocial,
  });
  pushDeductionPair(lines, {
    code: 'OTHER',
    label_ar: 'الحسم من الراتب',
    label_fr: 'Autres prélèvements',
    deduction: c.autresPrelevements,
  });

  const totalDed = round2(
    c.ss + c.irg + c.absenceDeduction + c.mutuelle + c.oeuvreSocial + c.autresPrelevements,
  );
  pushTotal(lines, {
    code: 'TOTAL_DED',
    label_ar: cat.totalDeductions,
    label_fr: 'Total prélèvements',
    deduction: totalDed,
  });

  // Allocations (shown when non-zero — not always on fr3 body but needed for net truth)
  pushPair(lines, {
    code: 'AF',
    label_ar: 'المنح العائلية',
    label_fr: 'Allocations familiales',
    amount: c.af,
    section: 'allocations',
  });
  pushPair(lines, {
    code: 'SU',
    label_ar: 'الأجر الوحيد',
    label_fr: 'Salaire unique',
    amount: c.salaireUnique,
    section: 'allocations',
  });
  pushPair(lines, {
    code: 'MAJ',
    label_ar: 'علاوة الأبناء فوق 10 سنوات',
    label_fr: 'Majoration',
    amount: c.majoration,
    section: 'allocations',
  });

  const grandGross = round2(totalBase + totalInd + c.af + c.salaireUnique + c.majoration);
  pushTotal(lines, {
    code: 'GRAND',
    label_ar: cat.grandTotal,
    label_fr: 'Total général',
    amount: grandGross,
    deduction: totalDed,
  });

  lines.push({
    code: 'NET',
    label_ar: cat.net,
    label_fr: 'Net à payer',
    amount: round2(c.net),
    deduction: 0,
    section: 'net',
    kind: 'net',
  });

  return {
    variant,
    title_ar: meta.title_ar,
    title_fr: meta.title_fr,
    year: opts.year,
    month: opts.month,
    periodLabel_ar: periodLabelAr(opts.year, opts.month),
    periodLabel_fr: periodLabelFr(opts.year, opts.month),
    employee: opts.employee,
    org: { ...DEFAULT_DECOMPTE_ORG, ...opts.org },
    lines,
    net: round2(c.net),
    legacyFr3: meta.legacyFr3,
  };
}

export function decompteVariantForFiliere(filiere: string | null | undefined): DecompteVariant {
  if (filiere === 'technique' || filiere === 'contractuel') return filiere;
  return 'administratif';
}
