import {
  isKnownInactiveCareer,
  resolveCareerState,
  type CareerState,
} from '../personnel/careerState';
import { anonymizePersonnel } from './anonymize';
import { contentHash, legacyPk } from './hash';
import { splitArabicFullName } from './splitArabicFullName';
import {
  employmentTypeFromFiliere,
  mapFiliere,
  mapGender,
  newUuidFromLegacy,
  parseIntSafe,
  parseMoney,
  sqlNum,
  sqlStr,
} from './sql';
import type { LegacyPersonnelRow, MapContext, MapResult, SqlOp } from './types';

/** When SQL AR prenom is missing but nom looks like a full name, split using FR guide. */
export function resolveArabicNamesFromLegacy(source: LegacyPersonnelRow): {
  lastNameAr: string | null;
  firstNameAr: string | null;
} {
  const nom = source.nom_emp != null ? String(source.nom_emp).trim() : '';
  const prenom = source.prenom_emp != null ? String(source.prenom_emp).trim() : '';
  if (prenom) {
    return { lastNameAr: nom || null, firstNameAr: prenom };
  }
  if (!nom) return { lastNameAr: null, firstNameAr: null };
  // Single-field AR dump: split with FR anchors when available
  if (nom.includes(' ') || /بن|عبد|بو/.test(nom)) {
    const split = splitArabicFullName({
      fullAr: nom,
      lastNameFr: source.nom_fr != null ? String(source.nom_fr) : null,
      firstNameFr: source.prenom_fr != null ? String(source.prenom_fr) : null,
    });
    return {
      lastNameAr: split.lastNameAr ?? nom,
      firstNameAr: split.firstNameAr,
    };
  }
  return { lastNameAr: nom, firstNameAr: null };
}

export function personnelHashFields(row: LegacyPersonnelRow): Record<string, unknown> {
  return {
    code_emp: row.code_emp,
    nom_emp: row.nom_emp,
    prenom_emp: row.prenom_emp,
    nom_fr: row.nom_fr,
    prenom_fr: row.prenom_fr,
    nin_emp: row.nin_emp,
    cat_emp: row.cat_emp,
    grade_emp: row.grade_emp,
    echelon_emp: row.echelon_emp,
    service_emp: row.service_emp,
    type_compte: row.type_compte,
    num_compte: row.num_compte,
    point_ps: row.point_ps,
    pi: row.pi,
    p_echelon: row.p_echelon,
    enfants: row.enfants,
    enfant_10: row.enfant_10,
    femme: row.femme,
    filiere: row.filiere,
    etat: row.etat,
    type_etat: row.type_etat,
    statut_emp: row.statut_emp,
    date_entre_emp: row.date_entre_emp,
    cnas_emp: row.cnas_emp,
  };
}

/** Resolve career_state from type_etat, with statut_emp as career-token fallback. */
export function careerStateFromPersonnel(source: LegacyPersonnelRow): CareerState {
  const fromType = String(source.type_etat ?? '').trim();
  if (fromType) return resolveCareerState(fromType);
  const fromStatut = String(source.statut_emp ?? '').trim();
  if (isKnownInactiveCareer(fromStatut)) return resolveCareerState(fromStatut);
  return 'employé';
}

/** Marital only when statut_emp is not a career token. */
export function maritalFromPersonnel(source: LegacyPersonnelRow): string | null {
  const statutRaw = source.statut_emp != null ? String(source.statut_emp).trim() : null;
  if (!statutRaw) return null;
  if (isKnownInactiveCareer(statutRaw)) return null;
  return statutRaw;
}

export function statusCodeFromPersonnel(source: LegacyPersonnelRow, career: CareerState): string {
  const etat = String(source.etat ?? '1').trim() || '1';
  if (career !== 'employé') return '0';
  return etat;
}

export async function mapEmployee(raw: LegacyPersonnelRow, ctx: MapContext): Promise<MapResult> {
  const source = ctx.anonymize ? anonymizePersonnel(raw) : raw;
  const pk = legacyPk(source.id);
  if (!pk) return { ops: [], action: 'skip' };

  const hash = contentHash(personnelHashFields(source));
  const existingId = ctx.getMappedId('employee', pk);
  const existingHash = ctx.getMapHash('employee', pk);
  if (existingId && existingHash === hash) {
    return { ops: [], action: 'skip', newId: existingId };
  }

  const employeeId = existingId ?? newUuidFromLegacy('emp', pk);
  const matricule = String(source.code_emp ?? pk).trim() || pk;
  const gradeId = ctx.resolveGradeId(source.grade_emp);
  const serviceId = ctx.resolveServiceId(source.service_emp);
  const bankId = ctx.resolveBankId(source.type_compte);
  const paymentMethodId = ctx.resolvePaymentMethodId(source.type_compte);
  const accountPlain = source.num_compte ? String(source.num_compte) : '';
  const accountEnc = accountPlain ? await ctx.encodeField(accountPlain) : null;
  const categoryNo = parseIntSafe(source.cat_emp);
  const echelon = parseIntSafe(source.echelon_emp);
  const baseIndex = parseIntSafe(source.pi);
  const echelonIndex = parseIntSafe(source.p_echelon);
  const psPoints = parseIntSafe(source.point_ps);
  const children = parseIntSafe(source.enfants) ?? 0;
  const children10 = parseIntSafe(source.enfant_10) ?? 0;
  const femmeRaw = String(source.femme ?? '').trim();
  // Only عاطل(ة) / O (Paie_old femme_foyer) counts as unemployed spouse — not any non-empty value
  const spouseUnemployed =
    femmeRaw.includes('عاطل') || femmeRaw === 'O' || femmeRaw.toLowerCase() === 'oui' ? 1 : 0;
  const careerState = careerStateFromPersonnel(source);
  const maritalStatus = maritalFromPersonnel(source);
  const employmentType = employmentTypeFromFiliere(source.filiere);
  const statusCode = statusCodeFromPersonnel(source, careerState);
  const careerFrom =
    (source.date_grade as string) ||
    (source.date_entre_emp as string) ||
    ctx.nowIso().slice(0, 10);
  const now = ctx.nowIso();
  const ops: SqlOp[] = [];
  const { lastNameAr, firstNameAr } = resolveArabicNamesFromLegacy(source);

  if (!existingId) {
    ops.push({
      kind: 'exec',
      sql: `INSERT INTO employees (
        id, matricule, nin, last_name_ar, first_name_ar, last_name_fr, first_name_fr,
        birth_date, birth_place, address, phone, cnas_number, hire_date, employment_type,
        filiere_code, status_code, career_state, marital_status, spouse_unemployed, children_count,
        children_over_10, gender, service_id, payment_method_id, bank_id, bank_account_enc,
        is_handicapped, created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ${sqlStr(employeeId)}, ${sqlStr(matricule)}, ${sqlStr(source.nin_emp)},
        ${sqlStr(lastNameAr)}, ${sqlStr(firstNameAr)},
        ${sqlStr(source.nom_fr)}, ${sqlStr(source.prenom_fr)},
        ${sqlStr(source.date_nais_emp)}, ${sqlStr(source.lieu_nais_emp)},
        ${sqlStr(source.adr_emp)}, ${sqlStr(source.num_tel_emp)}, ${sqlStr(source.cnas_emp)},
        ${sqlStr(source.date_entre_emp)}, ${sqlStr(employmentType)},
        ${sqlStr(mapFiliere(source.filiere))}, ${sqlStr(statusCode)}, ${sqlStr(careerState)},
        ${sqlStr(maritalStatus)},
        ${spouseUnemployed}, ${children}, ${children10}, ${sqlStr(mapGender(source.sexe))},
        ${sqlStr(serviceId)}, ${sqlStr(paymentMethodId)}, ${sqlStr(bankId)},
        ${sqlStr(accountEnc)}, ${source.sante && String(source.sante) !== '0' ? 1 : 0},
        ${sqlStr(now)}, ${sqlStr(now)}, 0, 0
      )`,
    });
  } else {
    ops.push({
      kind: 'exec',
      sql: `UPDATE employees SET
        matricule=${sqlStr(matricule)}, nin=${sqlStr(source.nin_emp)},
        last_name_ar=${sqlStr(lastNameAr)}, first_name_ar=${sqlStr(firstNameAr)},
        last_name_fr=${sqlStr(source.nom_fr)}, first_name_fr=${sqlStr(source.prenom_fr)},
        birth_date=${sqlStr(source.date_nais_emp)}, birth_place=${sqlStr(source.lieu_nais_emp)},
        address=${sqlStr(source.adr_emp)}, phone=${sqlStr(source.num_tel_emp)},
        cnas_number=${sqlStr(source.cnas_emp)}, hire_date=${sqlStr(source.date_entre_emp)},
        employment_type=${sqlStr(employmentType)}, filiere_code=${sqlStr(mapFiliere(source.filiere))},
        status_code=${sqlStr(statusCode)}, career_state=${sqlStr(careerState)},
        marital_status=${sqlStr(maritalStatus)},
        spouse_unemployed=${spouseUnemployed},
        children_count=${children}, children_over_10=${children10},
        gender=${sqlStr(mapGender(source.sexe))}, service_id=${sqlStr(serviceId)},
        payment_method_id=${sqlStr(paymentMethodId)}, bank_id=${sqlStr(bankId)},
        bank_account_enc=${sqlStr(accountEnc)}, updated_at=${sqlStr(now)}
      WHERE id=${sqlStr(employeeId)}`,
    });
  }

  const careerId = newUuidFromLegacy('career', pk);
  const careerMapped = ctx.getMappedId('career', pk);
  if (!careerMapped) {
    ops.push({
      kind: 'exec',
      sql: `INSERT INTO employee_career (
        id, employee_id, grade_id, category_no, echelon, base_index, echelon_index,
        poste_superieur_index, effective_from, effective_to, created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ${sqlStr(careerId)}, ${sqlStr(employeeId)}, ${sqlStr(gradeId)},
        ${sqlNum(categoryNo)}, ${sqlNum(echelon)}, ${sqlNum(baseIndex)}, ${sqlNum(echelonIndex)},
        ${sqlNum(psPoints)},
        ${sqlStr(careerFrom)}, NULL, ${sqlStr(now)}, ${sqlStr(now)}, 0, 0
      )`,
    });
    ops.push({
      kind: 'upsert_map',
      entry: {
        entity_type: 'career',
        legacy_pk: pk,
        new_id: careerId,
        content_hash: hash,
      },
    });
  } else {
    ops.push({
      kind: 'exec',
      sql: `UPDATE employee_career SET
        grade_id=${sqlStr(gradeId)}, category_no=${sqlNum(categoryNo)}, echelon=${sqlNum(echelon)},
        base_index=${sqlNum(baseIndex)}, echelon_index=${sqlNum(echelonIndex)},
        poste_superieur_index=${sqlNum(psPoints)}, updated_at=${sqlStr(now)}
      WHERE id=${sqlStr(careerMapped)}`,
    });
  }

  ops.push({
    kind: 'upsert_map',
    entry: {
      entity_type: 'employee',
      legacy_pk: pk,
      new_id: employeeId,
      content_hash: hash,
    },
  });

  return {
    ops,
    action: existingId ? 'update' : 'insert',
    newId: employeeId,
  };
}

export function moneyPlain(value: unknown): string {
  return String(parseMoney(value));
}
