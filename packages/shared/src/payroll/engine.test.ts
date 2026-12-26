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
  calculateCnas,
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
  normalizeMaritalStatus,
  roundToCents,
  brutComptable,
} from './engine';
import { buildDecompteDocument } from './decompte';
import { buildDecompteHtml } from './decompteHtml';
import { buildBulletinDocument, buildBulletinDocuments } from './bulletin';
import { buildBulletinHtml } from './bulletinHtml';
import { BULLETIN_AR, BULLETIN_FR } from './bulletinFr3';
import { buildMandatDocuments, buildMandatPriDocuments } from './mandat';
import { buildMandatHtml } from './mandatHtml';
import { MANDAT_AR, MANDAT_SS_EMPLOYER_RATE } from './mandatFr3';
import { amountInWords } from './amountWords';
import { buildCnasDetailDocuments, buildCnasDocuments } from './cnas';
import { buildCnasDetailHtml, buildCnasHtml } from './cnasHtml';
import { CNAS_AR, CNAS_SS_EMPLOYER_RATE } from './cnasFr3';
import { buildCosDocuments, buildCosGlobalDocuments } from './cos';
import { buildCosGlobalHtml, buildCosHtml } from './cosHtml';
import { COS_AR } from './cosFr3';
import {
  buildPaieGlobalListDocuments,
  buildPaieListDocuments,
  formatPaieListFamilyStatus,
} from './paieList';
import { buildPaieListHtml } from './paieListHtml';
import { PAIE_LIST_AR, PAIE_LIST_SS_EMPLOYER_RATE } from './paieListFr3';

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
    assert.equal(isSingleForAllowances('C'), true);
    assert.equal(isSingleForAllowances('مطلق'), false);
    assert.equal(isSingleForAllowances('أرمل'), false);
    assert.equal(isSingleForAllowances('متزوج'), false);
    assert.equal(isSingleForAllowances(null), false);
  });

  it('normalizeMaritalStatus maps Paradox codes to form values', () => {
    assert.equal(normalizeMaritalStatus('M'), 'متزوج');
    assert.equal(normalizeMaritalStatus('C'), 'أعزب');
    assert.equal(normalizeMaritalStatus('D'), 'مطلق');
    assert.equal(normalizeMaritalStatus('V'), 'أرمل');
    assert.equal(normalizeMaritalStatus('marié'), 'متزوج');
    assert.equal(normalizeMaritalStatus('متزوج'), 'متزوج');
  });
});

describe('family allowances matrix', () => {
  it('single → AF if children, SU=0, maj on children ≥ 10 (Paie_old 031331)', () => {
    const r = calculatePayslipReference({
      ...baseInput,
      childrenCount: 3,
      childrenOver10: 2,
      married: false,
      single: true,
      spouseUnemployed: false,
    });
    assert.equal(r.af, 3 * AF_PER_CHILD);
    assert.equal(r.salaireUnique, 0);
    assert.equal(r.majoration, 22.5);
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

  it('brut comptable = base imposable + family', () => {
    const r = calculatePayslipReference({
      ...baseInput,
      married: true,
      spouseUnemployed: true,
      childrenCount: 2,
      childrenOver10: 1,
      primePoste: calculatePrimePoste(285),
    });
    assert.equal(
      brutComptable(r),
      roundToCents(r.baseImposable + r.af + r.salaireUnique + r.majoration),
    );
    assert.ok(brutComptable(r) > r.baseImposable);
  });

  it('absence days pro-rate SP / allowances / poste; SS+IRG on the reduced base', () => {
    const input = { ...baseInput, married: true, childrenCount: 2, primePoste: 900 };
    const full = calculatePayslipReference(input);
    const half = calculatePayslipReference({ ...input, absenceDays: 15 });
    assert.equal(half.absenceFactor, 0.5);
    assert.equal(half.absenceDeduction, 0);
    assert.equal(half.salairePrincipal, Math.round(full.salairePrincipal * 0.5 * 100) / 100, 'SP halved');
    assert.ok(Math.abs(half.totalPrimes - full.totalPrimes * 0.5) < 0.05, 'العلاوات halved');
    assert.ok(Math.abs(half.primePoste - full.primePoste * 0.5) < 0.01, 'poste halved');
    assert.ok(Math.abs(half.baseImposable - full.baseImposable * 0.5) < 0.05);
    assert.ok(half.ss < full.ss && half.irg < full.irg, 'SS/IRG fall with the base');
    assert.equal(half.ss, calculateCnas(half.baseImposable));
    // Family allowances are not pro-rated.
    assert.equal(half.totalAllocations, full.totalAllocations);
    assert.ok(Math.abs((half.absenceReduction ?? 0) - full.baseImposable * 0.5) < 0.05);
  });

  it('30 days absent: everything 0 except family allowances → net', () => {
    const input = { ...baseInput, married: true, childrenCount: 2, primePoste: 900 };
    const full = calculatePayslipReference(input);
    const zero = calculatePayslipReference({ ...input, absenceDays: 30 });
    assert.equal(zero.absenceFactor, 0);
    assert.equal(zero.salairePrincipal, 0);
    assert.equal(zero.totalPrimes, 0);
    assert.equal(zero.primePoste, 0);
    assert.equal(zero.baseImposable, 0);
    assert.equal(zero.ss, 0);
    assert.equal(zero.irg, 0);
    assert.ok(full.totalAllocations > 0);
    assert.equal(zero.totalAllocations, full.totalAllocations);
    assert.equal(zero.net, full.totalAllocations);
    // Over 30 days clamps to 30.
    assert.equal(calculatePayslipReference({ ...input, absenceDays: 45 }).net, zero.net);
    assert.equal(calculateAbsenceDeduction(1000, 3), 100);
  });

  it('contractuel grade rates', () => {
    const sp = 20000;
    const guard = calculateIndemnities({
      filiere: 'contractuel',
      categoryNo: 5,
      salairePrincipal: sp,
      gradeLabel: 'عون الوقاية',
    });
    assert.equal(guard.isaa, 2000);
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
    assert.equal(pro.isaa, 2000);
    assert.equal(pro.nuisance, 5000);
    assert.equal(pro.ira, 0);

    const driver = calculateIndemnities({
      filiere: 'contractuel',
      categoryNo: 5,
      salairePrincipal: sp,
      gradeLabel: 'سائق سيارة من المستوى الأول',
    });
    assert.equal(driver.isaa, 2000);
    assert.equal(driver.ifs, 5000);
    const driverParadox = calculateIndemnities({
      filiere: 'contractuel',
      categoryNo: 2,
      salairePrincipal: sp,
      gradeLabel: 'سائق السيارات من المستوي الأول',
    });
    assert.equal(driverParadox.ifs, 5000);
  });

  it('contractuel IEP = NBRE_IEP ‰ of base (031337 / 031316 Jan 2027)', () => {
    const c = calculatePayslipReference({
      ...baseInput,
      filiere: 'contractuel',
      categoryNo: 1,
      pointCategorie: 400,
      pointEchelon: 224,
      valeurPointIep: 18,
      gradeLabel: 'عامل مهني من  مستوي الأول',
      absenceDays: 15,
    });
    assert.equal(c.sb, 9000);
    assert.equal(c.iep, 2016);
    assert.equal(c.baseImposable, 18721.6);
    assert.equal(c.ss, 1684.94);
    assert.equal(c.irg, 862.5);
    const cat2 = calculatePayslipReference({
      ...baseInput,
      filiere: 'contractuel',
      categoryNo: 2,
      pointCategorie: 419,
      pointEchelon: 350,
      gradeLabel: 'سائق السيارات من المستوي الأول',
    });
    assert.equal(cat2.iep, 6599.25);
    assert.equal(cat2.baseImposable, 41763.24);

    // 031420: cat 10, échelon 0, technique -> SS 53054.50 * 0.09 = 4774.905 -> 4774.90 -> net 42946.60
    const w031420 = calculatePayslipReference({
      ...baseInput,
      filiere: 'technique',
      categoryNo: 10,
      pointCategorie: 653,
      pointEchelon: 0,
    });
    assert.equal(w031420.baseImposable, 53054.5);
    assert.equal(w031420.ss, 4774.9);
    assert.equal(w031420.net, 42946.6);

    // 031381: cat 8, échelon 2, technique, poste 145 pts -> SS 59055.50 * 0.09 = 5314.99 -> net 46930.51
    const w031381 = calculatePayslipReference({
      ...baseInput,
      filiere: 'technique',
      categoryNo: 8,
      pointCategorie: 579,
      pointEchelon: 58,
      primePoste: 6525,
    });
    assert.equal(w031381.baseImposable, 59055.5);
    assert.equal(w031381.ss, 5314.99);
    assert.equal(w031381.net, 46930.51);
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
    assert.equal(doc.title_ar, 'تفصيــــل الحســـــاب');
    const isaa = doc.lines.find((l) => l.code === 'ISAA');
    const ifs = doc.lines.find((l) => l.code === 'IFS');
    const irg = doc.lines.find((l) => l.code === 'IRG');
    assert.ok(isaa);
    assert.equal(isaa!.label_ar, 'علاوة التعويض عن التبعية الخاصة للإدارة (10%)');
    assert.ok(ifs);
    assert.equal(ifs!.label_ar, 'عويض الخدمات الإدارية المشتركة 25% أو 40%');
    assert.ok(irg);
    assert.equal(irg!.label_ar, 'ضريبة الضمغ الشامل (IRG)');
    assert.equal(irg!.kind, 'pair');
    assert.ok(doc.lines.some((l) => l.code === 'NET' && l.amount === calc.net));
  });

  it('tech variant includes IRA/NUIS with fr3 labels', () => {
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
    const ira = doc.lines.find((l) => l.code === 'IRA');
    const nuis = doc.lines.find((l) => l.code === 'NUIS');
    assert.ok(ira && ira.amount > 0);
    assert.equal(ira!.label_ar, 'تعويض عن العمل المتمركز / تعويض عن الإلزام و الخطر 20%');
    assert.ok(nuis && nuis.amount > 0);
    assert.equal(nuis!.label_ar, 'علاوة التعويض عن الضرر / تعويض المسؤولية الخاصة 20%');
  });

  it('HTML includes fr3 due/received and title', () => {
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
      },
    });
    const html = buildDecompteHtml(doc, 'ar');
    assert.ok(html.includes('تفصيــــل الحســـــاب'));
    assert.ok(html.includes('ما يجب تحصيله :'));
    assert.ok(html.includes('المحصل عليه :'));
    assert.ok(html.includes('ضريبة الضمغ الشامل (IRG)'));
    assert.ok(html.includes('font-family: Arial'));
  });
});

describe('bulletin بيان الراتب', () => {
  it('maps engine amounts and fr3 AR labels', () => {
    const calc = calculatePayslipReference({
      ...baseInput,
      filiere: 'administratif',
      married: true,
      childrenCount: 2,
      childrenOver10: 1,
    });
    const doc = buildBulletinDocument({
      calc,
      year: 2026,
      month: 11,
      employee: { matricule: 'T-1', fullName: 'اختبار', childrenCount: 2 },
    });
    assert.equal(doc.legacyFr3, 'paie_print.fr3');
    assert.ok(doc.lines.some((l) => l.code === 'SB' && l.amount === calc.sb));
    assert.ok(doc.lines.some((l) => l.code === 'NET' && l.amount === calc.net));
    const irg = doc.lines.find((l) => l.code === 'IRG');
    assert.equal(irg?.label_ar, BULLETIN_AR.irg);
    assert.equal(irg?.label_fr, BULLETIN_FR.irg);
  });

  it('HTML AR/FR titles from fr3', () => {
    const calc = calculatePayslipReference({ ...baseInput, married: true });
    const doc = buildBulletinDocument({
      calc,
      year: 2026,
      month: 7,
      employee: { matricule: 'X', fullName: 'Test' },
    });
    const ar = buildBulletinHtml(doc, 'ar');
    const fr = buildBulletinHtml(doc, 'fr');
    assert.ok(ar.includes(BULLETIN_AR.title));
    assert.ok(ar.includes(BULLETIN_AR.net));
    assert.ok(fr.includes(BULLETIN_FR.title));
    assert.ok(fr.includes(BULLETIN_FR.net));
  });

  it('batch mensuelle builds multi-page with r_paie_mensuelle.fr3', () => {
    const calc = calculatePayslipReference({ ...baseInput, married: true });
    const docs = buildBulletinDocuments(
      [
        { calc, employee: { matricule: '1', fullName: 'أحمد' } },
        { calc, employee: { matricule: '2', fullName: 'سارة' } },
      ],
      { year: 2026, month: 7 },
    );
    assert.equal(docs.length, 2);
    assert.equal(docs[0]!.legacyFr3, 'r_paie_mensuelle.fr3');
    assert.equal(docs[1]!.legacyFr3, 'r_paie_mensuelle.fr3');
    const html = buildBulletinHtml(docs, 'ar');
    assert.ok(html.includes('أحمد'));
    assert.ok(html.includes('سارة'));
    assert.ok(html.includes('class="page break"'));
  });

  it('batch all uses r_paie_all.fr3', () => {
    const calc = calculatePayslipReference({ ...baseInput, married: true });
    const docs = buildBulletinDocuments([{ calc, employee: { matricule: '1', fullName: 'أحمد' } }], {
      year: 2026,
      month: 7,
      legacyFr3: 'r_paie_all.fr3',
    });
    assert.equal(docs[0]!.legacyFr3, 'r_paie_all.fr3');
  });
});

describe('mandat حوالة التسديد', () => {
  it('splits CCP / TRESOR / BANKS and totals like legacy somme', () => {
    const calc = calculatePayslipReference({
      ...baseInput,
      filiere: 'administratif',
      married: true,
      childrenCount: 1,
    });
    const docs = buildMandatDocuments({
      year: 2026,
      month: 7,
      slips: [
        {
          calc,
          paymentMethodCode: 'CCP',
          bankLabel_ar: 'حساب بريدي جاري',
          bankLabel_fr: 'CCP',
          isContractuel: false,
        },
        {
          calc,
          paymentMethodCode: 'BEA',
          bankLabel_ar: 'بنك الجزائر الخارجي',
          bankLabel_fr: 'BEA',
          isContractuel: false,
        },
      ],
    });
    assert.equal(docs.length, 2);
    const ccp = docs.find((d) => d.channel === 'CCP')!;
    const banks = docs.find((d) => d.channel === 'BANKS')!;
    assert.ok(ccp);
    assert.ok(banks);
    assert.equal(ccp.legacyFr3, 'mandat_paie.fr3');
    assert.equal(ccp.variant, 'paie');
    assert.equal(ccp.employeesLabel_ar, MANDAT_AR.employeesTitulaire);
    const expected =
      Math.round(
        (ccp.totalSs + ccp.totalSsEmployer + ccp.totalIrg + ccp.totalNet) * 100,
      ) / 100;
    assert.equal(ccp.mandatTotal, expected);
    assert.equal(
      Math.round(ccp.totalSsEmployer * 100) / 100,
      Math.round(brutComptable(calc) * MANDAT_SS_EMPLOYER_RATE * 100) / 100,
    );
  });

  it('HTML includes title and amount-in-words', () => {
    const calc = calculatePayslipReference({ ...baseInput, married: true });
    const docs = buildMandatDocuments({
      year: 2026,
      month: 3,
      slips: [
        {
          calc,
          paymentMethodCode: 'CCP',
          bankLabel_ar: 'ح ب ج',
          isContractuel: false,
        },
      ],
    });
    const html = buildMandatHtml(docs, 'ar');
    assert.ok(html.includes(MANDAT_AR.title));
    assert.ok(html.includes(docs[0]!.amountInWords_ar));
    assert.ok(amountInWords(100.5, 'ar').includes('دينار'));
  });

  it('PRI builds from amounts with trimestre + treasurer', () => {
    const docs = buildMandatPriDocuments({
      year: 2026,
      quarter: 2,
      slips: [
        {
          net: 1000,
          ss: 90,
          brut: 1000,
          irg: 50,
          paymentMethodCode: 'CCP',
          bankLabel_ar: 'ح ب ج',
          isContractuel: false,
        },
        {
          net: 0,
          ss: 0,
          brut: 0,
          irg: 0,
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
        {
          net: 500,
          ss: 45,
          brut: 500,
          irg: 20,
          paymentMethodCode: 'BEA',
          bankLabel_ar: 'BEA',
          isContractuel: true,
        },
      ],
    });
    assert.equal(docs.length, 2);
    const ccp = docs.find((d) => d.channel === 'CCP')!;
    assert.equal(ccp.variant, 'pri');
    assert.equal(ccp.legacyFr3, 'mandat_pri.fr3');
    assert.equal(ccp.quarter, 2);
    assert.equal(ccp.headcount, 1);
    const html = buildMandatHtml(docs, 'ar');
    assert.ok(html.includes(MANDAT_AR.salaryQuarter));
    assert.ok(html.includes(MANDAT_AR.quarter));
    assert.ok(html.includes(MANDAT_AR.treasurerName));
    assert.ok(html.includes(MANDAT_AR.chapitreMultiple));
  });
});

describe('cnas سند الإيرادات', () => {
  it('aggregates ss + patronal 25% by channel', () => {
    const calc = calculatePayslipReference({
      ...baseInput,
      filiere: 'administratif',
      married: true,
      childrenCount: 1,
    });
    const docs = buildCnasDocuments({
      year: 2026,
      month: 7,
      slips: [
        { calc, paymentMethodCode: 'CCP', isContractuel: false },
        { calc, paymentMethodCode: 'CCP', isContractuel: false },
      ],
    });
    assert.equal(docs.length, 1);
    const d = docs[0]!;
    assert.equal(d.channel, 'CCP');
    assert.equal(d.legacyFr3, 'r_cnas_global.fr3');
    assert.equal(d.headcount, 2);
    assert.equal(d.ss, Math.round(calc.ss * 2 * 100) / 100);
    assert.equal(
      d.patronal,
      Math.round(calc.baseImposable * 2 * CNAS_SS_EMPLOYER_RATE * 100) / 100,
    );
    // سند 9%: total = SS only (25% is the separate سند).
    assert.equal(d.total, d.ss);
    assert.equal(d.employeesLabel_ar, CNAS_AR.employeesTitulaire);
  });

  it('HTML includes title and totals', () => {
    const calc = calculatePayslipReference({ ...baseInput, married: true });
    const docs = buildCnasDocuments({
      year: 2026,
      month: 3,
      slips: [{ calc, paymentMethodCode: 'BEA', isContractuel: true }],
    });
    const html = buildCnasHtml(docs, 'ar');
    assert.ok(html.includes(CNAS_AR.title));
    assert.ok(html.includes(CNAS_AR.titleSub));
    assert.ok(html.includes(docs[0]!.amountInWords_ar));
    assert.ok(html.includes(CNAS_AR.headcount));
    assert.ok(html.includes(CNAS_AR.ssAmount));
    assert.match(html, /مبلغ الضمان الاجتماعي بنسبة 9٪/);
    assert.ok(html.includes(CNAS_AR.total));
    assert.equal(docs[0]!.total, docs[0]!.ss);
    assert.doesNotMatch(html, /مساهمات صاحب العمل/);
    assert.doesNotMatch(html, /مبلغ الضمان الاجتماعي[^<]*%/);
    // Shared Trésor header (not the old first meta-table).
    assert.match(html, /hdr-text|hdr-compact/);
    assert.match(html, /lolf3/);
    assert.doesNotMatch(html, /class="meta-row"[^>]*\n[^<]*الفرع/);
    // Header mid2 (fixed comptable/RIP/RIT/NIF) + body acc-meta with closed borders.
    assert.match(html, /table class="mid2"/);
    assert.match(html, /NIF/);
    assert.doesNotMatch(html, /class="lab">المؤسسة البنكية/);
    assert.match(html, /table class="acc-meta"/);
    assert.match(html, /رقم الحســـــاب/);
    assert.match(html, /رقم الورقة/);
    assert.doesNotMatch(html, /class="meta-row acc-row"/);
    assert.doesNotMatch(html, /الإقتطاع المبين في الحوالة رقم/);
    assert.doesNotMatch(html, /class="ded-line"/);
    assert.doesNotMatch(html, /الأمر بالصرف/);
    assert.doesNotMatch(html, /class="channel"/);
    assert.match(html, /في : \.{3,}/);
    assert.match(html, /class="page fill"/);
  });

  it('detail lists workers 15 per page with index points (signature space)', () => {
    const calc = calculatePayslipReference({ ...baseInput, married: true });
    const slips = Array.from({ length: 16 }, (_, i) => ({
      calc,
      paymentMethodCode: 'CCP',
      isContractuel: false,
      fullName: `عامل ${String(i).padStart(2, '0')}`,
      indexNo: 498,
    }));
    const docs = buildCnasDetailDocuments({
      year: 2026,
      month: 8,
      slips,
    });
    assert.equal(docs.length, 2);
    assert.equal(docs[0]!.rows.length, 15);
    assert.equal(docs[1]!.rows.length, 1);
    assert.equal(docs[0]!.rows[0]!.indexNo, '498');
    assert.equal(docs[1]!.showAmountWords, true);
    const html = buildCnasDetailHtml(docs, 'ar');
    assert.match(html, /نقاط الاستدلال/);
    assert.match(html, /عامل 00/);
  });
});

describe('cos أعمال اجتماعية', () => {
  it('lists employees with OS > 0 and sums by channel', () => {
    const docs = buildCosDocuments({
      year: 2026,
      month: 7,
      slips: [
        {
          matricule: 'A1',
          fullName: 'أحمد',
          oeuvreSocial: 200,
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
        {
          matricule: 'A2',
          fullName: 'سارة',
          oeuvreSocial: 0,
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
        {
          matricule: 'B1',
          fullName: 'يوسف',
          oeuvreSocial: 150.5,
          paymentMethodCode: 'BEA',
          isContractuel: false,
        },
      ],
    });
    assert.equal(docs.length, 2);
    const ccp = docs.find((d) => d.channel === 'CCP')!;
    const banks = docs.find((d) => d.channel === 'BANKS')!;
    assert.equal(ccp.headcount, 1);
    assert.equal(ccp.total, 200);
    assert.equal(ccp.rows[0]!.matricule, 'A1');
    assert.equal(banks.total, 150.5);
    assert.equal(ccp.legacyFr3, 'r_cos.fr3');
    assert.equal(ccp.employeesLabel_ar, COS_AR.employeesTitulaire);
  });

  it('global sanad is OS debt only (9% lives on CNAS sanad)', () => {
    const docs = buildCosGlobalDocuments({
      year: 2026,
      month: 7,
      slips: [
        {
          matricule: 'A1',
          fullName: 'أحمد',
          oeuvreSocial: 200,
          baseImposable: 10000,
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
        {
          matricule: 'A2',
          fullName: 'سارة',
          oeuvreSocial: 0,
          baseImposable: 8000,
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
      ],
    });
    assert.equal(docs.length, 1);
    const g = docs[0]!;
    assert.equal(g.headcount, 1);
    assert.equal(g.os, 200);
    assert.equal(g.total, 200);
    assert.equal(g.legacyFr3, 'cos_global');
    const html = buildCosGlobalHtml(docs, 'ar');
    assert.ok(html.includes(COS_AR.headcount));
    assert.ok(html.includes(COS_AR.osAmount));
    assert.match(html, /مبلغ مساهمة الخدمات الاجتماعية/);
    assert.ok(html.includes(COS_AR.total));
    assert.equal(g.total, g.os);
    assert.doesNotMatch(html, /مبلغ الضمان الاجتماعي/);
    assert.match(html, /يحدد هذا السند بمبلغ/);
    // Shared Trésor header (compact LOLF), not the old first meta-table.
    assert.match(html, /hdr-text|hdr-compact/);
    assert.match(html, /lolf3/);
    assert.match(html, /البرنامج الفرعي/);
  });

  it('HTML includes title and rows', () => {
    const docs = buildCosDocuments({
      year: 2026,
      month: 3,
      slips: [
        {
          matricule: 'X',
          fullName: 'Test',
          oeuvreSocial: 50,
          paymentMethodCode: 'CCP',
          isContractuel: true,
        },
      ],
    });
    const html = buildCosHtml(docs, 'ar');
    assert.ok(html.includes(COS_AR.title));
    assert.ok(html.includes(COS_AR.titleSub));
    assert.ok(html.includes('Test'));
    assert.ok(html.includes(docs[0]!.amountInWords_ar));
  });
});

describe('paie list بيان الراتب (TX2)', () => {
  it('splits pages by bank × tit/cont with employee rows', () => {
    const calc = calculatePayslipReference({
      ...baseInput,
      filiere: 'administratif',
      married: true,
      childrenCount: 1,
    });
    const docs = buildPaieListDocuments({
      year: 2026,
      month: 7,
      slips: [
        {
          calc,
          fullName: 'أحمد علي',
          account: '00799999001403597093',
          indexNo: 498,
          paymentMethodCode: 'CCP',
          bankLabel_ar: 'ح ب ج',
          isContractuel: false,
        },
        {
          calc,
          fullName: 'سارة',
          account: '123',
          paymentMethodCode: 'BEA',
          bankLabel_ar: 'BEA',
          isContractuel: true,
        },
      ],
    });
    assert.equal(docs.length, 4);
    const tit = docs.find((d) => d.workerKind === 'titulaire' && d.variant === 'employee')!;
    const cont = docs.find((d) => d.workerKind === 'contractuel' && d.variant === 'employee')!;
    const titRecap = docs.find((d) => d.workerKind === 'titulaire' && d.variant === 'global')!;
    const contRecap = docs.find((d) => d.workerKind === 'contractuel' && d.variant === 'global')!;
    assert.equal(tit.legacyFr3, 'r_paie_tresor.fr3');
    assert.equal(tit.rows.length, 1);
    assert.equal(tit.rows[0]!.designation, 'أحمد علي');
    assert.equal(tit.totals.net, calc.net);
    assert.equal(cont.bankLabel_ar, 'BEA');
    assert.equal(cont.employeesLabel_ar, PAIE_LIST_AR.employeesContractuel);
    assert.equal(titRecap.rows.length, 1);
    assert.equal(titRecap.rows[0]!.designation, PAIE_LIST_AR.recapCcp);
    assert.equal(contRecap.rows[0]!.designation, 'BEA');
    assert.equal(
      tit.totals.employerSs,
      Math.round(calc.baseImposable * PAIE_LIST_SS_EMPLOYER_RATE * 100) / 100,
    );
  });

  it('multi-page list: last page adds global brut + words; page count in header', () => {
    const calc = calculatePayslipReference({ ...baseInput, married: true });
    const slips = Array.from({ length: 17 }, (_, i) => ({
      calc,
      fullName: `W${i}`,
      paymentMethodCode: 'CCP',
      bankLabel_ar: 'CCP',
      isContractuel: false,
    }));
    const docs = buildPaieListDocuments({ year: 2026, month: 7, slips });
    const pages = docs.filter((d) => d.variant === 'employee');
    assert.equal(pages.length, 2);
    // عدد حالات الدفع = 2 list pages + 1 global, same number everywhere.
    assert.equal(pages[0]!.pageCount, 3);
    assert.equal(pages[1]!.pageCount, 3);
    const recapDoc = docs.find((d) => d.variant === 'global')!;
    assert.equal(recapDoc.pageCount, 3);
    assert.equal(pages[0]!.groupGross, undefined);
    assert.ok(pages[1]!.groupGross! > pages[1]!.totals.gross);
    assert.equal(
      pages[1]!.groupGross,
      Math.round((pages[0]!.totals.gross + pages[1]!.totals.gross) * 100) / 100,
    );
    const first = buildPaieListHtml([pages[0]!], 'ar');
    const last = buildPaieListHtml([pages[1]!], 'ar');
    assert.doesNotMatch(first, /<div class="grand-total"/);
    assert.match(last, /<div class="grand-total"/);
    assert.ok(last.includes(PAIE_LIST_AR.amountInWordsGlobalPrefix.trim().replace(/ :$/, '')));
  });

  it('extra recap page: one CCP/الخزينة line or one line per bank', () => {
    const calc = calculatePayslipReference({ ...baseInput, married: true });
    const docs = buildPaieListDocuments({
      year: 2026,
      month: 7,
      slips: [
        {
          calc,
          fullName: 'A',
          paymentMethodCode: 'CCP',
          bankLabel_ar: 'CCP',
          isContractuel: false,
        },
        {
          calc,
          fullName: 'B',
          paymentMethodCode: 'CCP',
          bankLabel_ar: 'CCP',
          isContractuel: false,
        },
        {
          calc,
          fullName: 'C',
          paymentMethodCode: 'ORDER',
          bankLabel_ar: 'خزينة',
          isContractuel: false,
        },
        {
          calc,
          fullName: 'D',
          paymentMethodCode: 'BEA',
          bankLabel_ar: 'BEA',
          isContractuel: false,
        },
        {
          calc,
          fullName: 'E',
          paymentMethodCode: 'BNA',
          bankLabel_ar: 'BNA',
          isContractuel: false,
        },
      ],
    });
    const workers = docs.filter((d) => d.variant === 'employee');
    const recap = docs.filter((d) => d.variant === 'global');
    assert.equal(workers.length, 4);
    assert.equal(recap.length, 1);
    assert.deepEqual(
      recap[0]!.rows.map((r) => r.designation),
      [PAIE_LIST_AR.recapCcp, PAIE_LIST_AR.recapTresor, 'BEA', 'BNA'],
    );
    assert.equal(recap[0]!.rows[0]!.net, Math.round(calc.net * 2 * 100) / 100);
    assert.equal(recap[0]!.headcount, 5);
    const html = buildPaieListHtml(docs, 'ar');
    assert.match(html, /class="recap"/);
    assert.match(html, new RegExp(PAIE_LIST_AR.recapCcp));
    assert.match(html, new RegExp(PAIE_LIST_AR.recapTresor));
    const recapHtml = buildPaieListHtml(recap, 'ar');
    assert.doesNotMatch(recapHtml, /الرقم الاستدلالي/);
    assert.doesNotMatch(recapHtml, /رقم الحساب/);
    assert.doesNotMatch(recapHtml, />درجة</);
    assert.doesNotMatch(recapHtml, /حالة عائلية/);
  });

  it('global variant aggregates one row per bank page', () => {
    const calc = calculatePayslipReference({ ...baseInput, married: true });
    const docs = buildPaieGlobalListDocuments({
      year: 2026,
      month: 3,
      slips: [
        {
          calc,
          fullName: 'A',
          paymentMethodCode: 'CCP',
          bankLabel_ar: 'ح ب ج',
          isContractuel: false,
        },
        {
          calc,
          fullName: 'B',
          paymentMethodCode: 'CCP',
          bankLabel_ar: 'ح ب ج',
          isContractuel: false,
        },
      ],
    });
    assert.equal(docs.length, 1);
    assert.equal(docs[0]!.variant, 'global');
    assert.equal(docs[0]!.legacyFr3, 'r_paie_global.fr3');
    assert.equal(docs[0]!.rows.length, 1);
    assert.equal(docs[0]!.headcount, 2);
    assert.equal(docs[0]!.totals.net, Math.round(calc.net * 2 * 100) / 100);
    const html = buildPaieListHtml(docs, 'ar');
    assert.ok(html.includes(PAIE_LIST_AR.title));
    assert.ok(html.includes(PAIE_LIST_AR.monthlyDed));
    assert.ok(html.includes(PAIE_LIST_AR.employerShare));
    assert.ok(html.includes(docs[0]!.amountInWords_ar));
    assert.ok(!html.includes('31.11'));
    assert.ok(html.includes('class="meta-kv"'));
    assert.ok(html.includes('class="mid2"'));
    assert.ok(html.includes('class="lolf3"'));
    assert.ok(html.includes('class="hdr-row"'));
    assert.ok(html.includes(PAIE_LIST_AR.lolfName));
    assert.ok(html.includes(PAIE_LIST_AR.monthOf));
    assert.ok(html.includes(PAIE_LIST_AR.comptablePublic) || html.includes('RIP'));
    assert.ok(!html.includes('class="meta2"'));
    assert.ok(!html.includes('class="hdr-band"'));
    assert.ok(!html.includes('background: #2F5496'));
  });

  it('global R1 leaves the days column empty', () => {
    const calc = calculatePayslipReference({ ...baseInput, married: true, absenceDays: 30 });
    const slips = [
      {
        calc,
        fullName: 'A',
        paymentMethodCode: 'CCP',
        bankLabel_ar: 'ح ب ج',
        isContractuel: false,
      },
      {
        calc,
        fullName: 'B',
        paymentMethodCode: 'TRESOR',
        bankLabel_ar: 'الخزينة',
        isContractuel: false,
      },
      {
        calc,
        fullName: 'C',
        paymentMethodCode: 'BEA',
        bankLabel_ar: 'BEA',
        isContractuel: false,
      },
    ];
    const employee = buildPaieListDocuments({ year: 2026, month: 3, slips });
    const employeeHtml = buildPaieListHtml(
      employee.filter((d) => d.variant === 'employee'),
      'ar',
    );
    assert.match(employeeHtml, /<td class="day">30<\/td>/);

    const globalDocs = [
      ...employee.filter((d) => d.variant === 'global'),
      ...buildPaieGlobalListDocuments({ year: 2026, month: 3, slips }),
    ];
    assert.ok(globalDocs.length > 0);
    for (const doc of globalDocs) {
      assert.equal(doc.rows.every((r) => r.absenceDays === 0), true);
      assert.equal(doc.totals.absenceDays, 0);
    }
    const globalHtml = buildPaieListHtml(globalDocs, 'ar');
    assert.doesNotMatch(globalHtml, /<td class="day">\d/);
    assert.match(globalHtml, /<td class="day"><\/td>/);
  });

  it('formats family status as M/C + children and degree as points', () => {
    assert.equal(formatPaieListFamilyStatus('متزوج', 2), 'M 2');
    assert.equal(formatPaieListFamilyStatus('أعزب', 0), 'C 0');
    assert.equal(formatPaieListFamilyStatus('M 3', 9), 'M 3');
    const calc = calculatePayslipReference({ ...baseInput, married: true });
    const docs = buildPaieListDocuments({
      year: 2026,
      month: 6,
      slips: [
        {
          calc,
          fullName: 'اختبار',
          account: '1',
          indexNo: 498,
          degree: 274,
          maritalStatus: 'متزوج',
          childrenCount: 2,
          paymentMethodCode: 'CCP',
          bankLabel_ar: 'ح ب ج',
          isContractuel: false,
        },
      ],
    });
    assert.equal(docs[0]!.rows[0]!.familyStatus, 'M 2');
    assert.equal(docs[0]!.rows[0]!.degree, '274');
  });
});
