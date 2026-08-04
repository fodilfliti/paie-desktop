/**
 * DECL unit tests — 301 bis / G50 / DAS builders.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildDeclaration301Document,
  buildDeclaration301Excel,
} from './declaration301bis';
import { buildDeclarationG50Document, buildDeclarationG50Excel } from './declarationG50';
import { buildDeclarationDasDocument, buildDeclarationDasExcel } from './declarationDas';
import { buildDeclaration301Html } from './declaration301bisHtml';
import { buildDeclarationG50Html } from './declarationG50Html';

describe('declaration301bis', () => {
  it('returns null for empty', () => {
    assert.equal(
      buildDeclaration301Document({ slips: [], year: 2026, month: 7 }),
      null,
    );
  });

  it('sums IRG and builds excel', () => {
    const doc = buildDeclaration301Document({
      year: 2026,
      month: 7,
      ordonnateurCode: '107413',
      slips: [
        {
          matricule: '1',
          fullName: 'أ',
          baseImposable: 10000,
          irg: 500,
          isContractuel: false,
        },
        {
          matricule: '2',
          fullName: 'ب',
          baseImposable: 8000,
          irg: 300,
          isContractuel: true,
        },
      ],
    });
    assert.ok(doc);
    assert.equal(doc!.headcount, 2);
    assert.equal(doc!.totalIrg, 800);
    assert.equal(doc!.totalBase, 18000);
    const xls = buildDeclaration301Excel(doc!);
    assert.match(xls.text, /Excel\.Sheet/);
    assert.match(xls.filename, /301bis_07-2026/);
    const html = buildDeclaration301Html(doc!, 'ar');
    assert.match(html, /301/);
  });
});

describe('declarationG50', () => {
  it('IRG total matches 301-style inputs', () => {
    const g50 = buildDeclarationG50Document({
      year: 2026,
      month: 7,
      headcount: 2,
      totalBase: 18000,
      totalIrg: 800,
      totalSs: 1620,
      ordonnateurCode: '107413',
    });
    assert.ok(g50);
    assert.equal(g50!.totalIrg, 800);
    const xls = buildDeclarationG50Excel(g50!);
    assert.match(xls.filename, /G50_IRG/);
    assert.match(buildDeclarationG50Html(g50!, 'fr'), /G50/);
  });
});

describe('declarationDas', () => {
  it('aggregates months per employee', () => {
    const doc = buildDeclarationDasDocument({
      year: 2026,
      ordonnateurCode: '107413',
      slips: [
        {
          employeeId: 'e1',
          matricule: 'M1',
          fullName: 'عامل',
          month: 1,
          baseImposable: 1000,
          irg: 50,
          ss: 90,
          isContractuel: false,
        },
        {
          employeeId: 'e1',
          matricule: 'M1',
          fullName: 'عامل',
          month: 2,
          baseImposable: 1000,
          irg: 50,
          ss: 90,
          isContractuel: false,
        },
        {
          employeeId: 'e2',
          matricule: 'M2',
          fullName: 'متعاقد',
          month: 7,
          baseImposable: 2000,
          irg: 100,
          ss: 180,
          isContractuel: true,
        },
      ],
    });
    assert.ok(doc);
    assert.equal(doc!.headcount, 2);
    assert.equal(doc!.totalIrg, 200);
    const e1 = doc!.rows.find((r) => r.matricule === 'M1');
    assert.ok(e1);
    assert.equal(e1!.monthsPresent, 2);
    assert.equal(e1!.totalBase, 2000);
    const xls = buildDeclarationDasExcel(doc!);
    assert.match(xls.filename, /DAS_2026/);
  });
});
