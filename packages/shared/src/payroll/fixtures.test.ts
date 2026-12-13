/**
 * TX5 — golden fixtures ⊆ builders (no Excel/QRP auto layout apply).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { PAIE_LIST_AR } from './paieListFr3';
import { buildTresorMandatRecap } from './tresorMandatRecap';
import { buildTresorMandatRecapHtml } from './tresorMandatRecapHtml';
import type { PayslipCalcResult } from './engine';

const here = dirname(fileURLToPath(import.meta.url));

function loadJson<T>(name: string): T {
  return JSON.parse(readFileSync(join(here, '__fixtures__', name), 'utf8')) as T;
}

function fakeCalc(): PayslipCalcResult {
  return {
    sb: 8000,
    iep: 2000,
    salairePrincipal: 10000,
    indemnities: { isaa: 0, ira: 0, nuisance: 0, ifs: 0, ifc: 0 },
    totalPrimes: 2000,
    primePoste: 0,
    rendementMensuel: 0,
    baseImposable: 12000,
    ss: 1080,
    imposable: 0,
    irg: 500,
    af: 300,
    salaireUnique: 0,
    majoration: 0,
    totalAllocations: 300,
    mutuelle: 0,
    oeuvreSocial: 100,
    autresPrelevements: 0,
    absenceDays: 0,
    absenceDeduction: 0,
    totalPrelevements: 1680,
    net: 10620,
  };
}

describe('TX5 fixtures', () => {
  it('T1 document keys ⊇ golden required_document_keys', () => {
    const golden = loadJson<{
      required_document_keys: string[];
      required_meta_keys: string[];
      required_budget_line_keys: string[];
      required_ar_labels_in_html: string[];
    }>('t1-header.json');

    const doc = buildTresorMandatRecap({
      slips: [
        {
          calc: fakeCalc(),
          paymentMethodCode: 'CCP',
          isContractuel: false,
          oeuvreSocial: 100,
        },
      ],
      pack: {
        year: 2026,
        month: 4,
        mandatNo: '011',
        mandatDate: '01/04/2026',
        paymentMode: 'CCP',
        subject_ar: 'دفع مرتب شهر 4 2026',
        subject_fr: 'Salaires 4/2026',
      },
    });
    assert.ok(doc);
    for (const key of golden.required_document_keys) {
      assert.ok(key in doc!, `missing document key ${key}`);
    }
    for (const key of golden.required_meta_keys) {
      assert.ok(key in doc!.meta, `missing meta key ${key}`);
    }
    assert.ok(doc!.budgetLines.length > 0);
    for (const key of golden.required_budget_line_keys) {
      assert.ok(key in doc!.budgetLines[0]!, `missing budget line key ${key}`);
    }
    const html = buildTresorMandatRecapHtml(doc!, 'ar');
    for (const label of golden.required_ar_labels_in_html) {
      assert.ok(html.includes(label), `HTML missing label ${label}`);
    }
  });

  it('R1 PAIE_LIST_AR covers core QRP CCP PAYMENT 2026 labels', () => {
    const golden = loadJson<{ labels: string[] }>(
      'qrp-ccp-payment-2026-labels.json',
    );
    const appBlob = Object.values(PAIE_LIST_AR).join('\n');
    const mustFind = [
      'بيان الراتب',
      'رقم الحوالة',
      'تاريخ الحوالة',
      'طريقة الدفع',
      'الاسم و اللقب',
      'رقم الحساب',
      'المبلغ الصافي',
      'اقتطاعات',
      'الشهرية',
      'عاتق صاحب العمل',
      'المنح العائلية',
      'الخام',
    ];
    for (const needle of mustFind) {
      assert.ok(
        golden.labels.some((l) => l.includes(needle)) ||
          golden.labels.includes(needle),
        `QRP fixture missing ${needle}`,
      );
      assert.ok(
        appBlob.includes(needle) ||
          (needle === 'اقتطاعات' && appBlob.includes('اقتطاعات الشهرية')) ||
          (needle === 'الشهرية' && appBlob.includes('اقتطاعات الشهرية')),
        `PAIE_LIST_AR missing QRP label ${needle}`,
      );
    }
  });
});
