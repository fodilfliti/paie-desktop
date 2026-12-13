import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCareerPosteSyncOps,
  latestIcrByMatricule,
  resolvePostePoints,
} from './healCareerPoste.ts';

describe('healCareerPoste', () => {
  it('picks ICR from calendar-latest month (not MMAAAA string sort)', () => {
    const map = latestIcrByMatricule([
      { MATRICULE: '031336', MOIS_ANNEE: '122025', ICR: 999 },
      { MATRICULE: '031336', MOIS_ANNEE: '112026', ICR: 0 },
    ]);
    assert.equal(map.get('031336'), 0);
  });

  it('resolves poste from latest ICR, else CD_FONCTION, else null', () => {
    assert.equal(resolvePostePoints({ latestIcrDa: 12825, cdFonction: '000' }), 285);
    assert.equal(resolvePostePoints({ latestIcrDa: 0, cdFonction: '001' }), 285);
    assert.equal(resolvePostePoints({ latestIcrDa: 0, cdFonction: '000' }), null);
    assert.equal(resolvePostePoints({ latestIcrDa: 3412.81, cdFonction: '000' }), 76);
  });

  it('builds clear UPDATE when no current poste', () => {
    const ops = buildCareerPosteSyncOps(
      [{ MATRICULE: '031336', CD_FONCTION: '000' }],
      [
        { MATRICULE: '031336', MOIS_ANNEE: '042012', ICR: 3412.81 },
        { MATRICULE: '031336', MOIS_ANNEE: '112026', ICR: 0 },
      ],
      (mat) => (mat === '031336' ? 'emp-336' : null),
      '2026-03-08T00:00:00.000Z',
    );
    assert.equal(ops.length, 1);
    assert.match(ops[0]!.sql, /poste_superieur_index=NULL/);
    assert.match(ops[0]!.sql, /emp-336/);
  });

  it('keeps real chef service from latest ICR', () => {
    const ops = buildCareerPosteSyncOps(
      [{ MATRICULE: '031330', CD_FONCTION: '001' }],
      [{ MATRICULE: '031330', MOIS_ANNEE: '112026', ICR: 12825 }],
      () => 'emp-330',
      'now',
    );
    assert.match(ops[0]!.sql, /poste_superieur_index=285/);
  });
});
