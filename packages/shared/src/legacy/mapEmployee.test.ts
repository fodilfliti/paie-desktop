import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isActiveForPayroll,
  isKnownInactiveCareer,
  matchesWorkforceFilter,
  normalizeCareerState,
} from '../personnel/careerState';
import {
  FALLBACK_BASE_INDEX,
  resolvePayIndices,
  type CategoryScaleRow,
} from '../payroll/categoryScale';
import { calculatePayslipReference, calculatePrimePoste } from '../payroll/engine';
import {
  careerStateFromPersonnel,
  mapEmployee,
  maritalFromPersonnel,
  statusCodeFromPersonnel,
} from './mapEmployee';
import { buildCareerSeparationEvents } from './mapCareerEvents';
import {
  healNullCareerIndicesRows,
  syncCareerIndicesFromScaleRows,
} from './healCareerIndices';
import { repairMisimportedCareerRow } from './repairCareerImport';
import { employmentTypeFromFiliere } from './sql';
import type { MapContext } from './types';

function mockCtx(overrides?: Partial<MapContext>): MapContext {
  return {
    getMappedId: () => undefined,
    getMapHash: () => undefined,
    resolveGradeId: (g) => (g ? `grade-${g}` : null),
    resolveServiceId: () => null,
    resolveBankId: () => null,
    resolvePaymentMethodId: () => null,
    encodeField: async (p) => `enc:${p}`,
    nowIso: () => '2026-08-06T12:00:00.000Z',
    ...overrides,
  };
}

const CAT11: CategoryScaleRow = {
  category_no: 11,
  base_index: 698,
  e1: 35,
  e2: 70,
  e3: 105,
  e4: 140,
  e5: 175,
  e6: 209,
  e7: 244,
  e8: 279,
  e9: 314,
  e10: 349,
  e11: 384,
  e12: 419,
};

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

  it('imports pi / p_echelon / point_ps into career indices', async () => {
    const result = await mapEmployee(
      {
        id: 42,
        code_emp: 'M42',
        nom_emp: 'اختبار',
        prenom_emp: 'عامل',
        cat_emp: '11',
        echelon_emp: '5',
        pi: '698',
        p_echelon: '175',
        point_ps: '215',
        grade_emp: 'متصرف',
        filiere: 'administratif',
        etat: '1',
        type_etat: 'employé',
      },
      mockCtx(),
    );
    assert.equal(result.action, 'insert');
    const careerSql = result.ops.find(
      (o) => o.kind === 'exec' && o.sql.includes('INSERT INTO employee_career'),
    );
    assert.ok(careerSql && careerSql.kind === 'exec');
    assert.match(careerSql.sql, /698/);
    assert.match(careerSql.sql, /175/);
    assert.match(careerSql.sql, /215/);
    assert.doesNotMatch(careerSql.sql, /NULL, NULL, 215/);
  });

  it('updates base_index and echelon_index on career refresh', async () => {
    const result = await mapEmployee(
      {
        id: 42,
        code_emp: 'M42',
        nom_emp: 'اختبار',
        prenom_emp: 'عامل',
        cat_emp: '11',
        echelon_emp: '5',
        pi: '698',
        p_echelon: '175',
        point_ps: '215',
        filiere: 'administratif',
        etat: '1',
        type_etat: 'employé',
      },
      mockCtx({
        getMappedId: (type) => (type === 'employee' || type === 'career' ? `id-${type}` : undefined),
        getMapHash: () => 'stale-hash',
      }),
    );
    assert.equal(result.action, 'update');
    const careerSql = result.ops.find(
      (o) => o.kind === 'exec' && o.sql.includes('UPDATE employee_career'),
    );
    assert.ok(careerSql && careerSql.kind === 'exec');
    assert.match(careerSql.sql, /base_index=698/);
    assert.match(careerSql.sql, /echelon_index=175/);
    assert.match(careerSql.sql, /poste_superieur_index=215/);
  });
});

describe('resolvePayIndices / scale fallbacks', () => {
  it('uses stored indices when present', () => {
    const r = resolvePayIndices(
      { base_index: 698, echelon_index: 175, category_no: 11, echelon: 5 },
      CAT11,
    );
    assert.equal(r.pointCategorie, 698);
    assert.equal(r.pointEchelon, 175);
    assert.equal(r.fromScale, false);
    assert.equal(r.usedHardcodedFallback, false);
  });

  it('fills from scale when career indices are NULL', () => {
    const r = resolvePayIndices(
      { base_index: null, echelon_index: null, category_no: 11, echelon: 5 },
      CAT11,
    );
    assert.equal(r.pointCategorie, 698);
    assert.equal(r.pointEchelon, 175);
    assert.equal(r.fromScale, true);
    assert.equal(r.usedHardcodedFallback, false);
  });

  it('hardcoded fallback only when scale missing', () => {
    const r = resolvePayIndices(
      { base_index: null, echelon_index: null, category_no: null, echelon: null },
      null,
    );
    assert.equal(r.pointCategorie, FALLBACK_BASE_INDEX);
    assert.equal(r.usedHardcodedFallback, true);
  });

  it('golden pi/p_echelon/point_ps → SB/IEP/poste match Delphi factors ×45', () => {
    const pi = 698;
    const pEchelon = 175;
    const pointPs = 215;
    const indices = resolvePayIndices(
      { base_index: pi, echelon_index: pEchelon, category_no: 11, echelon: 5 },
      CAT11,
    );
    const calc = calculatePayslipReference({
      pointCategorie: indices.pointCategorie,
      pointEchelon: indices.pointEchelon,
      categoryNo: 11,
      filiere: 'administratif',
      childrenCount: 0,
      childrenOver10: 0,
      married: false,
      single: true,
      spouseUnemployed: false,
      isHandicapped: false,
      primePoste: calculatePrimePoste(pointPs),
    });
    assert.equal(calc.sb, 698 * 45);
    assert.equal(calc.iep, 175 * 45);
    assert.equal(calc.primePoste, 215 * 45);
  });
});

describe('healNullCareerIndices', () => {
  it('fills NULL indices from scale', () => {
    const ops = healNullCareerIndicesRows(
      [
        {
          id: 'c1',
          category_no: 11,
          echelon: 5,
          base_index: null,
          echelon_index: null,
        },
      ],
      [CAT11],
      '2026-08-06T12:00:00.000Z',
    );
    assert.equal(ops.length, 1);
    assert.ok(ops[0]!.kind === 'exec');
    assert.match(ops[0]!.sql, /base_index=698/);
    assert.match(ops[0]!.sql, /echelon_index=175/);
  });

  it('is idempotent when indices already set', () => {
    const ops = healNullCareerIndicesRows(
      [
        {
          id: 'c2',
          category_no: 11,
          echelon: 5,
          base_index: 698,
          echelon_index: 175,
        },
      ],
      [CAT11],
      '2026-08-06T12:00:00.000Z',
    );
    assert.equal(ops.length, 0);
  });

  it('syncs stale NBRE_IEP to scale échelon points', () => {
    const ops = syncCareerIndicesFromScaleRows(
      [
        {
          id: 'c3',
          category_no: 11,
          echelon: 5,
          base_index: 698,
          echelon_index: 140, // stale previous échelon
        },
      ],
      [CAT11],
      '2026-08-06T12:00:00.000Z',
    );
    assert.equal(ops.length, 1);
    assert.match(ops[0]!.sql, /echelon_index=175/);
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
