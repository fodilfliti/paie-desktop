import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mapParadoxEmployee } from './mapParadoxEmployee.ts';
import { dedupeParadoxPaieRows, mapParadoxPayslip } from './mapParadoxPayslip.ts';
import { parseSettlementMoisAnnee } from '../payroll/settlementDecompte.ts';
import type { MapContext } from './types.ts';

function mockCtx(overrides?: Partial<MapContext>): MapContext {
  const map = new Map<string, { new_id: string; content_hash: string }>();
  return {
    getMappedId: (t, pk) => map.get(`${t}:${pk}`)?.new_id,
    getMapHash: (t, pk) => map.get(`${t}:${pk}`)?.content_hash,
    resolveGradeId: () => 'grade-1',
    resolveServiceId: () => 'svc-1',
    resolveBankId: () => 'bank-1',
    resolvePaymentMethodId: () => 'pm-1',
    encodeField: (p) => `dev:${p}`,
    nowIso: () => '2026-09-07T12:00:00.000Z',
    ...overrides,
  };
}

describe('paradox import helpers', () => {
  it('parses MOIS_ANNEE MMYYYY', () => {
    assert.deepEqual(parseSettlementMoisAnnee('062026'), { year: 2026, month: 6 });
    assert.deepEqual(parseSettlementMoisAnnee('072026'), { year: 2026, month: 7 });
    assert.deepEqual(parseSettlementMoisAnnee('72026'), { year: 2026, month: 7 });
  });

  it('maps personnel insert ops', async () => {
    const result = await mapParadoxEmployee(
      {
        MATRICULE: '030120',
        NOM: 'AMIMER',
        PRENOM: 'ABDELHAFID',
        SEXE: 'M',
        SF: 'M',
        CATEGORIE: '10',
        ECHELON: '8',
        CD_GRADE: '073',
        CD_SERVICE: '01',
        CD_FONCTION: '002',
        CD_BANQUE: '01',
        NUMERO_COMPTE: '123',
        DT_RECRUTE: '1990-01-15',
        NOM_PRENOM_ARABE: 'عميمر عبد الحفيظ',
      },
      mockCtx({
        paradoxServiceLabel: () => 'المرسمين',
        paradoxFonctionLabel: () => 'CHEF SECTEUR TECHNIQUE SECONDAIRE',
      }),
    );
    assert.equal(result.action, 'insert');
    const empSql = result.ops.find((o) => o.kind === 'exec' && o.sql.includes('INSERT INTO employees'));
    assert.ok(empSql && empSql.kind === 'exec');
    assert.match(empSql.sql, /administratif/);
    assert.match(empSql.sql, /عميمر/);
    assert.match(empSql.sql, /عبد الحفيظ/);
    const careerSql = result.ops.find(
      (o) => o.kind === 'exec' && o.sql.includes('INSERT INTO employee_career'),
    );
    assert.ok(careerSql && careerSql.kind === 'exec');
    assert.match(careerSql.sql, /145/);
  });

  it('maps filiere contractuel and empty poste', async () => {
    const { mapParadoxFiliere, mapParadoxPostePoints } = await import('./mapParadoxEmployee.ts');
    assert.equal(mapParadoxFiliere('27', 'متعاقدين'), 'contractuel');
    assert.equal(mapParadoxFiliere('01', 'المرسمين', 'مساعد تقني متخصص رئيسي'), 'technique');
    assert.equal(mapParadoxFiliere('01', 'المرسمين', 'عون الأستغلال'), 'technique');
    assert.equal(mapParadoxFiliere('01', 'المرسمين', 'تقني سامي في الأعلام آلي'), 'administratif');
    assert.equal(mapParadoxFiliere('01', 'المرسمين', 'متصرف'), 'administratif');
    assert.equal(mapParadoxPostePoints('000', null), null);
    assert.equal(mapParadoxPostePoints('002', 'CHEF SECTEUR'), 145);
    assert.equal(mapParadoxPostePoints('001', 'CHEF SERVICE'), 285);
  });

  it('dedupes elements over historique', () => {
    const rows = dedupeParadoxPaieRows([
      {
        MATRICULE: '030120',
        MOIS_ANNEE: '062026',
        NET: 100,
        _source: 'historique',
      },
      {
        MATRICULE: '030120',
        MOIS_ANNEE: '062026',
        NET: 200,
        _source: 'elements',
      },
    ]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!._source, 'elements');
    assert.equal(Number(rows[0]!.NET), 200);
  });

  it('maps Paradox RETENUES to absence days and SOLIDARITE to اقتطاع ش', async () => {
    const ctx = mockCtx({
      getMappedId: (type, pk) => (type === 'employee' && pk === '31304' ? 'emp-1' : undefined),
    });
    const result = await mapParadoxPayslip(
      {
        MATRICULE: '031304',
        MOIS_ANNEE: '122026',
        RETENUES: 3,
        SOLIDARITE: 0,
        MUTUELLE: 0,
        RETENUES_OS: 10000,
        NET: 1,
      },
      ctx,
    );
    const insert = result.ops.find((op) => op.kind === 'exec' && op.sql.includes('INSERT INTO payslips'));
    assert.ok(insert && insert.kind === 'exec');
    assert.match(insert.sql, /NULL, 3, 0, 10000, 0,/);

    const money = await mapParadoxPayslip(
      {
        MATRICULE: '031304',
        MOIS_ANNEE: '122025',
        RETENUES: 30,
        SOLIDARITE: 45543.43,
        NET: 1,
      },
      ctx,
    );
    const moneyInsert = money.ops.find(
      (op) => op.kind === 'exec' && op.sql.includes('INSERT INTO payslips'),
    );
    assert.ok(moneyInsert && moneyInsert.kind === 'exec');
    assert.match(moneyInsert.sql, /NULL, 30, 0, 0, 45543.43,/);
  });
});
