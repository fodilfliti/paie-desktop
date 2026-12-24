/**
 * QA helpers for Trésor dossier: settings resolve + slice filter + R2 totals.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_TRESOR_META,
  resolveTresorMeta,
  resolveTresorHawala,
  hawalaNextAfterPrint,
  formatTresorProgramCodes,
  formatTresorImputationCompact,
  formatTresorArticleCodesList,
  engagementImputationFromMeta,
  tresorPayArticlesForKind,
  tresorMetaForWorkerKind,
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
import { buildCosDocuments, buildCosGlobalDocuments } from './cos';
import { buildPaieListHtml } from './paieListHtml';
import { buildTresorMandatRecapHtml } from './tresorMandatRecapHtml';
import { buildTresorNafaqatGlobalDocuments } from './tresorNafaqatGlobal';
import {
  buildTresorAvisDocumentsForSlice,
  TRESOR_AVIS_ROWS_PER_PAGE,
} from './tresorAvisVirement';
import { amountInWords } from './amountWords';
import { buildTresorAvisHtml } from './tresorAvisVirementHtml';
import { buildTresorIcharDocument } from './tresorIcharTahwil';
import { buildTresorIcharHtml } from './tresorIcharTahwilHtml';
import { buildTresorChahadatAdaaDocument } from './tresorChahadatAdaa';
import { buildTresorChahadatAdaaHtml } from './tresorChahadatAdaaHtml';
import { buildCnasHtml } from './cnasHtml';
import { buildCosHtml } from './cosHtml';
import { printPaperHintText } from '../print/pageGeometry';
import {
  articleClassCode,
  buildTresorHawalaTableDocument,
  formatHawalaTableNo,
} from './tresorHawalaTable';
import { buildTresorHawalaTableHtml, paginateHawalaBlocks } from './tresorHawalaTableHtml';
import { buildTresorCnas14100Document } from './tresorCnas14100';
import { buildTresorCnas14100Html } from './tresorCnas14100Html';
import { buildTresorCnas25SanadDocument } from './tresorCnas25Sanad';
import { buildTresorCnas25SanadHtml } from './tresorCnas25SanadHtml';
import { buildTresorCnas25BayanDocument } from './tresorCnas25Recap';
import { buildTresorCnas25BayanHtml } from './tresorCnas25BayanHtml';
import { CNAS_SS_EMPLOYER_RATE } from './cnasFr3';
import type { PayslipCalcResult } from './engine';

function fakeCalc(partial: Partial<PayslipCalcResult>): PayslipCalcResult {
  return {
    sb: 0,
    iep: 0,
    salairePrincipal: 10000,
    indemnities: { isaa: 0, ira: 0, nuisance: 0, ifs: 0, ifc: 0 },
    totalPrimes: 2000,
    primePoste: 0, // الزيادات column; 0 when no poste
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
    assert.equal(m.article_salary, '11110/11100');
    assert.equal(m.article_indemnity, '12110/12100');
    assert.equal(m.article_salary_contractuel, '11210/11200');
    assert.equal(m.article_indemnity_contractuel, '12210/12200');
    assert.equal(m.article_cos, '13100/13000');
    assert.equal(m.cnas_beneficiary_account, '4418100000');
    assert.equal(
      formatTresorProgramCodes(m),
      '05/19/02/2013/00',
    );
    assert.equal(m.program_portfolio, '05');
    assert.equal(m.program_portfolio_label_ar, 'وزارة الداخلية و الجماعات المحلية');
    assert.equal(m.activity_label_ar.includes('تلمسان'), true);
  });

  it('pay articles: titulaires 11110/12110, contractuels 11210/12210', () => {
    const m = resolveTresorMeta({});
    const tit = tresorPayArticlesForKind(m, 'titulaire');
    const cont = tresorPayArticlesForKind(m, 'contractuel');
    assert.equal(tit.article_salary, '11110/11100');
    assert.equal(tit.article_indemnity, '12110/12100');
    assert.equal(cont.article_salary, '11210/11200');
    assert.equal(cont.article_indemnity, '12210/12200');
    const cloned = tresorMetaForWorkerKind(m, true);
    assert.equal(cloned.article_salary, '11210/11200');
    assert.equal(cloned.article_indemnity, '12210/12200');
    assert.equal(m.article_salary, '11110/11100');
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
    assert.equal(i.articleCosCode, '13100/13000');
    assert.equal(i.programCodes, '05/19/02/2013/00');
  });

  it('resolveTresorHawala continues within year and resets on year change', () => {
    const same = resolveTresorHawala(
      {
        [TRESOR_SETTING_KEYS.hawalaNext]: '83',
        [TRESOR_SETTING_KEYS.hawalaYear]: '2026',
        [TRESOR_SETTING_KEYS.hawalaAutoIncrement]: '1',
      },
      2026,
    );
    assert.equal(same.next, 83);
    assert.equal(same.year, 2026);
    assert.equal(same.autoIncrement, true);

    const reset = resolveTresorHawala(
      {
        [TRESOR_SETTING_KEYS.hawalaNext]: '200',
        [TRESOR_SETTING_KEYS.hawalaYear]: '2025',
      },
      2026,
    );
    assert.equal(reset.next, 1);
    assert.equal(reset.year, 2026);
  });

  it('hawalaNextAfterPrint advances sequentially (not channel-fixed)', () => {
    // CCP 83, Banque 84, Khazina 85 → next 86
    assert.equal(hawalaNextAfterPrint(83, 3, true), 86);
    assert.equal(hawalaNextAfterPrint(83, 1, true), 84);
    assert.equal(hawalaNextAfterPrint(83, 3, false), 84);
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
    const r1Workers = r1.filter((d) => d.variant === 'employee');
    const r1Recap = r1.filter((d) => d.variant === 'global');
    assert.equal(r1Workers.length, 2);
    assert.equal(r1Recap.length, 1);
    const banks = r1Workers.map((d) => d.bankLabel_fr).sort();
    assert.deepEqual(banks, ['BEA', 'BNA']);
    for (const d of r1Workers) {
      assert.equal(d.pack?.mandatNo, mandatNo);
      assert.equal(d.pack?.mandatDate, mandatDate);
      assert.equal(d.workerKind, 'contractuel');
      assert.equal(d.rows.length, 1);
    }
    assert.equal(r1Recap[0]!.rows.length, 2);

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

    const r3CosGlobal = buildCosGlobalDocuments({
      slips: filtered.map((s) => ({
        matricule: s.matricule,
        fullName: s.fullName,
        oeuvreSocial: s.oeuvreSocial,
        baseImposable: s.calc.baseImposable,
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
    assert.equal(r3CosGlobal.length, 1);
    assert.equal(r3CosGlobal[0]!.mandatNo, mandatNo);
    assert.ok(r3CosGlobal[0]!.ninePct >= 0);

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
    assert.equal(docs.length, 3);
    assert.equal(docs[0]!.rows.length, 15);
    assert.equal(docs[1]!.rows.length, 10);
    assert.equal(docs[2]!.variant, 'global');
    assert.equal(docs[2]!.rows.length, 1);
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
    assert.match(html, /بيان الراتب/);
    assert.match(html, /اقتطاعات الشهرية/);
    assert.match(html, /سنة سابقة/);
    assert.match(html, /سنة جارية/);
    assert.match(html, /اقتطاعات شهرية \(يوم\)/);
    assert.match(html, /الرواتب/);
    assert.match(html, /العلاوات التعويضات/);
    assert.match(html, /الزيادات/);
    assert.match(html, /الخدمات الاجتماعية في عاتق صاحب العمل/);
    assert.doesNotMatch(html, /31\.11/);
    assert.doesNotMatch(html, /31\.12/);
    assert.match(html, /11000\/11100/);
    assert.match(html, /11110/);
    assert.match(html, /12000\/12100/);
    assert.match(html, /12110/);
    assert.match(html, /13000\/13100/);
    assert.doesNotMatch(html, /13110/);
    assert.doesNotMatch(html, /13100\/13000/);
    assert.match(html, /15130\/15000/);
    // R1 column accounts (SS / monthly / IRG) default to 0000000000
    assert.match(html, /0000000000/);
    assert.match(html, /RÉPUBLIQUE ALGÉRIENNE DÉMOCRATIQUE ET POPULAIRE/);
    assert.match(
      html,
      /<th>[^<]*التصنيف حسب النشاط[^<]*<\/th>\s*<th>[^<]*الرمز[^<]*<\/th>\s*<th>[^<]*التسمية[^<]*<\/th>/,
    );
    assert.doesNotMatch(html, /class="print-hint"/);
  });

  it('TX2: اقتطاعات الشهرية prior/current on R1 rows', () => {
    const docs = buildPaieListDocuments({
      slips: [
        {
          calc: fakeCalc({
            autresPrelevements: 80,
            mutuelle: 20,
            absenceDeduction: 10,
            absenceDays: 1,
          }),
          fullName: 'عامل أ',
          account: '001',
          paymentMethodCode: 'CCP',
          isContractuel: false,
          monthlyDedPriorYear: 120,
        },
      ],
      year: 2026,
      month: 1,
    });
    const row = docs[0]!.rows[0]!;
    assert.equal(row.monthlyDedPriorYear, 120);
    assert.equal(row.monthlyDedCurrentYear, 80);
    assert.equal(row.otherDed, 20);
    assert.equal(row.dayDed, 10);
    assert.equal(row.absenceDays, 1);
    assert.equal(docs[0]!.totals.monthlyDedPriorYear, 120);
    assert.equal(docs[0]!.totals.monthlyDedCurrentYear, 80);
    const html = buildPaieListHtml(docs, 'ar');
    assert.match(html, /اقتطاعات شهرية \(يوم\)/);
  });

  it('R1 columns after الخام sum to الخام (without adding الزيادات again)', () => {
    const docs = buildPaieListDocuments({
      slips: [
        {
          calc: fakeCalc({
            salairePrincipal: 10000,
            iep: 1800,
            primePoste: 900,
            totalPrimes: 2000,
            baseImposable: 12000,
            af: 300,
            salaireUnique: 50,
            majoration: 80,
          }),
          fullName: 'عامل ب',
          account: '002',
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
      ],
      year: 2026,
      month: 1,
    });
    const row = docs[0]!.rows[0]!;
    // الخام = baseImposable + AF + SU + majoration
    assert.equal(row.gross, 12430);
    // الرواتب + العلاوات التعويضات + الأجر الوحيد + العائلية(AF+maj)
    assert.equal(
      Math.round((row.sp + row.allowances + row.salaireUnique + row.af) * 100) /
        100,
      row.gross,
    );
    // الزيادات = علاوة المنصب (already inside العلاوات) — do not add again
    assert.equal(row.increases, 900);
    assert.equal(row.sp, 10000);
    assert.equal(row.allowances, 2000); // totalPrimes only
    assert.equal(row.af, 380); // 300 AF + 80 majoration
  });

  it('R1 الزيادات is 0 when no poste supérieur', () => {
    const docs = buildPaieListDocuments({
      slips: [
        {
          calc: fakeCalc({ iep: 7830, primePoste: 0, totalPrimes: 2000 }),
          fullName: '031336',
          account: '003',
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
      ],
      year: 2026,
      month: 1,
    });
    assert.equal(docs[0]!.rows[0]!.increases, 0);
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
    assert.equal(docs.length, 2);
    assert.equal(docs[0]!.rows.length, 15);
    assert.equal(docs[1]!.variant, 'global');
    assert.equal(docs[1]!.rows.length, 1);
  });

  it('R2 HTML is T1 layout (dual columns, not engagement stamps)', () => {
    const doc = buildTresorMandatRecap({
      slips: [
        {
          calc: fakeCalc({}),
          paymentMethodCode: 'BEA',
          paymentMethodLabel: 'BEA',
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
    assert.ok(doc!.budgetLines.length >= 4);
    assert.equal(doc!.workerKind_ar, 'متعاقدين');
    const html = buildTresorMandatRecapHtml(doc!, 'ar');
    assert.match(html, /@page\s*\{\s*size:\s*A3 landscape/);
    assert.match(html, /حوالة الدفع T1/);
    assert.match(html, /القيد الميزانياتي/);
    assert.match(html, /11210\/11000/);
    assert.match(html, /12210\/12000/);
    assert.match(html, /13100\/13000/);
    assert.doesNotMatch(html, /13110/);
    assert.match(html, /15110\/15000/);
    assert.match(html, /15130\/15000/);
    assert.match(html, /class="hdr-row"/);
    assert.match(html, /class="meta-kv"/);
    assert.match(html, /رمز الآمر بالصرف/);
    assert.match(html, /class="art-tbl"/);
    assert.match(html, /class="ded"/);
    assert.doesNotMatch(html, /التزام ← تصفية ← حوالة/);
    assert.match(html, /RÉPUBLIQUE ALGÉRIENNE DÉMOCRATIQUE ET POPULAIRE/);
    assert.match(
      html,
      /<th>[^<]*التصنيف حسب النشاط[^<]*<\/th>\s*<th>[^<]*الرمز[^<]*<\/th>\s*<th>[^<]*التسمية[^<]*<\/th>/,
    );
    assert.doesNotMatch(html, /class="print-hint"/);
    assert.doesNotMatch(html, /ورق مستمر للخزينة/);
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

describe('global نفقات الراتب (Excel مرتب شهر / PAY RECAP)', () => {
  it('builds one T1 page per non-empty channel×corps with articles + CNAS/IRG/sosial', () => {
    const docs = buildTresorNafaqatGlobalDocuments({
      slips: [
        {
          calc: fakeCalc({ net: 5000 }),
          paymentMethodCode: 'CCP',
          paymentMethodLabel: 'ح ب ج',
          isContractuel: false,
          oeuvreSocial: 80,
        },
        {
          calc: fakeCalc({ net: 7000, ss: 900, irg: 400 }),
          paymentMethodCode: 'CCP',
          isContractuel: true,
          oeuvreSocial: 50,
        },
        {
          calc: fakeCalc({ net: 3000 }),
          paymentMethodCode: 'ORDER',
          isContractuel: false,
          oeuvreSocial: 20,
        },
      ],
      year: 2026,
      month: 6,
      meta: DEFAULT_TRESOR_META,
      mandatStart: '69',
      mandatDate: '16/08/2026',
      incrementHawala: true,
    });
    // Slice order = corps then channel: tit×CCP, tit×TRESOR (ORDER), cont×CCP
    assert.equal(docs.length, 3);
    assert.equal(docs[0]!.mandatNo, '069');
    assert.equal(docs[1]!.mandatNo, '070');
    assert.equal(docs[2]!.mandatNo, '071');
    assert.equal(docs[0]!.workerKind_ar, 'مرسمين');
    assert.equal(docs[1]!.workerKind_ar, 'مرسمين');
    assert.equal(docs[2]!.workerKind_ar, 'متعاقدين');
    assert.ok(docs[0]!.netCcp > 0 || docs[0]!.netChannelLines.some((l) => l.label.includes('ح ب') || l.amount > 0));
    assert.ok(docs[0]!.budgetLines.some((b) => b.imputation.includes('11110')));
    assert.ok(docs[1]!.budgetLines.some((b) => b.imputation.includes('11110')));
    assert.ok(docs[2]!.budgetLines.some((b) => b.imputation.includes('11210')));
    assert.ok(docs.every((d) => d.ssEmployee >= 0 && d.irg >= 0));
    const html = buildTresorMandatRecapHtml(docs, 'ar');
    assert.match(html, /11110\/11000/);
    assert.match(html, /11210\/11000/);
    assert.match(html, /CNASAT|الضمان/);
    assert.match(html, /IRG|الضريبة/);
    assert.match(html, /الخدمات الإجتماعية|لجنة الخدمات/);
  });
});

describe('R4 بيان بالتحويل + R5 إشعار COS (dossier)', () => {
  it('R4 A4 portrait; 25 workers → 20 + 5 pages; 4 columns + sub-program', () => {
    const slips = Array.from({ length: 25 }, (_, i) => ({
      fullName: `عامل ${i + 1}`,
      account: `0079999900081999${String(i).padStart(4, '0')}`,
      net: 1000 + i,
      paymentMethodCode: 'CCP',
      isContractuel: false,
    }));
    const docs = buildTresorAvisDocumentsForSlice({
      slips,
      year: 2026,
      month: 8,
      org: {},
      meta: DEFAULT_TRESOR_META,
      mandatNo: '071',
      mandatDate: '02/08/2026',
      subject_ar: 'شهر 8 2026',
      subject_fr: 'Mois 8/2026',
      paymentMode_ar: 'حساب جاري بريدي',
      paymentMode_fr: 'CCP',
      employeesLabel_ar: 'المرسمين',
      employeesLabel_fr: 'Titulaires',
      bankLabel_ar: 'ح ب ج',
      bankLabel_fr: 'CCP',
      channel: 'CCP',
      workerKind: 'titulaire',
    });
    assert.equal(docs.length, 2);
    assert.equal(docs[0]!.rows.length, TRESOR_AVIS_ROWS_PER_PAGE);
    assert.equal(docs[1]!.rows.length, 5);
    assert.equal(docs[0]!.showAmountWords, true);
    assert.equal(docs[1]!.showAmountWords, true);
    const grandTotal = slips.reduce((a, s) => a + s.net, 0);
    const page1Only = slips.slice(0, 20).reduce((a, s) => a + s.net, 0);
    const page2Only = slips.slice(20).reduce((a, s) => a + s.net, 0);
    assert.equal(docs[0]!.total, page1Only);
    assert.equal(docs[1]!.total, page2Only);
    assert.notEqual(docs[1]!.total, grandTotal);
    // Global total only on the last page of a multi-page slice (Arabic + French).
    assert.equal(docs[0]!.grandTotal, undefined);
    assert.equal(docs[1]!.grandTotal, grandTotal);
    assert.equal(docs[1]!.grandTotalWords_ar, amountInWords(grandTotal, 'ar'));
    const htmlGrand = buildTresorAvisHtml(docs, 'ar');
    assert.equal((htmlGrand.match(/المجموع العام/g) ?? []).length, 2); // row + words line
    assert.ok(htmlGrand.includes(amountInWords(grandTotal, 'ar')));
    assert.ok(buildTresorAvisHtml(docs, 'fr').includes('المجموع العام'));
    assert.equal(docs[0]!.amountInWords_ar, amountInWords(page1Only, 'ar'));
    assert.equal(docs[1]!.amountInWords_ar, amountInWords(page2Only, 'ar'));
    // R4/R5 worker cell = البرنامج الفرعي (sub_program + label), not النشاط
    assert.match(docs[0]!.subProgram_ar, /^02\b/);
    assert.match(docs[0]!.subProgram_ar, /الدعم الاداري/);
    const html = buildTresorAvisHtml(docs, 'ar');
    assert.match(html, /class="words-amt"/);
    assert.match(html, /اوقف هذا الاشعار بالتحويل بمبلغ صافي قدره/);
    assert.ok(html.includes(amountInWords(page1Only, 'ar')));
    assert.ok(html.includes(amountInWords(page2Only, 'ar')));
    assert.match(html, /@page\s*\{\s*size:\s*A4 portrait/);
    assert.match(html, /بيان بالتحويل/);
    assert.match(html, /البرنامج الفرعي/);
    assert.match(html, /0079999900081999/);
    assert.match(html, /النفقات المقيدة/);
    assert.match(html, /class="hdr-compact"/);
    const lolfBody = html.match(/table class="lolf3"[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/);
    assert.ok(lolfBody);
    assert.equal((lolfBody[1]!.match(/<tr>/g) ?? []).length, 3);
  });

  it('R5 A4 landscape; full cos_account; skipped when oeuvreSocial = 0', () => {
    assert.equal(
      buildTresorIcharDocument({
        slips: [{ oeuvreSocial: 0 }],
        year: 2026,
        month: 8,
        meta: DEFAULT_TRESOR_META,
        mandatNo: '071',
        mandatDate: '02/08/2026',
        subject_ar: 'test',
        subject_fr: 'test',
        paymentMode_ar: 'CCP',
        paymentMode_fr: 'CCP',
        employeesLabel_ar: 'المرسمين',
        employeesLabel_fr: 'Titulaires',
        bankLabel_ar: 'ح ب ج',
        bankLabel_fr: 'CCP',
      }),
      null,
    );
    const doc = buildTresorIcharDocument({
      slips: [{ oeuvreSocial: 100 }, { oeuvreSocial: 50 }],
      year: 2026,
      month: 8,
      meta: DEFAULT_TRESOR_META,
      mandatNo: '071',
      mandatDate: '02/08/2026',
      subject_ar: 'test',
      subject_fr: 'test',
      paymentMode_ar: 'CCP',
      paymentMode_fr: 'CCP',
      employeesLabel_ar: 'المرسمين',
      employeesLabel_fr: 'Titulaires',
      bankLabel_ar: 'ح ب ج',
      bankLabel_fr: 'CCP',
    });
    assert.ok(doc);
    assert.equal(doc!.netAmount, 150);
    assert.equal(doc!.creditorAccount, '00813001113000024138');
    const html = buildTresorIcharHtml(doc!, 'ar');
    assert.match(html, /@page\s*\{\s*size:\s*A4 landscape/);
    assert.match(html, /إشعار بالتحويل/);
    assert.match(html, /00813001113000024138/);
    assert.match(html, /لجنة الخدمات الاجتماعية/);
    assert.match(html, /class="hdr-compact"/);
    assert.match(html, /class="page fill"/);
    assert.match(html, /class="body-grow"/);
    assert.match(html, /table class="body single-row"/);
    assert.match(html, /companion-page/);
    assert.match(html, /المبلغ/);
    assert.match(html, /عدد المقتطعين/);
    assert.equal(doc!.debtorCount, 2);
    const page1 = html.slice(
      html.indexOf('<section class="page fill'),
      html.indexOf('<section class="page companion-page'),
    );
    const page2 = html.slice(html.indexOf('<section class="page companion-page'));
    assert.doesNotMatch(page1, /class="words"/);
    assert.match(page2, /class="words"/);
    assert.equal((html.match(/<section class="page/g) ?? []).length, 2);
    assert.equal((html.match(/table class="body/g) ?? []).length, 1);
    const lolfBody = html.match(/table class="lolf3"[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/);
    assert.ok(lolfBody);
    assert.equal((lolfBody[1]!.match(/<tr>/g) ?? []).length, 3);
  });
});

describe('R6 شهادة أداء الخدمة', () => {
  it('compact imputation + article list from defaults (R1 chain incl. 13100)', () => {
    assert.equal(formatTresorImputationCompact(DEFAULT_TRESOR_META), '005019022013000000');
    const arts = formatTresorArticleCodesList(DEFAULT_TRESOR_META);
    assert.match(arts, /11110/);
    assert.match(arts, /12110/);
    assert.match(arts, /13100/);
    assert.doesNotMatch(arts, /13110/);
    assert.match(arts, /15110/);
    assert.match(
      formatTresorArticleCodesList(tresorMetaForWorkerKind(DEFAULT_TRESOR_META, 'contractuel')),
      /11210/,
    );
    assert.match(arts, /15130/);
  });

  it('A4 portrait; compact 3-row LOLF; CCP medium + law 07/23', () => {
    const doc = buildTresorChahadatAdaaDocument({
      year: 2026,
      month: 8,
      meta: DEFAULT_TRESOR_META,
      mandatNo: '071',
      mandatDate: '02/08/2026',
      channel: 'CCP',
      workerKind: 'titulaire',
      paymentMode_ar: 'حساب بريدي جاري (ح ب ج)',
      paymentMode_fr: 'CCP',
      employeesLabel_ar: 'المرسمين',
      employeesLabel_fr: 'Titulaires',
      bankLabel_ar: 'ح ب ج',
      bankLabel_fr: 'CCP',
    });
    assert.equal(doc.mandatNo, '071');
    assert.equal(doc.subject_ar, 'مرتب شهر أوت 2026');
    assert.match(doc.certifier_ar, /مدير المواصلات/);
    assert.match(doc.paymentMedium_ar, /\( CCP \)/);
    const html = buildTresorChahadatAdaaHtml(doc, 'ar');
    assert.match(html, /@page\s*\{\s*size:\s*A4 portrait/);
    assert.match(html, /شهادة أداء الخدمة/);
    assert.match(html, /class="hdr-compact"/);
    assert.doesNotMatch(html, /table class="mid2"/);
    assert.match(html, /07\/23/);
    assert.match(html, /11110/);
    assert.match(html, /الحوالة رقم 071/);
    assert.match(html, /القرص المضغوط/);
    assert.match(html, /إن مدير/);
    assert.match(html, /المعلومات المتواجدة/);
    assert.match(html, /وعلى مطابقة أداء الخدمة للإلتزام/);
    assert.match(html, /سلمت هذه الشهادة في ما يسمح به القانون/);
    assert.doesNotMatch(html, /يشهد السيد/);
    assert.match(html, /RÉPUBLIQUE ALGÉRIENNE DÉMOCRATIQUE ET POPULAIRE/);
    assert.match(
      html,
      /<th>[^<]*التصنيف حسب النشاط[^<]*<\/th>\s*<th>[^<]*الرمز[^<]*<\/th>\s*<th>[^<]*التسمية[^<]*<\/th>/,
    );
    assert.doesNotMatch(html, /class="print-hint"/);
    const lolfBody = html.match(/table class="lolf3"[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/);
    assert.ok(lolfBody);
    assert.equal((lolfBody[1]!.match(/<tr>/g) ?? []).length, 3);
  });

  it('contractuel chahadat uses 11210/12210 articles', () => {
    const doc = buildTresorChahadatAdaaDocument({
      year: 2026,
      month: 8,
      meta: tresorMetaForWorkerKind(DEFAULT_TRESOR_META, 'contractuel'),
      mandatNo: '085',
      mandatDate: '02/08/2026',
      channel: 'CCP',
      workerKind: 'contractuel',
      paymentMode_ar: 'حساب بريدي جاري (ح ب ج)',
      paymentMode_fr: 'CCP',
      employeesLabel_ar: 'المتعاقدين',
      employeesLabel_fr: 'Contractuels',
      bankLabel_ar: 'ح ب ج',
      bankLabel_fr: 'CCP',
    });
    assert.match(doc.articleCodes, /11210/);
    assert.match(doc.articleCodes, /12210/);
    assert.doesNotMatch(doc.articleCodes, /11110/);
    const html = buildTresorChahadatAdaaHtml(doc, 'ar');
    assert.match(html, /11210/);
    assert.match(html, /12210/);
  });

  it('BANKS medium phrase differs from CCP', () => {
    const banks = buildTresorChahadatAdaaDocument({
      year: 2026,
      month: 8,
      meta: DEFAULT_TRESOR_META,
      mandatNo: '072',
      mandatDate: '02/08/2026',
      channel: 'BANKS',
      workerKind: 'titulaire',
      paymentMode_ar: 'بنكي',
      paymentMode_fr: 'Bancaire',
      employeesLabel_ar: 'المرسمين',
      employeesLabel_fr: 'Titulaires',
      bankLabel_ar: 'BNA',
      bankLabel_fr: 'BNA',
    });
    assert.match(banks.paymentMedium_ar, /الحساب البنكي/);
    assert.doesNotMatch(banks.paymentMedium_ar, /ح ب ج/);
    const html = buildTresorChahadatAdaaHtml(banks, 'ar');
    assert.match(html, /الحساب البنكي/);
    assert.doesNotMatch(html, /القرص المضغوط/);
  });
});

describe('جدول الحوالات (7th group)', () => {
  it('one block per selected slice; R1 articles 11110/12110/13100/15110/15130', () => {
    const tit = fakeCalc({
      salairePrincipal: 8000,
      totalPrimes: 2400,
      primePoste: 900,
      af: 300,
      salaireUnique: 50,
      majoration: 20,
    });
    const cont = fakeCalc({
      salairePrincipal: 4000,
      totalPrimes: 800,
      primePoste: 0,
      af: 0,
      salaireUnique: 0,
      majoration: 0,
    });
    const doc = buildTresorHawalaTableDocument({
      year: 2026,
      month: 8,
      tableDate: '02/08/2026',
      slices: [
        {
          workerKind: 'titulaire',
          channel: 'CCP',
          mandatNo: '82',
          slips: [
            { calc: tit, paymentMethodCode: 'CCP', isContractuel: false },
            { calc: tit, paymentMethodCode: 'CCP', isContractuel: false },
          ],
        },
        {
          workerKind: 'contractuel',
          channel: 'CCP',
          mandatNo: '85',
          slips: [{ calc: cont, paymentMethodCode: 'CCP', isContractuel: true }],
        },
      ],
    });
    assert.ok(doc);
    assert.equal(doc!.rows.length, 2);
    assert.equal(doc!.rows[0]!.mandatNo, '082');
    assert.equal(doc!.rows[0]!.accountLabel_ar, 'الحساب الجاري البريدي');
    const titArts = doc!.rows[0]!.lines.map((l) => l.articleCode);
    assert.deepEqual(titArts, ['11110', '12110', '13100', '15110', '15130']);
    const contArts = doc!.rows[1]!.lines.map((l) => l.articleCode);
    assert.ok(contArts.includes('11210'));
    assert.ok(contArts.includes('12210'));
    assert.ok(contArts.includes('13100'));
    const salaryLine = doc!.rows[0]!.lines.find((l) => l.articleCode === '11110')!;
    assert.equal(salaryLine.amount, 16000);
    assert.equal(salaryLine.classCode, '11000');
    // العلاوات = (2400−900)×2 ; الزيادات = 900×2 ; عائلية = (300+20)×2
    assert.equal(doc!.rows[0]!.lines.find((l) => l.articleCode === '12110')!.amount, 3000);
    assert.equal(doc!.rows[0]!.lines.find((l) => l.articleCode === '13100')!.amount, 1800);
    assert.equal(doc!.rows[0]!.lines.find((l) => l.articleCode === '15110')!.amount, 640);
    assert.equal(doc!.rows[0]!.lines.find((l) => l.articleCode === '15130')!.amount, 100);
    assert.equal(articleClassCode('15130'), '15000');
    assert.equal(articleClassCode('13100'), '13000');
    assert.match(formatHawalaTableNo(DEFAULT_TRESOR_META), /^\d{18}$/);
    const html = buildTresorHawalaTableHtml(doc!, 'ar');
    assert.match(html, /جدول الحوالات/);
    assert.match(html, /الحساب الجاري البريدي/);
    assert.match(html, /11110/);
    assert.match(html, /11210/);
    assert.match(html, /@page\s*\{\s*size:\s*A4 landscape/);
    assert.match(html, /RÉPUBLIQUE ALGÉRIENNE DÉMOCRATIQUE ET POPULAIRE/);
    assert.match(
      html,
      /<th>[^<]*التصنيف حسب النشاط[^<]*<\/th>\s*<th>[^<]*الرمز[^<]*<\/th>\s*<th>[^<]*التسمية[^<]*<\/th>/,
    );
    assert.match(html, /محفظة البرامج/);
    assert.doesNotMatch(html, /class="print-hint"/);
  });

  it('hawala table: closed table per page, page header only on page 1', () => {
    const blocks = Array.from({ length: 8 }, (_, i) => ({ lines: 5, id: i }));
    const pages = paginateHawalaBlocks(blocks);
    assert.ok(pages.length >= 2);
    assert.equal(pages.flat().length, 8);
    for (const p of pages.slice(0, -1)) assert.ok(p.length > 0);
    // No hawala is ever split (blocks stay whole).
    assert.deepEqual(
      pages.flat().map((b) => b.id),
      blocks.map((b) => b.id),
    );

    const mk = (mandatNo: string) => ({
      workerKind: 'titulaire' as const,
      channel: 'CCP' as const,
      mandatNo,
      slips: [
        {
          calc: fakeCalc({
            salairePrincipal: 8000,
            totalPrimes: 2400,
            primePoste: 900,
            af: 300,
            salaireUnique: 50,
            majoration: 20,
          }),
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
      ],
    });
    const doc = buildTresorHawalaTableDocument({
      year: 2026,
      month: 8,
      tableDate: '02/08/2026',
      slices: Array.from({ length: 8 }, (_, i) => mk(String(80 + i))),
    });
    assert.ok(doc);
    const html = buildTresorHawalaTableHtml(doc!, 'ar');
    const sections = html.match(/<section class="page/g) ?? [];
    assert.ok(sections.length >= 2);
    assert.equal((html.match(/<header class="top">/g) ?? []).length, 1);
    assert.equal((html.match(/<footer class="foot">/g) ?? []).length, 1);
    assert.equal((html.match(/<table class="grid">/g) ?? []).length, sections.length);
    assert.equal((html.match(/<tr class="grand">/g) ?? []).length, 1);
  });

  it('omits empty slices so the table follows the checked groups only', () => {
    const doc = buildTresorHawalaTableDocument({
      year: 2026,
      month: 8,
      tableDate: '02/08/2026',
      slices: [
        {
          workerKind: 'titulaire',
          channel: 'TRESOR',
          mandatNo: '83',
          slips: [{ calc: fakeCalc({}), paymentMethodCode: 'ORDER', isContractuel: false }],
        },
        {
          workerKind: 'contractuel',
          channel: 'BANKS',
          mandatNo: '90',
          slips: [],
        },
      ],
    });
    assert.ok(doc);
    assert.equal(doc!.rows.length, 1);
    assert.equal(doc!.rows[0]!.accountLabel_ar, 'الخزينة العمومية');
    assert.equal(doc!.rows[0]!.mandatNo, '083');
  });
});

describe('حوالة 14100 (group 7 CNAS)', () => {
  it('one hawala for all types: 25% of taxable base, article 14100', () => {
    const tit = fakeCalc({ baseImposable: 10000 });
    const cont = fakeCalc({ baseImposable: 4000 });
    const doc = buildTresorCnas14100Document({
      year: 2026,
      month: 8,
      mandatNo: '76',
      mandatDate: '02/08/2026',
      slips: [
        { calc: tit, paymentMethodCode: 'CCP', isContractuel: false },
        { calc: tit, paymentMethodCode: 'CCP', isContractuel: false },
        { calc: cont, paymentMethodCode: 'CCP', isContractuel: true },
      ],
    });
    assert.ok(doc);
    assert.equal(doc!.mandatNo, '076');
    const expected = Math.round((10000 + 10000 + 4000) * CNAS_SS_EMPLOYER_RATE * 100) / 100;
    assert.equal(doc!.ssEmployer, expected);
    assert.equal(doc!.net, expected);
    assert.equal(doc!.budgetLines[0]!.imputation, '14100/14000');
    assert.equal(doc!.budgetLines[0]!.beneficiaryAccount, '4418100000');
    assert.match(doc!.subject_ar, /مرسمين/);
    assert.match(doc!.subject_ar, /متعاقدين/);
    const html = buildTresorCnas14100Html(doc!, 'ar');
    assert.match(html, /14100/);
    assert.match(html, /هيئة الضمان الاجتماعي/);
    assert.match(html, /تتوقف الحوالة بمبلغ قدره/);
    assert.doesNotMatch(html, />الآمر بالصرف\s*:/);
    assert.match(html, /المحاسب العمومي المختص/);
    assert.match(html, /تاريخ التسديد/);
    assert.match(html, /class="box2"/);
    assert.match(html, /RIP \/ BIP/);
    assert.match(html, /table class="lolf3"/);
    assert.doesNotMatch(html, /مبلغ صافي الإجمالي للدفع/);
    assert.doesNotMatch(html, /الإطار المخصص للمحاسب العمومي/);
  });
});

describe('سند الإيرادات 25% (group 7, all types)', () => {
  it('one sanad for all types: 25% only (no 9%)', () => {
    const tit = fakeCalc({ baseImposable: 10000 });
    const cont = fakeCalc({ baseImposable: 4000 });
    const doc = buildTresorCnas25SanadDocument({
      year: 2026,
      month: 8,
      mandatNo: '76',
      mandatDate: '02/08/2026',
      slips: [
        { calc: tit, paymentMethodCode: 'CCP', isContractuel: false },
        { calc: tit, paymentMethodCode: 'CCP', isContractuel: false },
        { calc: cont, paymentMethodCode: 'CCP', isContractuel: true },
      ],
    });
    assert.ok(doc);
    assert.equal(doc!.mandatNo, '076');
    assert.equal(doc!.headcount, 3);
    const expected = Math.round((10000 + 10000 + 4000) * CNAS_SS_EMPLOYER_RATE * 100) / 100;
    assert.equal(doc!.patronal, expected);
    assert.equal(doc!.total, expected);
    const html = buildTresorCnas25SanadHtml(doc!, 'ar');
    assert.match(html, /سند الإيرادات/);
    assert.match(html, /دفع مساهمة لهيئة الضمان الاجتماعي/);
    assert.match(html, /عدد الموظفين/);
    assert.match(html, /مساهمات صاحب العمل بنسبة 25٪/);
    assert.match(html, /المجموع/);
    assert.equal(doc!.total, doc!.patronal);
    assert.doesNotMatch(html, /مبلغ الضمان الاجتماعي/);
    assert.match(html, /يحدد هذا السند بمبلغ/);
    assert.doesNotMatch(html, /الأمر بالصرف/);
    // Shared Trésor form header (republic + LOLF), not the old first meta-table.
    assert.match(html, /hdr-text|hdr-compact/);
    assert.match(html, /lolf3/);
    assert.doesNotMatch(html, /class="meta-row"[^>]*\n[^<]*الفرع/);
    assert.match(html, /table class="mid2"/);
    assert.match(html, /table class="acc-meta"/);
    assert.match(html, /رقم الحساب/);
    assert.match(html, /رقم الورقة/);
    assert.doesNotMatch(html, /class="meta-row"/);
    assert.doesNotMatch(html, /الإقتطاع المبين في الحوالة رقم/);
    assert.doesNotMatch(html, /class="ded-line"/);
  });
});

describe('بيان مساهمة 25% (group 7, by salary hawala)', () => {
  it('one line per slice hawala; parent is 14100; 3-col table', () => {
    const tit = fakeCalc({ baseImposable: 10000 });
    const cont = fakeCalc({ baseImposable: 4000 });
    const doc = buildTresorCnas25BayanDocument({
      year: 2026,
      month: 8,
      parentHawalaNo: '76',
      mandatDate: '02/08/2026',
      slices: [
        {
          workerKind: 'titulaire',
          channel: 'CCP',
          mandatNo: '71',
          slips: [
            { calc: tit, paymentMethodCode: 'CCP', isContractuel: false },
            { calc: tit, paymentMethodCode: 'CCP', isContractuel: false },
          ],
        },
        {
          workerKind: 'contractuel',
          channel: 'CCP',
          mandatNo: '74',
          slips: [{ calc: cont, paymentMethodCode: 'CCP', isContractuel: true }],
        },
      ],
    });
    assert.ok(doc);
    assert.equal(doc!.parentHawalaNo, '076');
    assert.equal(doc!.lines.length, 2);
    assert.equal(doc!.lines[0]!.hawalaNo, '071');
    assert.equal(doc!.lines[1]!.hawalaNo, '074');
    assert.equal(doc!.lines[0]!.patronal, Math.round(20000 * 0.25 * 100) / 100);
    assert.equal(doc!.lines[1]!.patronal, Math.round(4000 * 0.25 * 100) / 100);
    const html = buildTresorCnas25BayanHtml(doc!, 'ar');
    assert.match(html, /بيان مساهمة/);
    assert.match(html, /حساب الدفع/);
    assert.match(html, /071/);
    assert.match(html, /ح ب ج/);
    assert.doesNotMatch(html, /الأجر الخاضع/);
    assert.doesNotMatch(html, />الآمر بالصرف\s*:/);
    assert.match(html, /المحاسب العمومي المختص/);
  });
});
