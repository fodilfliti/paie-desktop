/**
 * Smoke tests for remaining payment list reports.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCompteEmpDocument, COMPTE_EMP_AR } from './compteEmp';
import { buildCompteEmpHtml } from './compteEmpHtml';
import { buildAllocationDocument, ALLOCATION_AR } from './allocation';
import { ALLOCATION_ROWS_PER_PAGE, buildAllocationHtml } from './allocationHtml';
import { buildPrelevementsDocument, PRELEVEMENTS_AR } from './prelevements';
import { PRELEVEMENTS_ROWS_PER_PAGE, buildPrelevementsHtml } from './prelevementsHtml';
import { buildBulletinDocument } from './bulletin';
import { buildBulletinHtml } from './bulletinHtml';
import { calculatePayslipReference } from './engine';
import { retargetPageGeometry } from '../print/pageGeometry';

describe('compteEmp list', () => {
  it('groups by grade and builds HTML', () => {
    const doc = buildCompteEmpDocument({
      ordonnateurCode: '1005200013020',
      rows: [
        {
          matricule: '1',
          lastName: 'أ',
          firstName: 'ب',
          account: '123',
          payMode: 'CCP',
          gradeLabel: 'متصرف',
          isContractuel: false,
        },
        {
          matricule: '2',
          lastName: 'ج',
          firstName: 'د',
          account: '456',
          payMode: 'BDL',
          gradeLabel: 'متصرف',
          isContractuel: false,
        },
      ],
    });
    assert.ok(doc);
    assert.equal(doc!.groups.length, 1);
    assert.equal(doc!.headcount, 2);
    const html = buildCompteEmpHtml(doc!, 'ar');
    const frHtml = buildCompteEmpHtml(doc!, 'fr');
    assert.equal(COMPTE_EMP_AR.title, 'قائمة الحسابات');
    assert.ok(html.includes(COMPTE_EMP_AR.title));
    assert.ok(html.includes('الجمهوريــة الجزائريــة الديمقراطيــة الشعبيــة'));
    assert.ok(html.includes('RÉPUBLIQUE ALGÉRIENNE DÉMOCRATIQUE ET POPULAIRE'));
    assert.ok(html.includes('آمر بالصرف الثانوي'));
    assert.ok(html.includes('1005200013020'));
    assert.ok(!html.includes('صفحة'));
    assert.ok(!html.includes(`<span dir="ltr">${doc!.headcount}</span>`));
    assert.ok(html.includes(doc!.employeesLabel_ar));
    assert.ok(html.includes('123'));
    assert.ok(html.includes('CCP'));
    assert.ok(html.includes('BDL'));
    assert.ok(html.includes(COMPTE_EMP_AR.payMode));
    assert.ok(html.includes('table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }'));
    assert.ok(frHtml.includes('Liste des comptes'));
    assert.ok(frHtml.includes('Ordonnateur secondaire'));
  });
});

describe('allocation familiales', () => {
  it('computes mensuel/annuel totals', () => {
    const doc = buildAllocationDocument({
      year: 2026,
      month: 7,
      ordonnateurCode: '1005200013020',
      rows: [
        {
          fullName: 'اختبار',
          gradeLabel: 'رتبة',
          enfants: 2,
          primeUnique: 800,
          primeEnfant: 600,
          majoration: 100,
          isContractuel: false,
        },
      ],
    });
    assert.ok(doc);
    assert.equal(doc!.rows[0]!.mensuel, 1500);
    assert.equal(doc!.rows[0]!.annuel, 18000);
    const html = buildAllocationHtml(doc!, 'ar');
    const frHtml = buildAllocationHtml(doc!, 'fr');
    assert.ok(html.includes(`${ALLOCATION_AR.title} — جويلية 2026`));
    assert.ok(html.includes('الجمهوريــة الجزائريــة الديمقراطيــة الشعبيــة'));
    assert.ok(html.includes('RÉPUBLIQUE ALGÉRIENNE DÉMOCRATIQUE ET POPULAIRE'));
    assert.ok(html.includes('1005200013020'));
    assert.ok(!html.includes(ALLOCATION_AR.sheet));
    assert.ok(!html.includes(ALLOCATION_AR.engagement));
    assert.ok(!html.includes('صفحة'));
    assert.ok(html.includes('table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }'));
    assert.ok(!html.includes('<table dir="ltr">'));
    const nameAt = html.indexOf(`<th>${ALLOCATION_AR.fullName}</th>`);
    const numAt = html.indexOf(`<th>${ALLOCATION_AR.lineNo}</th>`);
    assert.ok(numAt > 0 && nameAt > numAt);
    assert.ok(frHtml.includes('Allocations familiales — juillet 2026'));
  });

  it('splits a long list across pages and keeps the grand total on the last page', () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({
      fullName: `عامل ${i + 1}`,
      gradeLabel: 'رتبة',
      enfants: 1,
      primeUnique: 0,
      primeEnfant: 300,
      majoration: 0,
      isContractuel: false,
    }));
    const doc = buildAllocationDocument({ year: 2026, month: 1, rows });
    const html = buildAllocationHtml(doc!, 'ar');
    const pages = html.match(/class="page/g) ?? [];
    assert.equal(pages.length, Math.ceil(30 / ALLOCATION_ROWS_PER_PAGE));
    assert.equal((html.match(/المجموع الكلي/g) ?? []).length, 1);
    assert.ok(html.includes('class="page break"'));
    assert.ok(html.includes('OJOR-DESIGN:277x190'));
    assert.ok(!retargetPageGeometry(html, 'a4-landscape').includes('zoom:'));
  });
});

describe('prelevements OS list', () => {
  it('filters zero and totals', () => {
    const doc = buildPrelevementsDocument({
      year: 2026,
      month: 3,
      rows: [
        { matricule: '1', lastName: 'أ', firstName: 'ب', amount: 50 },
        { matricule: '2', lastName: 'ج', firstName: 'د', amount: 0 },
      ],
    });
    assert.ok(doc);
    assert.equal(doc!.headcount, 1);
    assert.equal(doc!.total, 50);
    const html = buildPrelevementsHtml(doc!, 'ar');
    const frHtml = buildPrelevementsHtml(doc!, 'fr');
    assert.equal(PRELEVEMENTS_AR.title, 'اقتطاعات الخدمات الاجتماعية');
    assert.ok(html.includes(`${PRELEVEMENTS_AR.title} — مارس 2026`));
    assert.ok(html.includes('الجمهوريــة الجزائريــة الديمقراطيــة الشعبيــة'));
    assert.ok(html.includes('RÉPUBLIQUE ALGÉRIENNE DÉMOCRATIQUE ET POPULAIRE'));
    assert.ok(!html.includes('صفحة'));
    assert.ok(!html.includes('class="meta"'));
    assert.ok(html.includes(PRELEVEMENTS_AR.lastName));
    assert.ok(html.includes(PRELEVEMENTS_AR.firstName));
    assert.ok(html.includes('class="page"'));
    assert.ok(html.includes('table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }'));
    assert.ok(frHtml.includes('Prélèvements des œuvres sociales — mars 2026'));
  });

  it('splits a long deduction list across pages', () => {
    const rows = Array.from({ length: PRELEVEMENTS_ROWS_PER_PAGE + 3 }, (_, i) => ({
      matricule: String(i + 1),
      lastName: `لقب${i + 1}`,
      firstName: 'اسم',
      amount: 100,
    }));
    const doc = buildPrelevementsDocument({ year: 2026, month: 3, rows });
    const html = buildPrelevementsHtml(doc!, 'ar');
    assert.equal((html.match(/class="page/g) ?? []).length, 2);
    assert.equal((html.match(/المجموع الكلي/g) ?? []).length, 1);
  });
});

describe('bulletin identity', () => {
  it('prints marital status, degree and poste points instead of raw codes', () => {
    const calc = calculatePayslipReference({
      pointCategorie: 821,
      pointEchelon: 452,
      categoryNo: 14,
      filiere: 'technique',
      childrenCount: 5,
      childrenOver10: 4,
      married: true,
      single: false,
      spouseUnemployed: false,
    });
    const doc = buildBulletinDocument({
      calc,
      year: 2027,
      month: 1,
      employee: {
        matricule: '030780',
        fullName: 'الطيب عبدالقادر',
        maritalStatus: 'M',
        childrenCount: 5,
        gradeLabel: 'مفتش',
        categoryNo: 14,
        baseIndex: 821,
        echelon: 11,
        echelonIndex: 452,
        posteLabel: 'مسؤول الشبكات',
        postePoints: 235,
        paymentMethod: 'حساب بريدي جاري',
      },
    });
    const html = buildBulletinHtml(doc, 'ar');
    assert.ok(html.includes('متزوج'));
    assert.ok(!html.includes('>M<'));
    assert.ok(html.includes('>11<'));
    assert.ok(html.includes('235'));
    assert.ok(html.includes('452'));
    assert.ok(html.includes('14 / 821'));
    assert.ok(html.includes('حساب بريدي جاري'));
  });
});
