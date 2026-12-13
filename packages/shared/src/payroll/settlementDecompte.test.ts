/**
 * Settlement Décomptes helpers — not تفصيل الحساب.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  normalizeSettlementAmounts,
  parseSettlementMoisAnnee,
  settlementMoisAnnee,
  suggestSettlementNet,
} from './settlementDecompte';
import {
  buildSettlementListDocuments,
  SETTLEMENT_LIST_AR,
} from './settlementList';
import { buildSettlementListHtml } from './settlementListHtml';
import {
  buildSettlementDecompteAsciiFile,
  buildSettlementDecompteExportFile,
  formatAmountCents13,
  padName27,
} from './bankAsciiExport';
import { buildMandatDecDocuments } from './mandat';
import { MANDAT_AR } from './mandatFr3';
import { buildMandatHtml } from './mandatHtml';
import { buildSettlementSsDocuments, SETTLEMENT_SS_AR } from './settlementSs';
import { buildSettlementSsHtml } from './settlementSsHtml';
import { buildSettlementIrgDocuments, SETTLEMENT_IRG_AR } from './settlementIrg';
import { buildSettlementIrgHtml } from './settlementIrgHtml';
import { buildSettlementAffSDocuments, SETTLEMENT_AFFS_AR } from './settlementAffS';
import { buildSettlementAffSHtml } from './settlementAffSHtml';
import {
  affSChequeMandatOffset,
  buildSettlementAffSChequeDocuments,
  SETTLEMENT_AFFS_CHEQUE_AR,
} from './settlementAffSCheque';
import { buildSettlementAffSChequeHtml } from './settlementAffSChequeHtml';
import {
  buildSettlementAffSBancaireDocuments,
  SETTLEMENT_AFFS_BANCAIRE_AR,
} from './settlementAffSBancaire';
import { buildSettlementAffSBancaireHtml } from './settlementAffSBancaireHtml';
import {
  buildSettlement0711NvDocuments,
  buildSettlement0711NvvDocuments,
  SETTLEMENT_0711_AR,
} from './settlement0711';
import { buildSettlement0711Html } from './settlement0711Html';
import { CNAS_SS_EMPLOYER_RATE } from './cnasFr3';

describe('settlementDecompte helpers', () => {
  it('mois_annee MMYYYY round-trip', () => {
    assert.equal(settlementMoisAnnee(2026, 7), '072026');
    assert.deepEqual(parseSettlementMoisAnnee('072026'), { year: 2026, month: 7 });
    assert.deepEqual(parseSettlementMoisAnnee('72026'), { year: 2026, month: 7 });
    assert.deepEqual(parseSettlementMoisAnnee('92026'), { year: 2026, month: 9 });
    assert.equal(parseSettlementMoisAnnee('bad'), null);
  });

  it('suggestSettlementNet is montant minus deductions', () => {
    assert.equal(
      suggestSettlementNet({ montant: 1000, irg: 100, ss: 90, ifr: 10 }),
      800,
    );
    assert.equal(
      suggestSettlementNet({ montant: 50, irg: 100, ss: 0, ifr: 0 }),
      0,
    );
  });

  it('normalizeSettlementAmounts rounds cents', () => {
    const n = normalizeSettlementAmounts({ base: 1.006, net: 2.994 });
    assert.equal(n.base, 1.01);
    assert.equal(n.net, 2.99);
  });
});

describe('settlement Décomptes ASCII', () => {
  it('DEC filename + CCP pad-12', () => {
    const result = buildSettlementDecompteAsciiFile({
      channel: 'CCP',
      year: 2026,
      month: 5,
      bordereau: '10',
      rows: [{ account: '1403597093', net: 1000, fullName: 'TEST NOM' }],
    });
    assert.equal(result.filename, '107413_10_2026_DEC.txt');
    assert.ok(result.lines[0]!.includes('052026'));
    assert.equal(
      result.lines[1],
      `*001403597093${formatAmountCents13(1000)}${padName27('TEST NOM')}1`,
    );
  });

  it('TRESOR pad-20 + excel switch', () => {
    const txt = buildSettlementDecompteExportFile({
      channel: 'TRESOR',
      year: 2026,
      month: 3,
      bordereau: '44',
      format: 'txt',
      rows: [{ account: '00813001313000022479', net: 500, fullName: 'A' }],
    });
    assert.equal(txt.lines[1]!.length, 62);
    const xls = buildSettlementDecompteExportFile({
      channel: 'BANKS',
      year: 2026,
      month: 3,
      bordereau: '1',
      format: 'excel',
      rows: [{ account: '12345678901234567890', net: 100, fullName: 'B' }],
    });
    assert.ok(xls.filename.endsWith('_DEC.xls') || xls.filename.includes('DEC'));
    assert.ok(xls.text.includes('Worksheet') || xls.text.includes('ss:'));
  });
});

describe('settlement Décomptes prints', () => {
  it('list splits by channel and HTML includes titles', () => {
    const docs = buildSettlementListDocuments({
      year: 2026,
      month: 7,
      slips: [
        {
          matricule: '001',
          fullName: 'أحمد',
          account: '123',
          base: 100,
          montant: 1000,
          irg: 50,
          ss: 90,
          ifr: 10,
          net: 850,
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
        {
          matricule: '002',
          fullName: 'B',
          account: '456',
          base: 50,
          montant: 500,
          irg: 20,
          ss: 40,
          ifr: 0,
          net: 440,
          paymentMethodCode: 'BEA',
          isContractuel: true,
        },
        {
          matricule: '003',
          fullName: 'zero',
          net: 0,
          base: 0,
          montant: 0,
          irg: 0,
          ss: 0,
          ifr: 0,
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
      ],
    });
    assert.equal(docs.length, 2);
    assert.ok(docs.some((d) => d.channel === 'CCP'));
    assert.ok(docs.some((d) => d.channel === 'BANKS'));
    const html = buildSettlementListHtml(docs, 'ar');
    assert.ok(html.includes(SETTLEMENT_LIST_AR.title));
    assert.ok(html.includes('850'));
  });

  it('mandat DEC uses salaryDec refs', () => {
    const docs = buildMandatDecDocuments({
      year: 2026,
      month: 4,
      slips: [
        {
          net: 800,
          ss: 90,
          brut: 1000,
          irg: 50,
          paymentMethodCode: 'CCP',
          bankLabel_ar: 'ح ب ج',
          isContractuel: false,
        },
      ],
    });
    assert.equal(docs.length, 1);
    assert.equal(docs[0]!.variant, 'dec');
    assert.equal(docs[0]!.legacyFr3, 'QReport0411_Decomptes');
    const html = buildMandatHtml(docs, 'ar');
    assert.ok(html.includes(MANDAT_AR.title));
    assert.ok(html.includes(MANDAT_AR.salaryDec));
    assert.ok(html.includes('4/2026'));
  });

  it('SS recap aggregates ss + patronal by channel', () => {
    const docs = buildSettlementSsDocuments({
      year: 2026,
      month: 5,
      slips: [
        { ss: 90, montant: 1000, paymentMethodCode: 'CCP', isContractuel: false },
        { ss: 40, montant: 500, paymentMethodCode: 'BEA', isContractuel: true },
      ],
    });
    assert.equal(docs.length, 2);
    const ccp = docs.find((d) => d.channel === 'CCP')!;
    assert.equal(ccp.ss, 90);
    assert.equal(ccp.patronal, Math.round(1000 * CNAS_SS_EMPLOYER_RATE * 100) / 100);
    assert.equal(ccp.legacyFr3, 'QReport0741NV');
    const html = buildSettlementSsHtml(docs, 'ar');
    assert.ok(html.includes(SETTLEMENT_SS_AR.title));
  });

  it('IRG recap splits channel × tit/cont', () => {
    const docs = buildSettlementIrgDocuments({
      year: 2026,
      month: 5,
      slips: [
        { irg: 50, paymentMethodCode: 'CCP', isContractuel: false },
        { irg: 20, paymentMethodCode: 'CCP', isContractuel: true },
        { irg: 10, paymentMethodCode: 'TRESOR', isContractuel: false },
      ],
    });
    assert.equal(docs.length, 3);
    assert.ok(docs.every((d) => d.legacyFr3 === 'QRIRG_Decomptes'));
    const html = buildSettlementIrgHtml(docs, 'ar');
    assert.ok(html.includes(SETTLEMENT_IRG_AR.title));
  });

  it('Aff.S virement list by channel', () => {
    const docs = buildSettlementAffSDocuments({
      year: 2026,
      month: 5,
      slips: [
        {
          matricule: '001',
          fullName: 'A',
          account: '123',
          net: 850,
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
        {
          matricule: '002',
          fullName: 'B',
          account: '456',
          net: 440,
          paymentMethodCode: 'BEA',
          isContractuel: true,
        },
      ],
    });
    assert.equal(docs.length, 2);
    assert.equal(docs[0]!.legacyFr3, 'qreport083NVVV');
    const html = buildSettlementAffSHtml(docs, 'ar');
    assert.ok(html.includes(SETTLEMENT_AFFS_AR.title));
    assert.ok(html.includes('850'));
  });

  it('Aff.S cheque splits channel × tit/cont with bordereau offsets', () => {
    assert.equal(affSChequeMandatOffset('CCP', false), 0);
    assert.equal(affSChequeMandatOffset('BANKS', true), 4);
    const docs = buildSettlementAffSChequeDocuments({
      year: 2026,
      month: 5,
      bordereau: '000010',
      chequeObject: 'Aff.S chèque',
      slips: [
        {
          matricule: '001',
          fullName: 'A',
          account: '123',
          net: 850,
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
        {
          matricule: '002',
          fullName: 'B',
          account: '456',
          net: 440,
          paymentMethodCode: 'BEA',
          isContractuel: true,
        },
      ],
    });
    assert.equal(docs.length, 2);
    assert.ok(docs.every((d) => d.legacyFr3 === 'qreport083NVV'));
    const ccp = docs.find((d) => d.channel === 'CCP')!;
    assert.equal(ccp.bordereau, '000010');
    assert.equal(ccp.chequeObject, 'Aff.S chèque');
    const banksCont = docs.find((d) => d.channel === 'BANKS' && d.isContractuel)!;
    assert.equal(banksCont.bordereau, '000014');
    const html = buildSettlementAffSChequeHtml(docs, 'ar');
    assert.ok(html.includes(SETTLEMENT_AFFS_CHEQUE_AR.title));
  });

  it('Bancaire Aff.S 2 one avis per worker', () => {
    const docs = buildSettlementAffSBancaireDocuments({
      year: 2026,
      month: 5,
      bordereau: '000010',
      slips: [
        {
          matricule: '001',
          lastName: 'Ali',
          firstName: 'Mohamed',
          fullName: 'Ali Mohamed',
          account: '123',
          gradeLabel: 'Attaché',
          cnasNumber: 'CNAS1',
          net: 900,
          paymentMethodCode: 'CCP',
          isContractuel: false,
        },
        {
          matricule: '002',
          lastName: 'Ben',
          firstName: 'Sara',
          fullName: 'Ben Sara',
          account: '456',
          gradeLabel: 'Agent',
          cnasNumber: 'CNAS2',
          net: 0,
          paymentMethodCode: 'BEA',
          isContractuel: true,
        },
      ],
    });
    assert.equal(docs.length, 1);
    assert.equal(docs[0]!.legacyFr3, 'QReport085NVVVV');
    assert.equal(docs[0]!.bordereau, '000010');
    const html = buildSettlementAffSBancaireHtml(docs, 'ar');
    assert.ok(html.includes(SETTLEMENT_AFFS_BANCAIRE_AR.title));
    assert.ok(html.includes('CNAS1'));
  });

  it('0711NV channel×scope and 0711NVV titulaires BANKS∪TRESOR+CCP', () => {
    const slips = [
      {
        base: 100,
        montant: 200,
        irg: 10,
        ss: 20,
        ifr: 30,
        net: 140,
        paymentMethodCode: 'CCP',
        isContractuel: false,
      },
      {
        base: 50,
        montant: 80,
        irg: 5,
        ss: 8,
        ifr: 12,
        net: 55,
        paymentMethodCode: 'BEA',
        isContractuel: true,
      },
      {
        base: 40,
        montant: 60,
        irg: 4,
        ss: 6,
        ifr: 9,
        net: 41,
        paymentMethodCode: 'TRESOR',
        isContractuel: false,
      },
    ];
    const nv = buildSettlement0711NvDocuments({
      year: 2026,
      month: 5,
      bordereau: '000010',
      ifrMotif: 'ifr',
      slips,
    });
    assert.ok(nv.length >= 3);
    assert.ok(nv.every((d) => d.legacyFr3 === 'QReport0711NV'));
    assert.ok(nv.some((d) => d.channel === 'BANKS' && d.isContractuel));
    const nvv = buildSettlement0711NvvDocuments({
      year: 2026,
      month: 5,
      bordereau: '000010',
      slips,
    });
    assert.equal(nvv.length, 2);
    assert.ok(nvv.every((d) => d.legacyFr3 === 'qreport0711NVV'));
    assert.ok(nvv.every((d) => !d.isContractuel));
    assert.ok(nvv.some((d) => d.channel === 'BANKS_TRESOR'));
    assert.ok(nvv.some((d) => d.channel === 'CCP'));
    const html = buildSettlement0711Html(nv, 'ar');
    assert.ok(html.includes(SETTLEMENT_0711_AR.titleNv));
    assert.ok(html.includes(SETTLEMENT_0711_AR.motifIfr));
  });
});
