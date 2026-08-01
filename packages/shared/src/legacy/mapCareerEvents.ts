import { resolveCareerState } from '../personnel/careerState';
import { legacyPk } from './hash';
import { sqlStr } from './sql';
import type {
  LegacyDemissionRow,
  LegacyRetraiteRow,
  MapContext,
  SqlOp,
} from './types';

export type CareerSeparationKind = 'retraite' | 'demission';

export interface CareerSeparationEvent {
  kind: CareerSeparationKind;
  legacyEmployeePk: string;
  separationDate: string | null;
}

function pickDate(raw: string | null | undefined): string | null {
  const s = String(raw ?? '').trim();
  return s || null;
}

/** Flatten t_retraite / t_demission into one event per employee (latest date wins). */
export function buildCareerSeparationEvents(
  retraites: LegacyRetraiteRow[],
  demissions: LegacyDemissionRow[],
): CareerSeparationEvent[] {
  const byEmp = new Map<string, CareerSeparationEvent>();

  const consider = (ev: CareerSeparationEvent) => {
    if (!ev.legacyEmployeePk) return;
    const prev = byEmp.get(ev.legacyEmployeePk);
    if (!prev) {
      byEmp.set(ev.legacyEmployeePk, ev);
      return;
    }
    // Prefer a dated event; if both dated, keep lexicographically later ISO-ish string
    if (!prev.separationDate && ev.separationDate) {
      byEmp.set(ev.legacyEmployeePk, ev);
      return;
    }
    if (
      prev.separationDate &&
      ev.separationDate &&
      ev.separationDate > prev.separationDate
    ) {
      byEmp.set(ev.legacyEmployeePk, ev);
    }
  };

  for (const r of retraites) {
    consider({
      kind: 'retraite',
      legacyEmployeePk: legacyPk(r.id_employe),
      separationDate: pickDate(r.date_retraite),
    });
  }
  for (const d of demissions) {
    consider({
      kind: 'demission',
      legacyEmployeePk: legacyPk(d.id_employe),
      separationDate: pickDate(d.date_demission),
    });
  }

  return [...byEmp.values()];
}

/** UPDATE employees: separation_date + reinforce career_state / status_code=0. */
export function mapCareerSeparationEvent(
  event: CareerSeparationEvent,
  ctx: MapContext,
): { ops: SqlOp[]; applied: boolean } {
  const employeeId = ctx.getMappedId('employee', event.legacyEmployeePk);
  if (!employeeId) return { ops: [], applied: false };

  const career =
    event.kind === 'retraite' ? resolveCareerState('retraité') : resolveCareerState('démissioné');
  const now = ctx.nowIso();
  const dateSql = event.separationDate
    ? `separation_date=${sqlStr(event.separationDate)},`
    : '';

  return {
    applied: true,
    ops: [
      {
        kind: 'exec',
        sql: `UPDATE employees SET
          ${dateSql}
          career_state=${sqlStr(career)},
          status_code='0',
          updated_at=${sqlStr(now)}
        WHERE id=${sqlStr(employeeId)} AND is_deleted=0`,
      },
    ],
  };
}
