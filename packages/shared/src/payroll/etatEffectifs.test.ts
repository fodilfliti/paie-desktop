/**
 * EFF unit tests — état des effectifs by grade.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildEtatEffectifs } from './etatEffectifs';
import { buildEtatEffectifsHtml } from './etatEffectifsHtml';

describe('etatEffectifs', () => {
  it('groups by grade × tit/cont', () => {
    const doc = buildEtatEffectifs({
      year: 2026,
      month: 7,
      programCodes: '005/019/2013/02/000',
      chapitre: '31',
      people: [
        { gradeLabel: 'ملحق', isContractuel: false },
        { gradeLabel: 'ملحق', isContractuel: false },
        { gradeLabel: 'ملحق', isContractuel: true },
        { gradeLabel: 'مهندس', isContractuel: false },
      ],
    });
    assert.ok(doc);
    assert.equal(doc!.totalAll, 4);
    assert.equal(doc!.totalTitulaire, 3);
    assert.equal(doc!.totalContractuel, 1);
    const m = doc!.rows.find((r) => r.gradeLabel === 'ملحق')!;
    assert.equal(m.titulaire, 2);
    assert.equal(m.contractuel, 1);
    assert.match(buildEtatEffectifsHtml(doc!, 'fr'), /effectifs/i);
    assert.match(buildEtatEffectifsHtml(doc!, 'fr'), /005\/019/);
  });

  it('null when empty', () => {
    assert.equal(buildEtatEffectifs({ year: 2026, month: 7, people: [] }), null);
  });
});
