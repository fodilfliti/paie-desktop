import { anonymizeEnfant } from './anonymize';
import { contentHash, legacyPk } from './hash';
import { mapGender, newUuidFromLegacy, sqlStr } from './sql';
import type { LegacyEnfantRow, MapContext, MapResult } from './types';

export function mapDependent(raw: LegacyEnfantRow, ctx: MapContext): MapResult {
  const source = ctx.anonymize ? anonymizeEnfant(raw) : raw;
  const pk = legacyPk(source.id);
  const parentLegacy = legacyPk(source.id_personnel);
  if (!pk || !parentLegacy) return { ops: [], action: 'skip' };

  const employeeId = ctx.getMappedId('employee', parentLegacy);
  if (!employeeId) return { ops: [], action: 'skip' };

  const hash = contentHash({
    nom: source.nom,
    date_naissance: source.date_naissance,
    sexe: source.sexe,
    statut: source.statut,
    scolarite: source.scolarite,
    id_personnel: parentLegacy,
  });
  const existingId = ctx.getMappedId('dependent', pk);
  const existingHash = ctx.getMapHash('dependent', pk);
  if (existingId && existingHash === hash) {
    return { ops: [], action: 'skip', newId: existingId };
  }

  const depId = existingId ?? newUuidFromLegacy('dep', pk);
  const now = ctx.nowIso();
  const inSchool =
    source.scolarite != null && String(source.scolarite).trim() !== '' && String(source.scolarite) !== '0'
      ? 1
      : 0;

  const ops = [];
  if (!existingId) {
    ops.push({
      kind: 'exec' as const,
      sql: `INSERT INTO employee_dependents (
        id, employee_id, full_name, birth_date, gender, in_school, created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ${sqlStr(depId)}, ${sqlStr(employeeId)}, ${sqlStr(source.nom)},
        ${sqlStr(source.date_naissance)}, ${sqlStr(mapGender(source.sexe))}, ${inSchool},
        ${sqlStr(now)}, ${sqlStr(now)}, 0, 0
      )`,
    });
  } else {
    ops.push({
      kind: 'exec' as const,
      sql: `UPDATE employee_dependents SET
        full_name=${sqlStr(source.nom)}, birth_date=${sqlStr(source.date_naissance)},
        gender=${sqlStr(mapGender(source.sexe))}, in_school=${inSchool}, updated_at=${sqlStr(now)}
      WHERE id=${sqlStr(depId)}`,
    });
  }

  ops.push({
    kind: 'upsert_map' as const,
    entry: {
      entity_type: 'dependent' as const,
      legacy_pk: pk,
      new_id: depId,
      content_hash: hash,
    },
  });

  return { ops, action: existingId ? 'update' : 'insert', newId: depId };
}
