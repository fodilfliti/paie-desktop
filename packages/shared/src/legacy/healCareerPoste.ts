/**
 * Career poste must NOT keep ICR from old years.
 * Rule (same spirit as degree/index heal):
 *   1) ICR on the **latest** payslip month → round(ICR/45)
 *   2) else CD_FONCTION via mapParadoxPostePoints (ancienne grille)
 *   3) else null (no poste supérieur)
 */
import { parseSettlementMoisAnnee } from '../payroll/settlementDecompte';
import {
  mapParadoxPostePoints,
  postePointsFromIcrDa,
} from './mapParadoxEmployee';
import { parseMoney, sqlNum, sqlStr } from './sql';
import type { SqlOp } from './types';

export type PosteSyncPersonnelRow = {
  MATRICULE?: string | number | null;
  CD_FONCTION?: string | number | null;
  FONCTION?: string | null;
};

export type PosteSyncPaieRow = {
  MATRICULE?: string | number | null;
  MOIS_ANNEE?: string | number | null;
  ICR?: string | number | null;
};

function matKey(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).replace(/\D/g, '').padStart(6, '0');
  return s === '000000' ? null : s;
}

function moisSortKey(moisAnnee: unknown): number {
  const m = parseSettlementMoisAnnee(String(moisAnnee ?? ''));
  if (!m) return -1;
  return m.year * 100 + m.month;
}

/** Latest ICR (DA) per matricule from Paradox paie rows. */
export function latestIcrByMatricule(
  paie: PosteSyncPaieRow[],
): Map<string, number> {
  const best = new Map<string, { key: number; icr: number }>();
  for (const row of paie) {
    const mat = matKey(row.MATRICULE);
    if (!mat) continue;
    const key = moisSortKey(row.MOIS_ANNEE);
    if (key < 0) continue;
    const icr = parseMoney(row.ICR);
    const prev = best.get(mat);
    if (!prev || key > prev.key) {
      best.set(mat, { key, icr });
    }
  }
  const out = new Map<string, number>();
  for (const [mat, v] of best) out.set(mat, v.icr);
  return out;
}

export function resolvePostePoints(opts: {
  latestIcrDa: number | null | undefined;
  cdFonction: string | null | undefined;
  fonctionLabel?: string | null | undefined;
}): number | null {
  const fromIcr = postePointsFromIcrDa(opts.latestIcrDa);
  if (fromIcr != null && fromIcr > 0) return fromIcr;
  return mapParadoxPostePoints(opts.cdFonction, opts.fonctionLabel ?? null);
}

/**
 * Build UPDATE ops so career poste matches latest slip ICR / CD_FONCTION.
 * Clears stale points when both sources say "no poste".
 */
export function buildCareerPosteSyncOps(
  personnel: PosteSyncPersonnelRow[],
  paie: PosteSyncPaieRow[],
  getEmployeeId: (matricule: string) => string | null | undefined,
  nowIso: string,
): SqlOp[] {
  const latestIcr = latestIcrByMatricule(paie);
  const ops: SqlOp[] = [];
  const seen = new Set<string>();

  for (const p of personnel) {
    const mat = matKey(p.MATRICULE);
    if (!mat || seen.has(mat)) continue;
    seen.add(mat);
    const employeeId = getEmployeeId(mat);
    if (!employeeId) continue;
    const pts = resolvePostePoints({
      latestIcrDa: latestIcr.get(mat) ?? 0,
      cdFonction: p.CD_FONCTION != null ? String(p.CD_FONCTION) : null,
      fonctionLabel: p.FONCTION != null ? String(p.FONCTION) : null,
    });
    ops.push({
      kind: 'exec',
      sql: `UPDATE employee_career SET poste_superieur_index=${sqlNum(pts)},
        updated_at=${sqlStr(nowIso)}
        WHERE employee_id=${sqlStr(employeeId)} AND is_deleted=0`,
    });
  }
  return ops;
}

/** Latest NBRE_IEP per matricule (contractuel ‰ of base: 14 per year of service). */
export function latestNbreIepByMatricule(
  paie: Array<PosteSyncPaieRow & { NBRE_IEP?: string | number | null }>,
): Map<string, number> {
  const best = new Map<string, { key: number; v: number }>();
  for (const row of paie) {
    const mat = matKey(row.MATRICULE);
    if (!mat) continue;
    const key = moisSortKey(row.MOIS_ANNEE);
    if (key < 0) continue;
    const prev = best.get(mat);
    if (!prev || key > prev.key) best.set(mat, { key, v: parseMoney(row.NBRE_IEP) });
  }
  return new Map([...best].map(([mat, x]) => [mat, x.v]));
}

/**
 * Contractuels (ECHELON 99) have no grille échelon: echelon_index = latest NBRE_IEP,
 * which the engine applies as ‰ of the base.
 */
export function buildContractIepSyncOps(
  personnel: Array<PosteSyncPersonnelRow & { ECHELON?: string | number | null }>,
  paie: Array<PosteSyncPaieRow & { NBRE_IEP?: string | number | null }>,
  getEmployeeId: (matricule: string) => string | null | undefined,
  nowIso: string,
): SqlOp[] {
  const latest = latestNbreIepByMatricule(paie);
  const ops: SqlOp[] = [];
  for (const p of personnel) {
    const mat = matKey(p.MATRICULE);
    if (!mat || Number(p.ECHELON) !== 99 || !latest.has(mat)) continue;
    const employeeId = getEmployeeId(mat);
    if (!employeeId) continue;
    ops.push({
      kind: 'exec',
      sql: `UPDATE employee_career SET echelon_index=${sqlNum(latest.get(mat)!)},
        updated_at=${sqlStr(nowIso)}
        WHERE employee_id=${sqlStr(employeeId)} AND is_deleted=0`,
    });
  }
  return ops;
}

/** Sync employees.regie_da (علاوة مسؤول الصندوق) from latest slip VB_SP / SP. */
export function buildRegieSyncOps(
  personnel: PosteSyncPersonnelRow[],
  paie: Array<PosteSyncPaieRow & { VB_SP?: string | number | null; SP?: string | number | null }>,
  getEmployeeId: (matricule: string) => string | null | undefined,
  nowIso: string,
): SqlOp[] {
  const best = new Map<string, { key: number; v: number }>();
  for (const row of paie) {
    const mat = matKey(row.MATRICULE);
    if (!mat) continue;
    const key = moisSortKey(row.MOIS_ANNEE);
    if (key < 0) continue;
    const v = parseMoney(row.VB_SP) || parseMoney(row.SP);
    const prev = best.get(mat);
    if (!prev || key > prev.key) best.set(mat, { key, v });
  }
  const ops: SqlOp[] = [];
  const seen = new Set<string>();
  for (const p of personnel) {
    const mat = matKey(p.MATRICULE);
    if (!mat || seen.has(mat)) continue;
    seen.add(mat);
    const v = best.get(mat)?.v ?? 0;
    if (v <= 0) continue;
    const employeeId = getEmployeeId(mat);
    if (!employeeId) continue;
    ops.push({
      kind: 'exec',
      sql: `UPDATE employees SET regie_da=${sqlNum(v)}, updated_at=${sqlStr(nowIso)}
        WHERE id=${sqlStr(employeeId)} AND is_deleted=0`,
    });
  }
  return ops;
}
