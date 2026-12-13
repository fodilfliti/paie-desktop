/**
 * TX3 — avis / SOSIAL / CNAS 25% multi-hawala builders.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PayslipCalcResult } from './engine';
import { buildTresorAvisDocuments } from './tresorAvisVirement';
import { buildTresorAvisHtml } from './tresorAvisVirementHtml';
import { buildTresorSosialDocuments } from './tresorSosial';
import { buildTresorSosialHtml } from './tresorSosialHtml';
import { buildTresorCnas25Document } from './tresorCnas25Recap';
import { buildTresorCnas25Html } from './tresorCnas25RecapHtml';

function fakeCalc(partial: Partial<PayslipCalcResult> = {}): PayslipCalcResult {
  return {
    sb: 0,
    iep: 0,
    salairePrincipal: 10000,
    indemnities: { isaa: 0, ira: 0, nuisance: 0, ifs: 0, ifc: 0 },
    totalPrimes: 2000,
    primePoste: 0,
    rendementMensuel: 0,
    baseImposable: 12000,
    ss: 1080,
    imposable: 0,
    irg: 500,
    af: 0,
    salaireUnique: 0,
    majoration: 0,
    totalAllocations: 0,
    mutuelle: 0,
    oeuvreSocial: 100,
    autresPrelevements: 0,
    absenceDays: 0,
    absenceDeduction: 0,
    totalPrelevements: 1680,
    net: 10320,
    ...partial,
  };
}

describe('TX3 tresorAvisVirement', () => {
  it('splits channel × corps and skips empty; increments hawala', () => {
    const docs = buildTresorAvisDocuments({
      year: 2026,
      month: 8,
      mandatStart: 83,
      slips: [
        {
          fullName: 'أ',
          account: '001',
          net: 1000,
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
        {
          fullName: 'ب',
          account: '002',
          net: 2000,
          paymentMethodCode: 'BEA',
          isContractuel: true,
        },
        {
          fullName: 'ج',
          account: '003',
          net: 0,
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
      ],
    });
    assert.equal(docs.length, 2);
    assert.equal(docs[0]!.channel, 'CCP');
    assert.equal(docs[0]!.workerKind, 'titulaire');
    assert.equal(docs[0]!.mandatNo, '083');
    assert.equal(docs[0]!.rows.length, 1);
    assert.equal(docs[1]!.channel, 'BANKS');
    assert.equal(docs[1]!.workerKind, 'contractuel');
    assert.equal(docs[1]!.mandatNo, '084');
    const html = buildTresorAvisHtml(docs, 'ar');
    assert.match(html, /بيان بالتحويل/);
    assert.match(html, /تحديد المستفيد/);
    assert.match(html, /البرنامج الفرعي/);
    assert.doesNotMatch(html, /foot-num/);
    assert.match(html, /@page\s*\{\s*size:\s*A4 portrait/);
  });

  it('paginates 21 workers into 2 pages (20 + 1)', () => {
    const slips = Array.from({ length: 21 }, (_, i) => ({
      fullName: `w${i}`,
      account: '001',
      net: 100,
      paymentMethodCode: 'CCP',
      isContractuel: false,
    }));
    const docs = buildTresorAvisDocuments({
      year: 2026,
      month: 8,
      mandatStart: 1,
      slips,
    });
    assert.equal(docs.length, 2);
    assert.equal(docs[0]!.rows.length, 20);
    assert.equal(docs[1]!.rows.length, 1);
    assert.equal(docs[0]!.total, 2000);
    assert.equal(docs[1]!.total, 100);
    assert.equal(docs[0]!.showAmountWords, true);
    assert.equal(docs[1]!.showAmountWords, true);
  });
});

describe('TX3 tresorSosial', () => {
  it('builds TIT / TIT BANK / CONTRA pages like SOSIAL QRP', () => {
    const docs = buildTresorSosialDocuments({
      year: 2026,
      month: 8,
      mandatStart: 10,
      slips: [
        {
          fullName: 'مرسم خزينة',
          indexNo: 498,
          oeuvreSocial: 50,
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
        {
          fullName: 'مرسم بنك',
          indexNo: 500,
          oeuvreSocial: 60,
          paymentMethodCode: 'BNA',
          isContractuel: false,
        },
        {
          fullName: 'متعاقد',
          oeuvreSocial: 40,
          paymentMethodCode: 'CCP',
          isContractuel: true,
        },
        {
          fullName: 'صفر',
          oeuvreSocial: 0,
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
      ],
    });
    assert.equal(docs.length, 3);
    assert.equal(docs[0]!.pageKind, 'tit_treasury');
    assert.equal(docs[0]!.mandatNo, '010');
    assert.equal(docs[1]!.pageKind, 'tit_bank');
    assert.equal(docs[1]!.mandatNo, '011');
    assert.equal(docs[2]!.pageKind, 'contra');
    assert.equal(docs[2]!.mandatNo, '012');
    const html = buildTresorSosialHtml(docs, 'ar');
    assert.match(html, /دفع مساهمة الخدمات الاجتماعية/);
  });
});

describe('TX3 tresorCnas25 multi-hawala', () => {
  it('assigns child hawalas then parent; returns next counter', () => {
    const doc = buildTresorCnas25Document({
      year: 2025,
      month: 10,
      hawalaStart: 99,
      slips: [
        {
          calc: fakeCalc({ baseImposable: 10000 }),
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
        {
          calc: fakeCalc({ baseImposable: 8000 }),
          paymentMethodCode: 'ORDER',
          isContractuel: false,
        },
        {
          calc: fakeCalc({ baseImposable: 5000 }),
          paymentMethodCode: 'BEA',
          isContractuel: false,
        },
        {
          calc: fakeCalc({ baseImposable: 4000 }),
          paymentMethodCode: 'CCP',
          isContractuel: true,
        },
        {
          calc: fakeCalc({ baseImposable: 3000 }),
          paymentMethodCode: 'BNA',
          isContractuel: true,
        },
      ],
    });
    assert.ok(doc);
    assert.equal(doc!.lines.length, 5);
    assert.equal(doc!.lines[0]!.hawalaNo, '099');
    assert.equal(doc!.lines[4]!.hawalaNo, '103');
    assert.equal(doc!.parentHawalaNo, '104');
    assert.equal(doc!.hawalaNextAfter, 105);
    // 25% of sum gross
    const expected = Math.round((10000 + 8000 + 5000 + 4000 + 3000) * 0.25 * 100) / 100;
    assert.equal(doc!.totalPatronal, expected);
    const html = buildTresorCnas25Html(doc!, 'ar');
    assert.match(html, /بيان دفع مساهمة في الضمان الاجتماعي/);
    assert.match(html, /104/);
  });

  it('returns null when empty', () => {
    assert.equal(
      buildTresorCnas25Document({ slips: [], year: 2026, month: 1 }),
      null,
    );
  });
});
