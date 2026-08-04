/**
 * EM unit tests — matrice initiale / complémentaire / fiche engagement.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildFicheEngagement,
  buildMatriceComplementaire,
  buildMatriceInitiale,
  type MatrixSlipInput,
} from './etatsMatrices';
import { buildEtatsMatricesHtml, buildFicheEngagementHtml } from './etatsMatricesHtml';

function slip(partial: Partial<MatrixSlipInput> & { employeeId: string }): MatrixSlipInput {
  return {
    matricule: partial.matricule ?? partial.employeeId,
    fullName: partial.fullName ?? 'عامل',
    gradeLabel: partial.gradeLabel ?? 'ملحق',
    familyStatus: partial.familyStatus ?? 'متزوج',
    childrenCount: partial.childrenCount ?? 1,
    isContractuel: partial.isContractuel ?? false,
    salairePrincipal: partial.salairePrincipal ?? 10000,
    totalPrimes: partial.totalPrimes ?? 1000,
    baseImposable: partial.baseImposable ?? 11000,
    ss: partial.ss ?? 990,
    irg: partial.irg ?? 400,
    net: partial.net ?? 9000,
    ...partial,
  };
}

describe('etatsMatrices', () => {
  it('initiale lists all and totals', () => {
    const doc = buildMatriceInitiale({
      year: 2026,
      month: 7,
      slips: [slip({ employeeId: 'a' }), slip({ employeeId: 'b', net: 8000 })],
      programCodes: '005/019/2013/02/000',
    });
    assert.ok(doc);
    assert.equal(doc!.kind, 'initiale');
    assert.equal(doc!.headcount, 2);
    assert.equal(doc!.totalNet, 17000);
    assert.equal(doc!.programCodes, '005/019/2013/02/000');
    assert.match(buildEtatsMatricesHtml(doc!, 'ar'), /المصفوفة/);
    assert.match(buildEtatsMatricesHtml(doc!, 'ar'), /005\/019/);
  });

  it('complementaire detects entree sortie regularisation', () => {
    const prior = [
      slip({ employeeId: 'keep', net: 9000 }),
      slip({ employeeId: 'gone', fullName: 'خارج' }),
    ];
    const current = [
      slip({ employeeId: 'keep', net: 9500 }),
      slip({ employeeId: 'new', fullName: 'جديد' }),
    ];
    const doc = buildMatriceComplementaire({
      year: 2026,
      month: 7,
      priorYear: 2026,
      priorMonth: 6,
      prior,
      current,
    });
    assert.ok(doc);
    const kinds = doc!.rows.map((r) => r.changeKind).sort();
    assert.deepEqual(kinds, ['entree', 'regularisation', 'sortie']);
  });

  it('complementaire null when identical', () => {
    const slips = [slip({ employeeId: 'a' })];
    assert.equal(
      buildMatriceComplementaire({
        year: 2026,
        month: 7,
        priorYear: 2026,
        priorMonth: 6,
        prior: slips,
        current: slips,
      }),
      null,
    );
  });

  it('fiche engagement from totals', () => {
    const f = buildFicheEngagement({
      year: 2026,
      month: 7,
      headcount: 2,
      totalSp: 20000,
      totalPrimes: 2000,
      totalBase: 22000,
      totalSs: 1980,
      totalIrg: 800,
      totalNet: 18000,
      chapitre: '31',
      article: '11210',
    });
    assert.ok(f);
    assert.equal(f!.chapitre, '31');
    assert.equal(f!.articleSalaryCode, '11210');
    assert.match(buildFicheEngagementHtml(f!, 'fr'), /11210/);
    assert.match(buildFicheEngagementHtml(f!, 'fr'), /engagement/i);
  });
});
