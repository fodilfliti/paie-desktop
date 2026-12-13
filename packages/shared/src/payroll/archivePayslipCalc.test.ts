import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPayslipCalcFromArchiveLines,
  isArchivedParadoxPayslip,
} from './archivePayslipCalc';

/** Brahim 031330 — 08/2026 historique_paie (paper). */
const BRAHIM_082026 = [
  { code: 'BASE', amount: 41085 },
  { code: 'IEP', amount: 12330 },
  { code: 'ICR', amount: 12825 },
  { code: 'NUISANCE', amount: 5341.5 },
  { code: 'SUJESTION', amount: 1500 },
  { code: 'AUTRES_IND', amount: 21366 },
  { code: 'AF', amount: 300 },
  { code: 'GROSS', amount: 94747.5 },
  { code: 'TAXABLE', amount: 94447.5 },
  { code: 'CNAS', amount: 8500.28 },
  { code: 'IRG', amount: 15682 },
  { code: 'OEUVRE', amount: 25000 },
  { code: 'NET', amount: 45565.22 },
];

describe('archivePayslipCalc', () => {
  it('detects Paradox archive vs engine lines', () => {
    assert.equal(isArchivedParadoxPayslip(BRAHIM_082026), true);
    assert.equal(isArchivedParadoxPayslip([{ code: 'SB', amount: 1 }]), false);
  });

  it('matches paper net and gross for Brahim 08/2026', () => {
    const calc = buildPayslipCalcFromArchiveLines(BRAHIM_082026, {
      oeuvreSocial: 25000,
    });
    assert.ok(calc);
    assert.equal(calc!.net, 45565.22);
    assert.equal(calc!.baseImposable, 94447.5);
    assert.equal(calc!.baseImposable + calc!.af, 94747.5);
    assert.equal(calc!.ss, 8500.28);
    assert.equal(calc!.irg, 15682);
    assert.equal(calc!.oeuvreSocial, 25000);
  });

  it('keeps archived NET=0 (does not invent net from ICR leftovers)', () => {
    const calc = buildPayslipCalcFromArchiveLines([
      { code: 'BASE', amount: 0 },
      { code: 'IEP', amount: 0 },
      { code: 'ICR', amount: 10575 },
      { code: 'GROSS', amount: 0 },
      { code: 'NET', amount: 0 },
    ]);
    assert.ok(calc);
    assert.equal(calc!.net, 0);
  });
});
