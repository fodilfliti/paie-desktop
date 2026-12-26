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
import { retargetPageGeometry } from '../print/pageGeometry';

describe('compteEmp list', () => {
  it('groups by grade and builds HTML', () => {
    const doc = buildCompteEmpDocument({
      rows: [
        {
          matricule: '1',
          lastName: 'أ',
          firstName: 'ب',
          account: '123',
          gradeLabel: 'متصرف',
          isContractuel: false,
        },
        {
          matricule: '2',
          lastName: 'ج',
          firstName: 'د',
          account: '456',
          gradeLabel: 'متصرف',
          isContractuel: false,
        },
      ],
    });
    assert.ok(doc);
    assert.equal(doc!.groups.length, 1);
    assert.equal(doc!.headcount, 2);
    const html = buildCompteEmpHtml(doc!, 'ar');
    assert.ok(html.includes(COMPTE_EMP_AR.title));
    assert.ok(html.includes('123'));
  });
});

describe('allocation familiales', () => {
  it('computes mensuel/annuel totals', () => {
    const doc = buildAllocationDocument({
      year: 2026,
      month: 7,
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
    assert.ok(html.includes(ALLOCATION_AR.title));
    assert.ok(html.includes('font-size: 12pt'));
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
    assert.equal(PRELEVEMENTS_AR.title, 'اقتطاعات الخدمات الاجتماعية');
    assert.ok(html.includes(PRELEVEMENTS_AR.title));
    assert.equal((html.match(/اقتطاعات الخدمات الاجتماعية/g) ?? []).length, 2);
    assert.ok(html.includes('الاسم و اللقب'));
    assert.ok(html.includes('class="page"'));
    assert.ok(html.includes('font-size: 12pt'));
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
