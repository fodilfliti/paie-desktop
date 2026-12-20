/**
 * DECL unit tests — 301 bis / G50 / DAS builders.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import ExcelJS from 'exceljs';
import {
  buildDeclaration301Document,
  buildDeclaration301Excel,
} from './declaration301bis';
import { buildDeclarationG50Document } from './declarationG50';
import {
  buildDeclarationG50Excel,
  readG50ExcelCell,
} from './declarationG50Excel';
import { G50A_EXCEL_CELLS, G50A_EXCEL_SHEET } from './declarationG50ExcelMap';
import { buildDeclarationDasDocument, buildDeclarationDasExcel } from './declarationDas';
import { buildDeclaration301Html } from './declaration301bisHtml';
import { buildDeclarationG50Html } from './declarationG50Html';
import { buildG50aTemplateWorkbook } from './declarationG50ExcelTemplate';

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
  it('IRG total matches 301-style inputs; overlay HTML uses GN50A template', async () => {
    const g50 = buildDeclarationG50Document({
      year: 2026,
      month: 8,
      headcount: 2,
      totalBase: 4924672.25,
      totalIrg: 643272,
      totalSs: 1620,
      ordonnateurCode: '107413',
      nif: '13018193032',
      printDate: '02/08/2026',
      mandatNo: '069',
    });
    assert.ok(g50);
    assert.equal(g50!.totalIrg, 643272);
    assert.equal(g50!.monthNameFr, 'août');
    assert.equal(g50!.mandatNo, '069');
    const html = buildDeclarationG50Html(g50!, 'fr');
    assert.match(html, /g50-page/);
    assert.match(html, /g50-table/);
    assert.match(html, /g50-hawala/);
    assert.match(html, /رقم الحوالة/);
    assert.match(html, /069/);
    assert.match(html, /TABLE 1/);
    assert.match(html, /TABLE 3/);
    assert.match(html, /TABLE 4/);
    assert.match(html, /643[\s\u00a0]?272,00/);
    assert.match(html, /4[\s\u00a0]?924[\s\u00a0]?672,25/);
    assert.match(html, /Août|août/i);
    assert.match(html, /13018193032|1 3 0 1 8/);

    const xlsx = await buildDeclarationG50Excel(g50!);
    assert.match(xlsx.filename, /G50A_IRG.*\.xlsx$/);
    assert.equal(xlsx.buffer[0], 0x50);
    assert.equal(xlsx.buffer[1], 0x4b);

    const e1l20Base = await readG50ExcelCell(xlsx.buffer, G50A_EXCEL_CELLS.e1l20Base);
    const e1l20Amount = await readG50ExcelCell(xlsx.buffer, G50A_EXCEL_CELLS.e1l20Amount);
    const recap = await readG50ExcelCell(xlsx.buffer, G50A_EXCEL_CELLS.recap4_1);
    const total = await readG50ExcelCell(xlsx.buffer, G50A_EXCEL_CELLS.montantTotal);
    assert.equal(e1l20Base, 4924672.25);
    assert.equal(e1l20Amount, 643272);
    assert.equal(recap, 643272);
    assert.equal(total, 643272);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(xlsx.buffer));
    const ws = wb.getWorksheet(G50A_EXCEL_SHEET);
    assert.ok(ws);
    const sheetText = JSON.stringify(ws.getSheetValues());
    assert.match(sheetText, /E 1 L 20/);
    assert.match(sheetText, /C 1 A 12/);
    assert.match(sheetText, /C 1 C 10/);
    assert.match(sheetText, /C\/201001\/L2/);
    assert.match(sheetText, /MONTANT TOTAL A PAYER/);
    assert.doesNotMatch(sheetText, /E 1 L 30/);
    assert.doesNotMatch(sheetText, /C 1 A 11/);
  });

  it('G50A template is landscape with G50A articles only', async () => {
    const wb = buildG50aTemplateWorkbook();
    const ws = wb.getWorksheet(G50A_EXCEL_SHEET);
    assert.ok(ws);
    assert.equal(ws.pageSetup.orientation, 'landscape');
    const titleCell = String(ws.getCell('F2').value ?? '');
    assert.match(titleCell, /Série G\. N° 50 A \(2001\)/);
    const text = JSON.stringify(ws.getSheetValues());
    assert.match(text, /TABLE 1 — TAP/);
    assert.match(text, /TABLE 3 — Versement forfaitaire/);
    assert.match(text, /TABLE 4 — Retenues/);
    assert.doesNotMatch(text, /E 1 L 30/);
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
