import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isActiveForPayroll,
  isKnownInactiveCareer,
  matchesWorkforceFilter,
  normalizeCareerState,
} from '../personnel/careerState';
import {
  careerStateFromPersonnel,
  maritalFromPersonnel,
  statusCodeFromPersonnel,
} from './mapEmployee';
import { buildCareerSeparationEvents } from './mapCareerEvents';
import { repairMisimportedCareerRow } from './repairCareerImport';
import { employmentTypeFromFiliere } from './sql';

describe('career import mapping', () => {
  it('maps type_etat to career_state and filiere to employment_type', () => {
    const row = {
      id: 1,
      type_etat: 'retraité',
      etat: '0',
      filiere: 'administratif',
      statut_emp: 'marié',
    };
    assert.equal(careerStateFromPersonnel(row), 'retraité');
    assert.equal(employmentTypeFromFiliere(row.filiere), 'titulaire');
    assert.equal(statusCodeFromPersonnel(row, 'retraité'), '0');
    assert.equal(maritalFromPersonnel(row), 'marié');
  });

  it('maps contractuel filiere to employment_type contractuel', () => {
    assert.equal(employmentTypeFromFiliere('متعاقدون'), 'contractuel');
    assert.equal(employmentTypeFromFiliere('technique'), 'titulaire');
  });

  it('does not store career tokens as marital_status', () => {
    const row = {
      id: 2,
      type_etat: '',
      etat: '0',
      filiere: 'admin',
      statut_emp: 'démissioné',
    };
    assert.equal(careerStateFromPersonnel(row), 'démissioné');
    assert.equal(maritalFromPersonnel(row), null);
    assert.ok(isKnownInactiveCareer('démission'));
  });

  it('keeps active employé with status from etat', () => {
    const row = { id: 3, type_etat: 'employé', etat: '1', filiere: 'tech', statut_emp: 'célibataire' };
    assert.equal(careerStateFromPersonnel(row), 'employé');
    assert.equal(statusCodeFromPersonnel(row, 'employé'), '1');
    assert.equal(maritalFromPersonnel(row), 'célibataire');
  });
});

describe('isActiveForPayroll', () => {
  it('includes status 1 employé', () => {
    assert.equal(isActiveForPayroll({ status_code: '1', career_state: 'employé' }), true);
    assert.equal(isActiveForPayroll({ status_code: null, career_state: null }), true);
  });

  it('excludes inactive status or non-employé career', () => {
    assert.equal(isActiveForPayroll({ status_code: '0', career_state: 'employé' }), false);
    assert.equal(isActiveForPayroll({ status_code: '1', career_state: 'retraité' }), false);
    assert.equal(isActiveForPayroll({ status_code: '1', career_state: 'démissioné' }), false);
  });
});

describe('matchesWorkforceFilter', () => {
  it('active / archived / all', () => {
    assert.equal(matchesWorkforceFilter('1', 'active'), true);
    assert.equal(matchesWorkforceFilter(null, 'active'), true);
    assert.equal(matchesWorkforceFilter('0', 'active'), false);
    assert.equal(matchesWorkforceFilter('0', 'archived'), true);
    assert.equal(matchesWorkforceFilter('1', 'archived'), false);
    assert.equal(matchesWorkforceFilter('0', 'all'), true);
    assert.equal(matchesWorkforceFilter('1', 'all'), true);
  });
});

describe('career separation events', () => {
  it('prefers latest dated event per employee', () => {
    const events = buildCareerSeparationEvents(
      [
        { id: 1, id_employe: 10, date_retraite: '2020-01-01' },
        { id: 2, id_employe: 10, date_retraite: '2022-06-15' },
      ],
      [{ id: 3, id_employe: 11, date_demission: '2021-03-01' }],
    );
    assert.equal(events.length, 2);
    const r = events.find((e) => e.legacyEmployeePk === '10');
    assert.equal(r?.kind, 'retraite');
    assert.equal(r?.separationDate, '2022-06-15');
    const d = events.find((e) => e.legacyEmployeePk === '11');
    assert.equal(d?.kind, 'demission');
  });
});

describe('repairMisimportedCareerRow', () => {
  it('moves career token from employment_type and sets status 0', () => {
    const op = repairMisimportedCareerRow(
      {
        id: 'e1',
        employment_type: 'retraite',
        marital_status: null,
        filiere_code: 'administratif',
        career_state: 'employé',
        status_code: '1',
      },
      '2026-07-30T00:00:00.000Z',
    );
    assert.ok(op);
    assert.match(op!.sql, /employment_type='titulaire'/);
    assert.match(op!.sql, /career_state='retraité'/);
    assert.match(op!.sql, /status_code='0'/);
  });

  it('is idempotent when already correct', () => {
    const op = repairMisimportedCareerRow(
      {
        id: 'e2',
        employment_type: 'titulaire',
        marital_status: 'marié',
        filiere_code: 'administratif',
        career_state: 'employé',
        status_code: '1',
      },
      '2026-07-30T00:00:00.000Z',
    );
    assert.equal(op, null);
  });

  it('clears career token from marital_status', () => {
    const op = repairMisimportedCareerRow(
      {
        id: 'e3',
        employment_type: 'contractuel',
        marital_status: 'démissioné',
        filiere_code: 'contractuel',
        career_state: null,
        status_code: '1',
      },
      '2026-07-30T00:00:00.000Z',
    );
    assert.ok(op);
    assert.match(op!.sql, /career_state='démissioné'/);
    assert.match(op!.sql, /marital_status=NULL/);
    assert.equal(normalizeCareerState('démissioné'), 'démissioné');
  });
});
