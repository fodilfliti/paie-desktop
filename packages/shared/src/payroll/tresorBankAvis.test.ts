import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_ORG_HEADER } from '../config/orgHeader';
import { DEFAULT_TRESOR_META } from '../config/tresorSettings';
import { buildTresorAvisDocumentsForSlice } from './tresorAvisVirement';
import { buildTresorBankAvisDocuments } from './tresorBankAvis';
import { buildTresorBankAvisHtml } from './tresorBankAvisHtml';

const worker = (i: number, net = 40000 + i) => ({
  fullName: `عامل ${i}`,
  account: `0040000${i}`,
  net,
});

function build(groups: Array<{ bank: string; slips: ReturnType<typeof worker>[] }>) {
  return buildTresorBankAvisDocuments({
    groups: groups.map((g) => ({ bankLabel_ar: g.bank, bankLabel_fr: g.bank, slips: g.slips })),
    year: 2026,
    month: 12,
    meta: DEFAULT_TRESOR_META,
    mandatNo: '120',
    mandatDate: '2026/12/23',
    subject_ar: 'دفع مرتب شهر ديسمبر 2026',
    subject_fr: 'Paiement salaires décembre 2026',
    paymentMode_ar: 'حساب بنكي',
    paymentMode_fr: 'Banque',
    employeesLabel_ar: 'المرسمين',
    employeesLabel_fr: 'Titulaires',
  });
}

describe('bank إشعار بالتحويل', () => {
  it('one avis per positive-net worker, grouped by bank', () => {
    const docs = build([
      { bank: 'BNA', slips: [worker(1), worker(2, 0), worker(3)] },
      { bank: 'CPA', slips: [worker(4)] },
      { bank: 'BEA', slips: [worker(5, 0)] },
    ]);
    assert.deepEqual(
      docs.map((d) => [d.bankLabel_ar, d.beneficiary, d.amount]),
      [
        ['BNA', 'عامل 1', 40001],
        ['BNA', 'عامل 3', 40003],
        ['CPA', 'عامل 4', 40004],
      ],
    );
    assert.match(docs[0]!.mandatNo, /120$/);
  });

  it('20 workers across 4 banks → 20 avis, three per A4 landscape sheet (7 sheets)', () => {
    const docs = build([
      { bank: 'BNA', slips: [1, 2, 3, 4, 5].map((i) => worker(i)) },
      { bank: 'CPA', slips: [6, 7, 8, 9, 10].map((i) => worker(i)) },
      { bank: 'BADR', slips: [11, 12, 13, 14, 15].map((i) => worker(i)) },
      { bank: 'BEA', slips: [16, 17, 18, 19, 20].map((i) => worker(i)) },
    ]);
    assert.equal(docs.length, 20);
    const html = buildTresorBankAvisHtml(docs, 'ar');
    assert.equal(html.match(/<section class="page/g)?.length, 7);
    assert.equal(html.match(/class="slip/g)?.length, 21);
    assert.equal(html.match(/class="slip"/g)?.length, 14);
    assert.equal(html.match(/class="slip last"/g)?.length, 7);
    assert.ok(html.includes('size: A4 landscape'));
    assert.ok(html.includes('حساب بنكي - BNA'));
    assert.ok(html.includes('حساب بنكي - BEA'));
  });
});

describe('R4 بيان بالتحويل — bank channel', () => {
  const r4 = (slips: Array<{ bank: string; order: number; i: number }>) =>
    buildTresorAvisDocumentsForSlice({
      slips: slips.map(({ bank, order, i }) => ({
        ...worker(i),
        paymentMethodCode: bank,
        bankLabel_ar: bank,
        bankLabel_fr: bank,
        bankSortOrder: order,
        isContractuel: false,
      })),
      year: 2026,
      month: 12,
      org: DEFAULT_ORG_HEADER,
      meta: DEFAULT_TRESOR_META,
      mandatNo: '75',
      mandatDate: '2026/12/23',
      subject_ar: 's',
      subject_fr: 's',
      paymentMode_ar: 'التحويل البنكي',
      paymentMode_fr: 'Virement bancaire',
      employeesLabel_ar: 'المرسمين',
      employeesLabel_fr: 'Titulaires',
      bankLabel_ar: 'التحويل البنكي',
      bankLabel_fr: 'Virement bancaire',
      channel: 'BANKS',
      workerKind: 'titulaire',
    });

  it('one block of pages per bank (sort order), no all-banks global total when each bank is 1 page', () => {
    const docs = r4([
      { bank: 'CPA', order: 2, i: 1 },
      { bank: 'BNA', order: 1, i: 2 },
      { bank: 'CPA', order: 2, i: 3 },
    ]);
    assert.deepEqual(
      docs.map((d) => [d.bankLabel_ar, d.rows.length, d.pageNo, d.pageCount]),
      [
        ['BNA', 1, 1, 2],
        ['CPA', 2, 2, 2],
      ],
    );
    assert.equal(docs[0]!.grandTotal, undefined);
    assert.equal(docs[1]!.grandTotal, undefined);
  });

  it('per-bank global total only on the last page of a bank spanning >1 page', () => {
    const bna = Array.from({ length: 22 }, (_, k) => ({ bank: 'BNA', order: 1, i: k + 1 }));
    const cpa = [{ bank: 'CPA', order: 2, i: 99 }];
    const docs = r4([...bna, ...cpa]);
    assert.equal(docs.length, 3);
    // BNA page 1 & 2 → grandTotal on page 2 only (sum of BNA's 22 workers)
    assert.equal(docs[0]!.bankLabel_ar, 'BNA');
    assert.equal(docs[0]!.groupPageCount, 2);
    assert.equal(docs[0]!.grandTotal, undefined);
    assert.equal(docs[1]!.bankLabel_ar, 'BNA');
    assert.equal(docs[1]!.groupPageCount, 2);
    const bnaExpected = bna.reduce((a, x) => a + 40000 + x.i, 0);
    assert.equal(docs[1]!.grandTotal, bnaExpected);
    // CPA single page → no grandTotal, groupPageCount = 1 (not global 3)
    assert.equal(docs[2]!.bankLabel_ar, 'CPA');
    assert.equal(docs[2]!.groupPageCount, 1);
    assert.equal(docs[2]!.grandTotal, undefined);
  });
});
