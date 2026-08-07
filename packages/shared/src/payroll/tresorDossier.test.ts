/**
 * QA helpers for Trésor dossier: settings resolve + slice filter + R2 totals.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_TRESOR_META,
  resolveTresorMeta,
  formatTresorProgramCodes,
  engagementImputationFromMeta,
  TRESOR_SETTING_KEYS,
} from '../config/tresorSettings';
import {
  filterSlipsForTresorSlice,
  TRESOR_SLICE_ORDER,
  tresorSliceId,
  tresorMandatNoForSlice,
  padTresorMandatNo,
} from './tresorSlices';
import { buildTresorMandatRecap } from './tresorMandatRecap';
import { buildPaieListDocuments } from './paieList';
import { buildCnasDocuments } from './cnas';
import { buildCosDocuments } from './cos';
import { buildPaieListHtml } from './paieListHtml';
import { buildTresorMandatRecapHtml } from './tresorMandatRecapHtml';
import { buildCnasHtml } from './cnasHtml';
import { buildCosHtml } from './cosHtml';
import { printPaperHintText } from '../print/pageGeometry';
import type { PayslipCalcResult } from './engine';

function fakeCalc(partial: Partial<PayslipCalcResult>): PayslipCalcResult {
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
    af: 300,
    salaireUnique: 0,
    majoration: 0,
    totalAllocations: 300,
    mutuelle: 0,
    oeuvreSocial: 100,
    autresPrelevements: 50,
    absenceDays: 0,
    absenceDeduction: 0,
    totalPrelevements: 1730,
    net: 10570,
    ...partial,
  };
}

describe('tresorSettings', () => {
  it('resolveTresorMeta keeps defaults when map empty', () => {
    const m = resolveTresorMeta({});
    assert.equal(m.ordonnateur_code, DEFAULT_TRESOR_META.ordonnateur_code);
    assert.equal(m.compte_tresor, DEFAULT_TRESOR_META.compte_tresor);
    assert.equal(m.chapitre, '31');
    assert.equal(
      formatTresorProgramCodes(m),
      '005/019/2013/02/000',
    );
  });

  it('resolveTresorMeta overrides treasurer and ordonnateur', () => {
    const m = resolveTresorMeta({
      [TRESOR_SETTING_KEYS.treasurerAr]: 'أمين تجريبي',
      'export.ordonnateur_code': '999001',
    });
    assert.equal(m.treasurer_ar, 'أمين تجريبي');
    assert.equal(m.ordonnateur_code, '999001');
  });

  it('engagementImputationFromMeta maps chapitre and articles', () => {
    const m = resolveTresorMeta({});
    const i = engagementImputationFromMeta(m);
    assert.equal(i.chapitre, '31');
    assert.equal(i.article, m.article_salary);
    assert.equal(i.programCodes, '005/019/2013/02/000');
  });
});

describe('tresorSlices', () => {
  const slips = [
    { isContractuel: false, paymentMethodCode: 'CCP', id: 't-ccp' },
    { isContractuel: false, paymentMethodCode: 'BEA', id: 't-bank' },
    { isContractuel: true, paymentMethodCode: 'BEA', id: 'c-bank' },
    { isContractuel: true, paymentMethodCode: 'ORDER', id: 'c-tresor' },
  ];

  it('has 6 ordered slices', () => {
    assert.equal(TRESOR_SLICE_ORDER.length, 6);
    assert.equal(tresorSliceId(TRESOR_SLICE_ORDER[0]!), 'titulaire:CCP');
    assert.equal(tresorSliceId(TRESOR_SLICE_ORDER[5]!), 'contractuel:BANKS');
  });

  it('filters worker × channel; empty when no match', () => {
    const titCcp = filterSlipsForTresorSlice(slips, {
      workerKind: 'titulaire',
      channel: 'CCP',
    });
    assert.deepEqual(
      titCcp.map((s) => s.id),
      ['t-ccp'],
    );

    const contBanks = filterSlipsForTresorSlice(slips, {
      workerKind: 'contractuel',
      channel: 'BANKS',
    });
    assert.deepEqual(
      contBanks.map((s) => s.id),
      ['c-bank'],
    );

    const titTresor = filterSlipsForTresorSlice(slips, {
      workerKind: 'titulaire',
      channel: 'TRESOR',
    });
    assert.equal(titTresor.length, 0);
  });
});

describe('buildTresorMandatRecap', () => {
  it('returns null for empty slips', () => {
    assert.equal(
      buildTresorMandatRecap({
        slips: [],
        pack: { year: 2026, month: 7, mandatNo: '69', mandatDate: '01/07/2026' },
      }),
      null,
    );
  });

  it('pads mandat and sums SP / primes / retenues / net', () => {
    const doc = buildTresorMandatRecap({
      slips: [
        {
          calc: fakeCalc({}),
          paymentMethodCode: 'BEA',
          isContractuel: true,
          oeuvreSocial: 100,
        },
        {
          calc: fakeCalc({ net: 8000, ss: 900 }),
          paymentMethodCode: 'CCP',
          isContractuel: true,
        },
      ],
      pack: {
        year: 2026,
        month: 7,
        mandatNo: '69',
        mandatDate: '04/08/2026',
        paymentMode: 'Bancaire',
      },
    });
    assert.ok(doc);
    assert.equal(doc!.mandatNo, '069');
    assert.equal(doc!.beneficiaryCount, 2);
    assert.equal(doc!.articleSalary, 20000);
    assert.equal(doc!.articleIndemnity, 4000);
    assert.equal(doc!.articleFamily, 600);
    assert.equal(doc!.ssEmployee, 1980);
    assert.equal(doc!.oeuvreSocial, 200);
    assert.equal(doc!.net, 18570);
    assert.ok(doc!.netBanks > 0);
    assert.ok(doc!.netCcp > 0);
  });
});

describe('tresor pack R1+R2+R3 shared حوالة (QA3)', () => {
  it('one contractuel×BANKS slice shares mandatNo across R1 R2 R3', () => {
    const mandatNo = '069';
    const mandatDate = '04/08/2026';
    const year = 2026;
    const month = 7;
    const subject_ar = 'دفع مرتب — متعاقدون · بنكي';
    const subject_fr = 'Paiement — Contractuels · Bancaire';

    const slips = [
      {
        calc: fakeCalc({ oeuvreSocial: 120 }),
        fullName: 'عامل أ',
        account: '001',
        indexNo: 498,
        paymentMethodCode: 'BEA',
        bankLabel_ar: 'BEA',
        bankLabel_fr: 'BEA',
        isContractuel: true,
        matricule: 'C1',
        oeuvreSocial: 120,
      },
      {
        calc: fakeCalc({ net: 9000, oeuvreSocial: 80 }),
        fullName: 'عامل ب',
        account: '002',
        indexNo: 500,
        paymentMethodCode: 'BNA',
        bankLabel_ar: 'BNA',
        bankLabel_fr: 'BNA',
        isContractuel: true,
        matricule: 'C2',
        oeuvreSocial: 80,
      },
    ];

    const slice = { workerKind: 'contractuel' as const, channel: 'BANKS' as const };
    const filtered = filterSlipsForTresorSlice(slips, slice);
    assert.equal(filtered.length, 2);

    const emptyTitCcp = filterSlipsForTresorSlice(slips, {
      workerKind: 'titulaire',
      channel: 'CCP',
    });
    assert.equal(emptyTitCcp.length, 0);

    const r1 = buildPaieListDocuments({
      slips: filtered,
      year,
      month,
      ordonnateurCode: '107413',
      pack: {
        mandatNo,
        mandatDate,
        treasurer_ar: 'أمين',
        treasurer_fr: 'Tresorier',
        programCodes: '005/019/2013/02/000',
        subject_ar,
        subject_fr,
      },
    });
    // R1 = one page per bank within the BANKS slice (same رقم الحوالة)
    assert.equal(r1.length, 2);
    const banks = r1.map((d) => d.bankLabel_fr).sort();
    assert.deepEqual(banks, ['BEA', 'BNA']);
    for (const d of r1) {
      assert.equal(d.pack?.mandatNo, mandatNo);
      assert.equal(d.pack?.mandatDate, mandatDate);
      assert.equal(d.workerKind, 'contractuel');
      assert.equal(d.rows.length, 1);
    }

    const r2 = buildTresorMandatRecap({
      slips: filtered.map((s) => ({
        calc: s.calc,
        paymentMethodCode: s.paymentMethodCode,
        isContractuel: s.isContractuel,
        oeuvreSocial: s.oeuvreSocial,
      })),
      pack: {
        year,
        month,
        mandatNo,
        mandatDate,
        paymentMode: 'Bancaire',
        subject_ar,
        subject_fr,
      },
    });
    assert.ok(r2);
    assert.equal(r2!.mandatNo, '069');
    assert.equal(r2!.beneficiaryCount, 2);

    const r3Cnas = buildCnasDocuments({
      slips: filtered.map((s) => ({
        calc: s.calc,
        paymentMethodCode: s.paymentMethodCode,
        isContractuel: s.isContractuel,
      })),
      year,
      month,
      ordonnateurCode: '107413',
      mandatNo,
      mandatDate,
      subject_ar,
      subject_fr,
    });
    assert.equal(r3Cnas.length, 1);
    assert.equal(r3Cnas[0]!.channel, 'BANKS');
    assert.equal(r3Cnas[0]!.mandatNo, mandatNo);

    const r3Cos = buildCosDocuments({
      slips: filtered.map((s) => ({
        matricule: s.matricule,
        fullName: s.fullName,
        oeuvreSocial: s.oeuvreSocial,
        paymentMethodCode: s.paymentMethodCode,
        isContractuel: s.isContractuel,
      })),
      year,
      month,
      ordonnateurCode: '107413',
      accountNo: '00813001113000024138',
      mandatNo,
      mandatDate,
      subject_ar,
      subject_fr,
    });
    assert.equal(r3Cos.length, 1);
    assert.equal(r3Cos[0]!.mandatNo, mandatNo);
    assert.equal(r3Cos[0]!.headcount, 2);
  });
});

describe('tresor mandat increment (QA4)', () => {
  it('pads and increments per non-empty slice index', () => {
    assert.equal(padTresorMandatNo('69'), '069');
    assert.equal(tresorMandatNoForSlice('069', 0, true), '069');
    assert.equal(tresorMandatNoForSlice('069', 1, true), '070');
    assert.equal(tresorMandatNoForSlice('069', 2, true), '071');
  });

  it('reuses same number when increment is off', () => {
    assert.equal(tresorMandatNoForSlice('069', 0, false), '069');
    assert.equal(tresorMandatNoForSlice('069', 1, false), '069');
    assert.equal(tresorMandatNoForSlice('069', 5, false), '069');
  });

  it('July-like two non-empty slices get 069 then 070', () => {
    const order = TRESOR_SLICE_ORDER.filter((s) =>
      (s.workerKind === 'titulaire' && s.channel === 'BANKS') ||
      (s.workerKind === 'contractuel' && s.channel === 'BANKS'),
    );
    // Wizard order is full TRESOR_SLICE_ORDER; non-empty appear as titulaire:BANKS then contractuel:BANKS
    const nonEmptyIds = ['titulaire:BANKS', 'contractuel:BANKS'];
    let index = 0;
    const assigned: Record<string, string> = {};
    for (const slice of TRESOR_SLICE_ORDER) {
      const id = tresorSliceId(slice);
      if (!nonEmptyIds.includes(id)) continue;
      assigned[id] = tresorMandatNoForSlice('069', index, true);
      index += 1;
    }
    assert.deepEqual(assigned, {
      'titulaire:BANKS': '069',
      'contractuel:BANKS': '070',
    });
    assert.equal(order.length, 2);
  });
});

describe('empty slices skipped (QA5)', () => {
  it('build* return empty/null when slice has no slips', () => {
    assert.deepEqual(
      buildPaieListDocuments({
        slips: [],
        year: 2026,
        month: 7,
      }),
      [],
    );
    assert.equal(
      buildTresorMandatRecap({
        slips: [],
        pack: { year: 2026, month: 7, mandatNo: '1', mandatDate: '01/07/2026' },
      }),
      null,
    );
    assert.deepEqual(
      buildCnasDocuments({
        slips: [],
        year: 2026,
        month: 7,
      }),
      [],
    );
    assert.deepEqual(
      buildCosDocuments({
        slips: [],
        year: 2026,
        month: 7,
      }),
      [],
    );
  });
});

describe('TD print geometry & 15 workers per page (fidelity)', () => {
  it('R1 HTML is A3 landscape; chunks at 15 with per-page totals', () => {
    const slips = Array.from({ length: 25 }, (_, i) => ({
      calc: fakeCalc({ net: 1000 + i }),
      fullName: `عامل ${i + 1}`,
      account: String(i + 1).padStart(3, '0'),
      indexNo: 498,
      paymentMethodCode: 'CCP',
      bankLabel_ar: 'CCP',
      bankLabel_fr: 'CCP',
      isContractuel: false,
    }));
    const docs = buildPaieListDocuments({
      slips,
      year: 2026,
      month: 7,
      pack: {
        mandatNo: '069',
        mandatDate: '04/08/2026',
        paymentMode_ar: 'حساب جاري بريدي',
        paymentMode_fr: 'CCP',
        subject_ar: 'اختبار',
        subject_fr: 'Test',
      },
    });
    assert.equal(docs.length, 2);
    assert.equal(docs[0]!.rows.length, 15);
    assert.equal(docs[1]!.rows.length, 10);
    assert.equal(docs[0]!.rows[0]!.lineNo, 1);
    assert.equal(docs[0]!.rows[14]!.lineNo, 15);
    assert.equal(docs[1]!.rows[0]!.lineNo, 16);
    assert.equal(docs[0]!.headcount, 15);
    assert.equal(docs[1]!.headcount, 10);
    // Per-page totals = sum of that page only
    const page1Net = docs[0]!.rows.reduce((s, r) => s + r.net, 0);
    assert.equal(docs[0]!.totals.net, Math.round(page1Net * 100) / 100);
    const html = buildPaieListHtml(docs, 'ar');
    assert.match(html, /@page\s*\{\s*size:\s*A3 landscape/);
    assert.match(html, /page break|class="page break"/i);
  });

  it('exactly 15 workers → one page', () => {
    const slips = Array.from({ length: 15 }, (_, i) => ({
      calc: fakeCalc({ net: 2000 }),
      fullName: `W${i}`,
      account: `a${i}`,
      paymentMethodCode: 'CCP',
      isContractuel: false,
    }));
    const docs = buildPaieListDocuments({ slips, year: 2026, month: 7 });
    assert.equal(docs.length, 1);
    assert.equal(docs[0]!.rows.length, 15);
  });

  it('R2 HTML is A3 landscape with EMISSION→PAYÉ stamps (not T2–T6)', () => {
    const doc = buildTresorMandatRecap({
      slips: [
        {
          calc: fakeCalc({}),
          paymentMethodCode: 'BEA',
          isContractuel: true,
          oeuvreSocial: 100,
        },
      ],
      pack: {
        year: 2026,
        month: 7,
        mandatNo: '069',
        mandatDate: '04/08/2026',
        paymentMode: 'Bancaire',
      },
    });
    assert.ok(doc);
    const html = buildTresorMandatRecapHtml(doc!, 'ar');
    assert.match(html, /@page\s*\{\s*size:\s*A3 landscape/);
    assert.match(html, /إصدار ← تصفية ← مدفوع/);
    assert.doesNotMatch(html, /التزام ← تصفية ← حوالة/);
  });

  it('R3 CNAS/COS HTML is A4 portrait', () => {
    const cnas = buildCnasDocuments({
      slips: [
        {
          calc: fakeCalc({ ss: 900 }),
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
      ],
      year: 2026,
      month: 7,
    });
    const cos = buildCosDocuments({
      slips: [
        {
          matricule: 'T1',
          fullName: 'عامل',
          oeuvreSocial: 50,
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
      ],
      year: 2026,
      month: 7,
    });
    assert.ok(cnas.length > 0);
    assert.ok(cos.length > 0);
    assert.match(buildCnasHtml(cnas, 'ar'), /@page\s*\{\s*size:\s*A4 portrait/);
    assert.match(buildCosHtml(cos, 'ar'), /@page\s*\{\s*size:\s*A4 portrait/);
  });

  it('print hint mentions continuous paper for A3', () => {
    assert.match(printPaperHintText('ar', 'a3-landscape'), /مستمر/);
    assert.match(printPaperHintText('fr', 'a3-landscape'), /continu/i);
  });
});
