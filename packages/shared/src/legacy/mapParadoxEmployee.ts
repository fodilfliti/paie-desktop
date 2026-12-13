import { contentHash, legacyPk } from './hash';
import { resolveParadoxCategoryNo } from './paradoxCatSec';
import { splitArabicFullName } from './splitArabicFullName';
import {
  employmentTypeFromFiliere,
  mapFiliere,
  mapGender,
  newUuidFromLegacy,
  parseIntSafe,
  sqlNum,
  sqlStr,
} from './sql';
import type { MapContext, MapResult, SqlOp } from './types';
import type { ParadoxPersonnelRow } from './paradoxTypes';

function str(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function dateIso(v: unknown): string | null {
  if (v == null || v === '') return null;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  // Python dump may emit ISO or DD/MM/YYYY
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

function spouseUnemployed(femme: string | null): number {
  if (!femme) return 0;
  const f = femme.trim().toUpperCase();
  return f === 'O' || f === '1' || f === 'OUI' || femme.includes('عاطل') ? 1 : 0;
}

function handicapped(raw: string | null): number {
  if (!raw) return 0;
  const f = raw.trim().toUpperCase();
  return f === 'O' || f === '1' || f === 'OUI' ? 1 : 0;
}

/** Normalize Arabic so أستغلال / إعلام match استغلال / اعلام. */
export function normalizeArabicFiliereText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\u0640/g, '');
}

/**
 * Grade / service text that implies filière technique (indemnités TP+nuisance).
 * Exception: « تقني … إعلام آلي » was paid administratif (ISAA) in Paradox.
 */
export function looksLikeTechniqueFiliere(
  ...parts: Array<string | null | undefined>
): boolean {
  const blob = normalizeArabicFiliereText(parts.filter(Boolean).join(' '));
  if (blob.includes('اعلام') || blob.includes('informatic')) return false;
  return (
    blob.includes('tech') ||
    blob.includes('تقن') ||
    blob.includes('استغلال') ||
    blob.includes('exploitation')
  );
}

/**
 * Map Paradox CD_SERVICE / SERVICE / grade → OjorDesk filiere_code.
 * 27/28 متعاقدين → contractuel. Grade « تقني » wins over service 01 المرسمين
 * (titulaires techniques sit under the same service code as admin).
 */
export function mapParadoxFiliere(
  cdService: string | null | undefined,
  serviceLabel: string | null | undefined,
  gradeLabel?: string | null | undefined,
): string | null {
  const code = str(cdService);
  if (code === '27' || code === '28') return 'contractuel';
  if (looksLikeTechniqueFiliere(serviceLabel, gradeLabel)) return 'technique';
  if (code === '01') return 'administratif';
  const fromLabel = mapFiliere(serviceLabel ?? undefined);
  if (fromLabel) return fromLabel;
  const blob = `${code ?? ''} ${serviceLabel ?? ''}`.toLowerCase();
  if (blob.includes('contrat') || blob.includes('متعاق')) return 'contractuel';
  if (blob.includes('مرس') || blob.includes('admin') || blob.includes('إدار')) {
    return 'administratif';
  }
  return code ? 'administratif' : null;
}

/**
 * Map Paradox CD_FONCTION → poste_superieur_index (points).
 * Delphi stores poste/« différence » in ICR (×45 DA); scale **ancienne** is what
 * most slips use (285 for chef service). Empty / 000 → null.
 */
export function mapParadoxPostePoints(
  cdFonction: string | null | undefined,
  fonctionLabel: string | null | undefined,
): number | null {
  const code = str(cdFonction);
  if (!code || /^0+$/.test(code)) return null;
  const label = (fonctionLabel ?? '').toUpperCase();
  // Ancienne grille (matches ICR on most Paie_old slips)
  if (code === '001') return 285; // chef service / رئيس مصلحة
  if (code === '002') return 145; // chef secteur / رئيس فرقة-like
  if (code === '003') return 235; // chef secteur technique
  if (code === '004') return 145;
  if (
    label.includes('CHEF SECTEUR') ||
    label.includes('GROUPE') ||
    label.includes('TECHNIQUE')
  ) {
    return 285;
  }
  if (label.includes('CHEF') || label.includes('INTERET') || label.includes('INTÉRÊT')) {
    return 285;
  }
  if (label.includes('RESPONSABLE') || label.includes('RESEAU') || label.includes('RÉSEAU')) {
    return 285;
  }
  return null;
}

/** ICR (DA) from Paradox slip → poste points (ICR is « saisie » poste/différence). */
export function postePointsFromIcrDa(icrDa: number | null | undefined): number | null {
  if (icrDa == null || !Number.isFinite(Number(icrDa))) return null;
  const da = Number(icrDa);
  if (da <= 0) return null;
  return Math.round(da / 45);
}

export function paradoxPersonnelHash(row: ParadoxPersonnelRow): Record<string, unknown> {
  return {
    MATRICULE: row.MATRICULE,
    NOM: row.NOM,
    PRENOM: row.PRENOM,
    CD_GRADE: row.CD_GRADE,
    CD_SERVICE: row.CD_SERVICE,
    CD_FONCTION: row.CD_FONCTION,
    CATEGORIE: row.CATEGORIE,
    CAT_SEC_ORIGINE: row.CAT_SEC_ORIGINE,
    ECHELON: row.ECHELON,
    CD_BANQUE: row.CD_BANQUE,
    NUMERO_COMPTE: row.NUMERO_COMPTE,
    DT_SORTIE: row.DT_SORTIE,
    N_SS: row.N_SS,
  };
}

export async function mapParadoxEmployee(
  raw: ParadoxPersonnelRow,
  ctx: MapContext,
): Promise<MapResult> {
  const matricule = str(raw.MATRICULE);
  const pk = legacyPk(matricule);
  if (!pk) return { ops: [], action: 'skip' };

  const hash = contentHash(paradoxPersonnelHash(raw));
  const existingId = ctx.getMappedId('employee', pk);
  const existingHash = ctx.getMapHash('employee', pk);
  if (existingId && existingHash === hash) {
    return { ops: [], action: 'skip', newId: existingId };
  }

  const employeeId = existingId ?? newUuidFromLegacy('px-emp', pk);
  const gradeId = ctx.resolveGradeId(str(raw.CD_GRADE) ?? str(raw.CD_GRADE));
  const serviceId = ctx.resolveServiceId(str(raw.CD_SERVICE));
  const bankKey = str(raw.CD_BANQUE);
  const bankId = ctx.resolveBankId(bankKey);
  const paymentMethodId = ctx.resolvePaymentMethodId(bankKey);
  const accountPlain = str(raw.NUMERO_COMPTE) ?? '';
  const accountEnc = accountPlain ? await ctx.encodeField(accountPlain) : null;

  const cdService = str(raw.CD_SERVICE);
  const cdFonction = str(raw.CD_FONCTION);
  const cdGrade = str(raw.CD_GRADE);
  const serviceLabel = ctx.paradoxServiceLabel?.(cdService) ?? null;
  const fonctionLabel = ctx.paradoxFonctionLabel?.(cdFonction) ?? null;
  const gradeLabel = ctx.paradoxGradeLabel?.(cdGrade) ?? null;
  const filiere = mapParadoxFiliere(cdService, serviceLabel, gradeLabel);
  const employmentType = employmentTypeFromFiliere(filiere);
  const postePoints = mapParadoxPostePoints(cdFonction, fonctionLabel);

  // Delphi pay category = CAT_SEC_ORIGINE new_cat (copy 7,2), not stale CATEGORIE
  const categoryNo = resolveParadoxCategoryNo(str(raw.CAT_SEC_ORIGINE), raw.CATEGORIE);
  const echelon = parseIntSafe(raw.ECHELON);
  const section = str(raw.SECTION);
  const sortie = dateIso(raw.DT_SORTIE);
  const careerState = sortie ? 'démissioné' : 'employé';
  const statusCode = sortie ? '0' : '1';
  const careerFrom =
    dateIso(raw.DT_EFFET) || dateIso(raw.DT_RECRUTE) || ctx.nowIso().slice(0, 10);
  const now = ctx.nowIso();
  const nameArFull = str(raw.NOM_PRENOM_ARABE);
  const lastFr = str(raw.NOM);
  const firstFr = str(raw.PRENOM);
  const split = splitArabicFullName({
    fullAr: nameArFull,
    lastNameFr: lastFr,
    firstNameFr: firstFr,
  });
  const lastAr = split.lastNameAr ?? nameArFull;
  const firstAr = split.firstNameAr;
  const ops: SqlOp[] = [];

  if (!existingId) {
    ops.push({
      kind: 'exec',
      sql: `INSERT INTO employees (
        id, matricule, nin, last_name_ar, first_name_ar, last_name_fr, first_name_fr,
        birth_date, birth_place, address, phone, cnas_number, hire_date, employment_type,
        filiere_code, status_code, career_state, separation_date, marital_status, spouse_unemployed,
        children_count, children_over_10, gender, service_id, payment_method_id, bank_id,
        bank_account_enc, is_handicapped,
        nomination_date, exit_code, budget_code, fonction_code, mutuelle_number, mutuelle_code,
        father_name, mother_name, name_ar_full, cat_sec_origine, aln_oc_fln, f_v_chahid,
        created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ${sqlStr(employeeId)}, ${sqlStr(matricule)}, NULL,
        ${sqlStr(lastAr)}, ${sqlStr(firstAr)},
        ${sqlStr(lastFr)}, ${sqlStr(firstFr)},
        ${sqlStr(dateIso(raw.DATE_NAISSANCE))}, ${sqlStr(str(raw.LIEU_NAISSANCE))},
        ${sqlStr(str(raw.ADRESSE))}, NULL, ${sqlStr(str(raw.N_SS))},
        ${sqlStr(dateIso(raw.DT_RECRUTE))}, ${sqlStr(employmentType)}, ${sqlStr(filiere)},
        ${sqlStr(statusCode)}, ${sqlStr(careerState)}, ${sqlStr(sortie)},
        ${sqlStr(str(raw.SF))}, ${spouseUnemployed(str(raw.FEMME_FOYER))},
        0, 0, ${sqlStr(mapGender(str(raw.SEXE)))},
        ${sqlStr(serviceId)}, ${sqlStr(paymentMethodId)}, ${sqlStr(bankId)},
        ${sqlStr(accountEnc)}, ${handicapped(str(raw.HANDICAPE))},
        ${sqlStr(dateIso(raw.DT_NOMINATION))}, ${sqlStr(str(raw.CD_SORTIE))},
        ${sqlStr(str(raw.CD_BUDGET))}, ${sqlStr(cdFonction)},
        ${sqlStr(str(raw.N_MUTUELLE))}, ${sqlStr(str(raw.CD_MUTUELLE))},
        ${sqlStr(str(raw.FILS_DE))}, ${sqlStr(str(raw.ET_DE))}, ${sqlStr(nameArFull)},
        ${sqlStr(str(raw.CAT_SEC_ORIGINE))}, ${sqlStr(str(raw.ALN_OC_FLN))},
        ${sqlStr(str(raw.F_V_CHAHID))},
        ${sqlStr(now)}, ${sqlStr(now)}, 0, 0
      )`,
    });
  } else {
    ops.push({
      kind: 'exec',
      sql: `UPDATE employees SET
        matricule=${sqlStr(matricule)},
        last_name_ar=${sqlStr(lastAr)}, first_name_ar=${sqlStr(firstAr)},
        last_name_fr=${sqlStr(lastFr)}, first_name_fr=${sqlStr(firstFr)},
        birth_date=${sqlStr(dateIso(raw.DATE_NAISSANCE))},
        birth_place=${sqlStr(str(raw.LIEU_NAISSANCE))},
        address=${sqlStr(str(raw.ADRESSE))}, cnas_number=${sqlStr(str(raw.N_SS))},
        hire_date=${sqlStr(dateIso(raw.DT_RECRUTE))},
        employment_type=${sqlStr(employmentType)}, filiere_code=${sqlStr(filiere)},
        status_code=${sqlStr(statusCode)}, career_state=${sqlStr(careerState)},
        separation_date=${sqlStr(sortie)}, marital_status=${sqlStr(str(raw.SF))},
        spouse_unemployed=${spouseUnemployed(str(raw.FEMME_FOYER))},
        gender=${sqlStr(mapGender(str(raw.SEXE)))},
        service_id=${sqlStr(serviceId)}, payment_method_id=${sqlStr(paymentMethodId)},
        bank_id=${sqlStr(bankId)}, bank_account_enc=${sqlStr(accountEnc)},
        is_handicapped=${handicapped(str(raw.HANDICAPE))},
        nomination_date=${sqlStr(dateIso(raw.DT_NOMINATION))},
        exit_code=${sqlStr(str(raw.CD_SORTIE))},
        budget_code=${sqlStr(str(raw.CD_BUDGET))}, fonction_code=${sqlStr(cdFonction)},
        mutuelle_number=${sqlStr(str(raw.N_MUTUELLE))}, mutuelle_code=${sqlStr(str(raw.CD_MUTUELLE))},
        father_name=${sqlStr(str(raw.FILS_DE))}, mother_name=${sqlStr(str(raw.ET_DE))},
        name_ar_full=${sqlStr(nameArFull)}, cat_sec_origine=${sqlStr(str(raw.CAT_SEC_ORIGINE))},
        aln_oc_fln=${sqlStr(str(raw.ALN_OC_FLN))}, f_v_chahid=${sqlStr(str(raw.F_V_CHAHID))},
        updated_at=${sqlStr(now)}
      WHERE id=${sqlStr(employeeId)}`,
    });
  }

  const careerId = newUuidFromLegacy('px-career', pk);
  const careerMapped = ctx.getMappedId('career', pk);
  if (!careerMapped) {
    ops.push({
      kind: 'exec',
      sql: `INSERT INTO employee_career (
        id, employee_id, grade_id, category_no, echelon, section, base_index, echelon_index,
        poste_superieur_index, effective_from, effective_to, created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ${sqlStr(careerId)}, ${sqlStr(employeeId)}, ${sqlStr(gradeId)},
        ${sqlNum(categoryNo)}, ${sqlNum(echelon)}, ${sqlStr(section)}, NULL, NULL,
        ${sqlNum(postePoints)},
        ${sqlStr(careerFrom)}, ${sqlStr(sortie)}, ${sqlStr(now)}, ${sqlStr(now)}, 0, 0
      )`,
    });
    ops.push({
      kind: 'upsert_map',
      entry: { entity_type: 'career', legacy_pk: pk, new_id: careerId, content_hash: hash },
    });
  } else {
    ops.push({
      kind: 'exec',
      sql: `UPDATE employee_career SET
        grade_id=${sqlStr(gradeId)}, category_no=${sqlNum(categoryNo)},
        echelon=${sqlNum(echelon)}, section=${sqlStr(section)},
        poste_superieur_index=${sqlNum(postePoints)},
        effective_from=${sqlStr(careerFrom)}, effective_to=${sqlStr(sortie)},
        updated_at=${sqlStr(now)}
      WHERE id=${sqlStr(careerMapped)}`,
    });
  }

  ops.push({
    kind: 'upsert_map',
    entry: { entity_type: 'employee', legacy_pk: pk, new_id: employeeId, content_hash: hash },
  });

  return {
    ops,
    action: existingId ? 'update' : 'insert',
    newId: employeeId,
  };
}
