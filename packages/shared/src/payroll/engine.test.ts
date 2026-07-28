/**
 * Golden tests for payroll engine eligibility / family / IRG / poste / absence.
 * Run: npm run test -w @paie/shared
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AF_PER_CHILD,
  MAJORATION_PER_CHILD_OVER_10,
  SU_NO_CHILDREN,
  SU_WITH_CHILDREN,
  calculateAbsenceDeduction,
  calculateFamilyAllowance,
  calculateIndemnities,
  calculateIrg,
  calculateMajoration,
  calculatePayslipReference,
  calculatePrimePoste,
  calculateSalaireUnique,
  countChildrenForAf,
  countChildrenForMajoration,
  isMarriedForAllowances,
  isSingleForAllowances,
} from './engine';
import { buildDecompteDocument } from './decompte';

const baseInput = {
  pointCategorie: 498,
  pointEchelon: 25,
  categoryNo: 11,
  filiere: 'administratif' as const,
  childrenCount: 0,
  childrenOver10: 0,
  married: false,
  single: false,
  spouseUnemployed: false,
};

describe('marital eligibility helpers', () => {
  it('married labels', () => {
    assert.equal(isMarriedForAllowances('متزوج'), true);
    assert.equal(isMarriedForAllowances('متزوجة'), true);
    assert.equal(isMarriedForAllowances('marié'), true);
    assert.equal(isMarriedForAllowances('M'), true);
  });

  it('divorced / widowed / single are not married', () => {
    assert.equal(isMarriedForAllowances('مطلق'), false);
    assert.equal(isMarriedForAllowances('أرمل'), false);
    assert.equal(isMarriedForAllowances('أعزب'), false);
    assert.equal(isMarriedForAllowances(null), false);
  });

  it('only explicit single gates majoration', () => {
    assert.equal(isSingleForAllowances('أعزب'), true);
    assert.equal(isSingleForAllowances('عزباء'), true);
    assert.equal(isSingleForAllowances('célibataire'), true);
    assert.equal(isSingleForAllowances('مطلق'), false);
    assert.equal(isSingleForAllowances('أرمل'), false);
    assert.equal(isSingleForAllowances('متزوج'), false);
    assert.equal(isSingleForAllowances(null), false);
  });
});

describe('family allowances matrix', () => {
  it('single → AF if children, SU=0, maj=0', () => {
    const r = calculatePayslipReference({
      ...baseInput,
      childrenCount: 2,
      childrenOver10: 1,
      married: false,
      single: true,
      spouseUnemployed: false,
    });
    assert.equal(r.af, 2 * AF_PER_CHILD);
    assert.equal(r.salaireUnique, 0);
    assert.equal(r.majoration, 0);
  });

  it('married + spouse عاطل + 0 children → SU=5.50, maj=0', () => {
    assert.equal(
      calculateSalaireUnique({ spouseUnemployed: true, married: true, childrenCount: 0 }),
      SU_NO_CHILDREN,
    );
    assert.equal(
      calculateMajoration({
        single: false,
        childrenCount: 0,
        childrenOver10: 0,
        spouseUnemployed: true,
      }),
      0,
    );
  });

  it('married + spouse عاطل + children → SU=800, AF, maj by over-10', () => {
    const r = calculatePayslipReference({
      ...baseInput,
      childrenCount: 3,
      childrenOver10: 2,
      married: true,
      single: false,
      spouseUnemployed: true,
    });
    assert.equal(r.salaireUnique, SU_WITH_CHILDREN);
    assert.equal(r.af, 3 * AF_PER_CHILD);
    assert.equal(r.majoration, 2 * MAJORATION_PER_CHILD_OVER_10);
  });

  it('married + spouse working → SU=0, AF+maj as usual', () => {
    const r = calculatePayslipReference({
      ...baseInput,
      childrenCount: 2,
      childrenOver10: 1,
      married: true,
      single: false,
      spouseUnemployed: false,
    });
    assert.equal(r.salaireUnique, 0);
    assert.equal(r.af, 600);
    assert.equal(r.majoration, MAJORATION_PER_CHILD_OVER_10);
  });

  it('divorced + children over 10 → SU=0, maj > 0, AF > 0', () => {
    const r = calculatePayslipReference({
      ...baseInput,
      childrenCount: 2,
      childrenOver10: 2,
      married: false,
      single: false,
      spouseUnemployed: false,
    });
    assert.equal(r.salaireUnique, 0);
    assert.ok(r.majoration > 0);
    assert.ok(r.af > 0);
    assert.equal(r.majoration, 2 * MAJORATION_PER_CHILD_OVER_10);
  });

  it('widowed + children → same as divorced for SU/maj', () => {
    assert.equal(isMarriedForAllowances('أرملة'), false);
    assert.equal(isSingleForAllowances('أرملة'), false);
    const maj = calculateMajoration({
      single: false,
      childrenCount: 1,
      childrenOver10: 1,
      spouseUnemployed: false,
    });
    assert.equal(maj, MAJORATION_PER_CHILD_OVER_10);
    assert.equal(calculateSalaireUnique({ spouseUnemployed: true, married: false, childrenCount: 1 }), 0);
  });

  it('AF is flat 300 × n (paie_new, not Paie_old brackets)', () => {
    assert.equal(calculateFamilyAllowance(6), 1800);
    assert.equal(calculateFamilyAllowance(0), 0);
  });
});

describe('age-aware dependent counts', () => {
  const asOf = new Date('2026-07-28T12:00:00');

  it('AF counts under 22 only', () => {
    assert.equal(
      countChildrenForAf(['2010-01-15', '2000-01-01', '2020-06-01'], asOf),
      2,
    );
  });

  it('majoration counts ≥10 and <22', () => {
    assert.equal(
      countChildrenForMajoration(['2010-01-15', '2020-06-01', '2000-01-01'], asOf),
      1,
    );
  });
});

describe('IRG / poste / absence / contractuel', () => {
  it('handicapé IRG band differs from normal at mid band', () => {
    const normal = calculateIrg(32000, 'normal');
    const handi = calculateIrg(32000, 'handicape');
    assert.notEqual(normal, handi);
    assert.ok(handi >= 0);
    assert.ok(normal >= 0);
  });

  it('poste points → primePoste', () => {
    assert.equal(calculatePrimePoste(10, 45), 450);
    assert.equal(calculatePrimePoste(0), 0);
    const r = calculatePayslipReference({
      ...baseInput,
      married: true,
      primePoste: calculatePrimePoste(10),
    });
    assert.equal(r.primePoste, 450);
  });

  it('absence days → deduction on SB+IEP', () => {
    const r = calculatePayslipReference({
      ...baseInput,
      married: true,
      absenceDays: 3,
    });
    const expected = calculateAbsenceDeduction(r.salairePrincipal, 3);
    assert.equal(r.absenceDeduction, expected);
    assert.ok(r.absenceDeduction > 0);
  });

  it('contractuel grade rates', () => {
    const sp = 20000;
    const guard = calculateIndemnities({
      filiere: 'contractuel',
      categoryNo: 5,
      salairePrincipal: sp,
      gradeLabel: 'عون الوقاية',
    });
    assert.equal(guard.ira, 5000);
    assert.equal(guard.nuisance, 0);
    assert.equal(guard.ifs, 0);
    assert.ok(guard.ifc > 0);

    const pro = calculateIndemnities({
      filiere: 'contractuel',
      categoryNo: 5,
      salairePrincipal: sp,
      gradeLabel: 'عامل مهني من المستوى الأول 8 سا',
    });
    assert.equal(pro.nuisance, 5000);
    assert.equal(pro.ira, 0);

    const driver = calculateIndemnities({
      filiere: 'contractuel',
      categoryNo: 5,
      salairePrincipal: sp,
      gradeLabel: 'سائق سيارة من المستوى الأول',
    });
    assert.equal(driver.ifs, 5000);
  });
});

describe('decompte تفصيل الحساب', () => {
  it('admin variant keeps ISAA/IFS and maps to adm fr3', () => {
    const calc = calculatePayslipReference({
      ...baseInput,
      filiere: 'administratif',
      married: true,
      childrenCount: 1,
    });
    const doc = buildDecompteDocument({
      calc,
      year: 2026,
      month: 7,
      employee: {
        matricule: 'T-1',
        fullName: 'اختبار',
        filiere: 'administratif',
        categoryNo: 11,
      },
    });
    assert.equal(doc.legacyFr3, 'r_decompte_adm.fr3');
    assert.ok(doc.title_fr.includes('Décompte'));
    assert.ok(doc.lines.some((l) => l.code === 'ISAA'));
    assert.ok(doc.lines.some((l) => l.code === 'IFS'));
    assert.ok(doc.lines.some((l) => l.code === 'NET' && l.amount === calc.net));
  });

  it('tech variant includes IRA/NUIS', () => {
    const calc = calculatePayslipReference({
      ...baseInput,
      filiere: 'technique',
      married: false,
      single: true,
    });
    const doc = buildDecompteDocument({
      calc,
      year: 2026,
      month: 7,
      employee: { matricule: 'T-2', fullName: 'تقني', filiere: 'technique' },
    });
    assert.equal(doc.legacyFr3, 'r_decompte_tec.fr3');
    assert.ok(doc.lines.some((l) => l.code === 'IRA' && l.amount > 0));
    assert.ok(doc.lines.some((l) => l.code === 'NUIS' && l.amount > 0));
  });
});
