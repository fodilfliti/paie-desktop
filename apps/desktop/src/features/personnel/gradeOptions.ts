import { queryAll } from '../../db/client';

export interface GradeOption {
  id: string;
  name_ar: string;
  name_fr: string | null;
}

export interface GradeOptions {
  list: GradeOption[];
  /** Any grade id → the id shown for its name (duplicates collapse onto the most-used code). */
  alias: Map<string, string>;
}

export const EMPTY_GRADE_OPTIONS: GradeOptions = { list: [], alias: new Map() };

interface GradeUsageRow extends GradeOption {
  code: string | null;
  uses: number;
}

function nameKey(name: string | null | undefined): string {
  return (name ?? '').trim().replace(/\s+/g, ' ');
}

/**
 * Entry dropdowns only. Report filters keep raw ids: several ref_grade codes share one
 * name_ar (Paradox 067/068/073, seeded G01–G34), and workers stay on their original id.
 */
export async function loadGradeOptions(): Promise<GradeOptions> {
  const rows = await queryAll<GradeUsageRow>(
    `SELECT g.id, g.code, g.name_ar, g.name_fr,
            (SELECT COUNT(DISTINCT c.employee_id) FROM employee_career c
              WHERE c.grade_id = g.id AND c.is_deleted = 0) AS uses
       FROM ref_grade g
      WHERE g.is_deleted = 0`,
  );
  const groups = new Map<string, GradeUsageRow[]>();
  for (const r of rows) {
    const key = nameKey(r.name_ar) || r.id;
    const arr = groups.get(key);
    if (arr) arr.push(r);
    else groups.set(key, [r]);
  }
  const alias = new Map<string, string>();
  const picked: { row: GradeUsageRow; uses: number }[] = [];
  for (const members of groups.values()) {
    members.sort(
      (a, b) =>
        Number(b.uses ?? 0) - Number(a.uses ?? 0) ||
        (a.code ?? '').localeCompare(b.code ?? '', undefined, { numeric: true }),
    );
    const keep = members[0]!;
    const total = members.reduce((s, m) => s + Number(m.uses ?? 0), 0);
    const nameFr = members.find((m) => nameKey(m.name_fr))?.name_fr ?? null;
    for (const m of members) alias.set(m.id, keep.id);
    picked.push({ row: { ...keep, name_fr: keep.name_fr || nameFr }, uses: total });
  }
  picked.sort(
    (a, b) => b.uses - a.uses || nameKey(a.row.name_ar).localeCompare(nameKey(b.row.name_ar), 'ar'),
  );
  return {
    list: picked.map(({ row }) => ({ id: row.id, name_ar: nameKey(row.name_ar), name_fr: row.name_fr })),
    alias,
  };
}

export function gradeSelectValue(opts: GradeOptions, gradeId: string | null | undefined): string {
  if (!gradeId) return '';
  return opts.alias.get(gradeId) ?? gradeId;
}
