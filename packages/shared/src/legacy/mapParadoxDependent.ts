import { contentHash, legacyPk } from './hash';
import { newUuidFromLegacy, sqlStr } from './sql';
import type { MapContext, MapResult } from './types';
import type { ParadoxEnfantRow } from './paradoxTypes';

function str(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function dateIso(v: unknown): string | null {
  if (v == null || v === '') return null;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  const s = String(v).trim();
  const m = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/.exec(s);
  if (m) return `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  try {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  } catch {
    /* */
  }
  return s.slice(0, 10);
}

export function mapParadoxDependent(raw: ParadoxEnfantRow, ctx: MapContext): MapResult {
  const cle = legacyPk(raw.Cle);
  const mat = legacyPk(str(raw.MATRICULE));
  if (!cle || !mat) return { ops: [], action: 'skip' };

  const employeeId = ctx.getMappedId('employee', mat);
  if (!employeeId) return { ops: [], action: 'skip' };

  const hash = contentHash({
    Cle: cle,
    MATRICULE: mat,
    DT_NAISSANCE: raw.DT_NAISSANCE,
    SCOLARISE: raw.SCOLARISE,
  });
  const existingId = ctx.getMappedId('dependent', cle);
  const existingHash = ctx.getMapHash('dependent', cle);
  if (existingId && existingHash === hash) {
    return { ops: [], action: 'skip', newId: existingId };
  }

  const id = existingId ?? newUuidFromLegacy('px-dep', cle);
  const birth = dateIso(raw.DT_NAISSANCE);
  const scol = str(raw.SCOLARISE);
  const inSchool = scol === '1' || scol?.toUpperCase() === 'O' || scol?.toUpperCase() === 'OUI' ? 1 : 0;
  const fullName = `Enfant ${cle}`;
  const now = ctx.nowIso();

  const sql = existingId
    ? `UPDATE employee_dependents SET
        employee_id=${sqlStr(employeeId)}, full_name=${sqlStr(fullName)},
        birth_date=${sqlStr(birth)}, in_school=${inSchool}, relation_type='child',
        updated_at=${sqlStr(now)}
      WHERE id=${sqlStr(id)}`
    : `INSERT INTO employee_dependents (
        id, employee_id, full_name, birth_date, gender, in_school, relation_type, is_unemployed,
        created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ${sqlStr(id)}, ${sqlStr(employeeId)}, ${sqlStr(fullName)}, ${sqlStr(birth)}, NULL,
        ${inSchool}, 'child', 0, ${sqlStr(now)}, ${sqlStr(now)}, 0, 0
      )`;

  return {
    ops: [
      { kind: 'exec', sql },
      {
        kind: 'upsert_map',
        entry: { entity_type: 'dependent', legacy_pk: cle, new_id: id, content_hash: hash },
      },
    ],
    action: existingId ? 'update' : 'insert',
    newId: id,
  };
}
