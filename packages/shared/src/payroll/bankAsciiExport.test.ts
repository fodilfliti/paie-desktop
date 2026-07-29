/**
 * Golden tests for CCP/Trésor ASCII — fixtures from Paie_old W13_*_TXT.txt.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildBankAsciiFile,
  buildBankExcelFile,
  buildBankExportFile,
  buildDetailLine,
  buildHeaderLine,
  buildPriAsciiFile,
  buildPriExportFile,
  formatAmountCents13,
  matchesBankAsciiChannel,
  moisAnnee,
  padAccount12,
  padAccount20,
  padBordereau6,
  padName27,
  priQuarterEndMonth,
} from './bankAsciiExport';

describe('bankAsciiExport helpers', () => {
  it('formatAmountCents13 matches Delphi drop-decimal', () => {
    assert.equal(formatAmountCents13(32153.73), '0000003215373');
    assert.equal(formatAmountCents13(96567.96), '0000009656796');
    assert.equal(formatAmountCents13(31411.51), '0000003141151');
  });

  it('padAccount20 zero-left-pads', () => {
    assert.equal(padAccount20('1403597093'), '00000000001403597093');
    assert.equal(padAccount20('00799999001403597093'), '00799999001403597093');
    assert.equal(padAccount20('1 403 597 093').length, 20);
  });

  it('padName27 truncates and pads', () => {
    assert.equal(padName27('ABBASE KAMEL  EDDINE').length, 27);
    assert.equal(padName27('BENAHMIDI OMAR'), 'BENAHMIDI OMAR             ');
  });

  it('moisAnnee and bordereau', () => {
    assert.equal(moisAnnee(2026, 5), '052026');
    assert.equal(padBordereau6('46'), '000046');
    assert.equal(padBordereau6('000044'), '000044');
  });

  it('matchesBankAsciiChannel uses shared channels', () => {
    assert.equal(matchesBankAsciiChannel('CCP', 'CCP'), true);
    assert.equal(matchesBankAsciiChannel('ORDER', 'CCP'), false);
    assert.equal(matchesBankAsciiChannel('TRESOR', 'TRESOR'), true);
    assert.equal(matchesBankAsciiChannel('ORDER', 'TRESOR'), true);
    assert.equal(matchesBankAsciiChannel('BEA', 'TRESOR'), false);
    assert.equal(matchesBankAsciiChannel('BEA', 'BANKS'), true);
    assert.equal(matchesBankAsciiChannel('CCP', 'BANKS'), false);
  });
});

describe('bankAsciiExport W13 CCP golden', () => {
  // From Paie_old/W13_CCP_TXT.txt
  const header =
    '*0079999900003000123900000096567960000003052026107413000000460';
  const d1 =
    '*007999990014035970930000003215373ABBASE KAMEL  EDDINE       1';
  const d2 =
    '*007999990012997482140000003144525BENAHMIDI OMAR             1';

  it('header line length 62', () => {
    assert.equal(header.length, 62);
    const built = buildHeaderLine({
      debitAccount: '00799999000030001239',
      totalNet: 96567.96,
      count: 3,
      year: 2026,
      month: 5,
      ordonnateurCode: '107413',
      bordereau: '000046',
    });
    assert.equal(built.length, 62);
    assert.equal(built, header);
  });

  it('detail lines match sample', () => {
    assert.equal(
      buildDetailLine({
        account: '00799999001403597093',
        net: 32153.73,
        fullName: 'ABBASE KAMEL  EDDINE',
      }),
      d1,
    );
    assert.equal(
      buildDetailLine({
        account: '00799999001299748214',
        net: 31445.25,
        fullName: 'BENAHMIDI OMAR',
      }),
      d2,
    );
    assert.equal(d1.length, 62);
    assert.equal(d2.length, 62);
  });

  it('buildBankAsciiFile CCP', () => {
    const result = buildBankAsciiFile({
      channel: 'CCP',
      year: 2026,
      month: 5,
      bordereau: '46',
      rows: [
        { account: '00799999001403597093', net: 32153.73, fullName: 'ABBASE KAMEL  EDDINE' },
        { account: '00799999001299748214', net: 31445.25, fullName: 'BENAHMIDI OMAR' },
        { account: '00799999001667660678', net: 32968.98, fullName: 'KHALDI YASSINE' },
      ],
    });
    assert.equal(result.included, 3);
    assert.equal(result.skipped, 0);
    assert.equal(result.lines[0], header);
    assert.equal(result.filename, '107413_46_2026.txt');
    assert.ok(result.text.includes('\r\n'));
  });
});

describe('bankAsciiExport W13 TRESOR golden', () => {
  const header =
    '*0081300168111130010400000073636280000002052026107413000000440';
  const d1 =
    '*008130013130000224790000003141151BAKHTI SAMIRA              1';

  it('header and detail', () => {
    assert.equal(header.length, 62);
    assert.equal(
      buildHeaderLine({
        debitAccount: '00813001681111300104',
        totalNet: 73636.28,
        count: 2,
        year: 2026,
        month: 5,
        ordonnateurCode: '107413',
        bordereau: '000044',
      }),
      header,
    );
    assert.equal(
      buildDetailLine({
        account: '00813001313000022479',
        net: 31411.51,
        fullName: 'BAKHTI SAMIRA',
      }),
      d1,
    );
  });

  it('skips empty account and non-positive net', () => {
    const result = buildBankAsciiFile({
      channel: 'TRESOR',
      year: 2026,
      month: 5,
      bordereau: '44',
      rows: [
        { account: '', net: 100, fullName: 'X' },
        { account: '00813001313000022479', net: 0, fullName: 'Y' },
        { account: '00813001313000022479', net: 31411.51, fullName: 'BAKHTI SAMIRA' },
      ],
    });
    assert.equal(result.included, 1);
    assert.equal(result.skipped, 2);
    assert.equal(result.lines.length, 2);
  });
});

describe('bankAsciiExport PRI (rendement)', () => {
  it('quarter end month and filename PRI tag', () => {
    assert.equal(priQuarterEndMonth(1), 3);
    assert.equal(priQuarterEndMonth(2), 6);
    assert.equal(priQuarterEndMonth(4), 12);
  });

  it('PRI CCP uses 12-pad account (Button10 quirk)', () => {
    assert.equal(padAccount12('1403597093'), '001403597093');
    const result = buildPriAsciiFile({
      channel: 'CCP',
      year: 2026,
      quarter: 2,
      bordereau: '10',
      rows: [
        { account: '1403597093', net: 5000.5, fullName: 'TEST NOM' },
        { account: '', net: 100, fullName: 'SKIP' },
      ],
    });
    assert.equal(result.included, 1);
    assert.equal(result.filename, '107413_10_2026_PRI.txt');
    assert.ok(result.lines[0]!.includes('062026')); // Q2 → month 06
    assert.equal(result.lines[1], `*001403597093${formatAmountCents13(5000.5)}${padName27('TEST NOM')}1`);
  });

  it('PRI TRESOR/BANKS use 20-pad like monthly', () => {
    const tresor = buildPriAsciiFile({
      channel: 'TRESOR',
      year: 2026,
      quarter: 1,
      bordereau: '44',
      rows: [{ account: '00813001313000022479', net: 31411.51, fullName: 'BAKHTI SAMIRA' }],
    });
    assert.equal(tresor.lines[1]!.length, 62);
    assert.ok(tresor.lines[0]!.startsWith('*00813001681111300104'));
    assert.ok(tresor.lines[0]!.includes('032026'));

    const banks = buildPriAsciiFile({
      channel: 'BANKS',
      year: 2026,
      quarter: 3,
      bordereau: '1',
      rows: [{ account: '12345678901234567890', net: 100, fullName: 'BANK USER' }],
    });
    assert.equal(banks.lines[1]!.length, 62);
    assert.ok(banks.lines[0]!.includes('092026'));
  });
});

describe('bankAsciiExport Excel review', () => {
  it('buildBankExcelFile produces .xls SpreadsheetML with same row filter', () => {
    const result = buildBankExcelFile({
      channel: 'CCP',
      year: 2026,
      month: 5,
      bordereau: '46',
      rows: [
        { account: '00799999001403597093', net: 32153.73, fullName: 'ABBASE KAMEL' },
        { account: '', net: 100, fullName: 'SKIP' },
      ],
    });
    assert.equal(result.included, 1);
    assert.equal(result.skipped, 1);
    assert.equal(result.filename, '107413_46_2026.xls');
    assert.ok(result.text.includes('Excel.Sheet'));
    assert.ok(result.text.includes('00799999001403597093'));
    assert.ok(result.text.includes('32153.73'));
  });

  it('buildBankExportFile / buildPriExportFile switch format', () => {
    const rows = [
      { account: '00799999001403597093', net: 100, fullName: 'A' },
    ];
    const txt = buildBankExportFile({
      channel: 'CCP',
      year: 2026,
      month: 5,
      bordereau: '1',
      rows,
      format: 'txt',
    });
    const xls = buildBankExportFile({
      channel: 'CCP',
      year: 2026,
      month: 5,
      bordereau: '1',
      rows,
      format: 'excel',
    });
    assert.equal(txt.filename.endsWith('.txt'), true);
    assert.equal(xls.filename.endsWith('.xls'), true);

    const priXls = buildPriExportFile({
      channel: 'CCP',
      year: 2026,
      quarter: 2,
      bordereau: '10',
      rows,
      format: 'excel',
    });
    assert.equal(priXls.filename, '107413_10_2026_PRI.xls');
  });
});
