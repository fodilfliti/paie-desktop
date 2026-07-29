/**
 * Smoke tests for remaining payment list reports.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCompteEmpDocument, COMPTE_EMP_AR } from './compteEmp';
import { buildCompteEmpHtml } from './compteEmpHtml';
import { buildAllocationDocument, ALLOCATION_AR } from './allocation';
import { buildAllocationHtml } from './allocationHtml';
import { buildPrelevementsDocument, PRELEVEMENTS_AR } from './prelevements';
import { buildPrelevementsHtml } from './prelevementsHtml';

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
    assert.ok(html.includes(PRELEVEMENTS_AR.title));
  });
});
