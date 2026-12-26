import { isPlaceholderGradeName } from '@paie/shared';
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
  max_cat: number | null;
}

function cleanDisplay(name: string | null | undefined): string {
  return (name ?? '')
    .replace(/\u0640+/g, '')
    .trim()
    .replace(/\s+/g, ' ');
}

function groupKey(name: string | null | undefined): string {
  return cleanDisplay(name)
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');
}

function arabicQualityScore(raw: string): number {
  let score = 0;
  if (!raw.includes('\u0640')) score += 4;
  if (/[أإآ]/.test(raw)) score += 2;
  if (raw.includes('ة')) score += 1;
  return score;
}

/**
 * Algerian civil service (الوظيف العمومي — Décret 08-04 / 08-05 / 11-334) corps order:
 * 0: الإدارة العامة (Administration générale)
 * 1: الإعلام الآلي (Informatique)
 * 2: التقنيون والمواصلات (Technique & transmissions)
 * 3: العمال المهنيون والسائقون والحراس (OP / Conducteurs / Appariteurs / Gardiens)
 * 4: أسلاك أخرى (Autres corps)
 */
function corpsOrder(normalized: string): number {
  if (/اعلام الي|اعلام ا|معلوماتي/.test(normalized)) return 1;
  if (/متصرف|ملحق|محاسب|كاتب|عون اداره|عون مكتب|عون حفظ|وثائقي|ارشيفي|مترجم|مساعده اجتماعيه|محلل/.test(normalized)) {
    return 0;
  }
  if (/مهندس|مفتش|تقني|مواصلات|استغلال|مخبر|رئيس فرقه|عون عامل/.test(normalized)) return 2;
  if (/عامل مهني|سائق|حارس|حاجب|منظف|بستاني|طباخ/.test(normalized)) return 3;
  return 4;
}

/** Estimated hierarchical rank (higher = more senior) when no category_no is recorded yet. */
function inferredRank(normalized: string): number {
  let base = 5;
  if (/مستشار|مفتش عام|مهندس رئيس/.test(normalized)) base = 16;
  else if (/مهندس دوله|متصرف مستشار|مترجم رئيس/.test(normalized)) base = 13;
  else if (/متصرف|مفتش|مهندس|محلل|وثائقي|ارشيفي/.test(normalized)) base = 12;
  else if (/تقني سامي|ملحق|مساعده اجتماعيه/.test(normalized)) base = 10;
  else if (/تقني|مساعد تقني|محاسب|رئيس فرقه/.test(normalized)) base = 8;
  else if (/كاتب|عون اداره|عون استغلال|عون مكتب|عون حفظ/.test(normalized)) base = 6;
  else if (/عون عامل|سائق|عامل مهني/.test(normalized)) base = 4;
  else if (/حارس|حاجب/.test(normalized)) base = 2;

  if (/رئيسي|رئيس/.test(normalized)) base += 1.5;
  if (/ممتاز|سامي/.test(normalized)) base += 1;
  if (/خارج الصنف/.test(normalized)) base += 2;
  if (/مستوي الثالث|مستوى الثالث|صنف 3/.test(normalized)) base += 1;
  else if (/مستوي الثاني|مستوى الثاني|صنف 2/.test(normalized)) base += 0.5;
  return base;
}

/**
 * Entry dropdowns only. Report filters keep raw ids: several ref_grade codes share one
 * name_ar (Paradox 067/068/073, seeded G01–G34), and workers stay on their original id.
 */
export async function loadGradeOptions(): Promise<GradeOptions> {
  const rows = await queryAll<GradeUsageRow>(
    `SELECT g.id, g.code, g.name_ar, g.name_fr,
            (SELECT COUNT(DISTINCT c.employee_id) FROM employee_career c
              WHERE c.grade_id = g.id AND c.is_deleted = 0) AS uses,
            (SELECT MAX(c.category_no) FROM employee_career c
              WHERE c.grade_id = g.id AND c.is_deleted = 0) AS max_cat
       FROM ref_grade g
      WHERE g.is_deleted = 0`,
  );
  const groups = new Map<string, GradeUsageRow[]>();
  for (const r of rows) {
    if (isPlaceholderGradeName(r.name_ar)) continue;
    const key = groupKey(r.name_ar) || r.id;
    const arr = groups.get(key);
    if (arr) arr.push(r);
    else groups.set(key, [r]);
  }
  const alias = new Map<string, string>();
  const picked: { row: GradeUsageRow; label: string; corps: number; rank: number }[] = [];
  for (const [key, members] of groups.entries()) {
    members.sort(
      (a, b) =>
        Number(b.uses ?? 0) - Number(a.uses ?? 0) ||
        (a.code ?? '').localeCompare(b.code ?? '', undefined, { numeric: true }),
    );
    const keep = members[0]!;
    const nameFr = members.find((m) => cleanDisplay(m.name_fr))?.name_fr ?? null;
    const bestLabelRow = [...members].sort(
      (a, b) =>
        arabicQualityScore(b.name_ar ?? '') - arabicQualityScore(a.name_ar ?? '') ||
        Number(b.uses ?? 0) - Number(a.uses ?? 0),
    )[0]!;
    const maxCat = members.reduce<number | null>(
      (acc, m) => (m.max_cat != null && (acc == null || m.max_cat > acc) ? m.max_cat : acc),
      null,
    );
    for (const m of members) alias.set(m.id, keep.id);
    picked.push({
      row: { ...keep, name_fr: keep.name_fr || nameFr },
      label: cleanDisplay(bestLabelRow.name_ar),
      corps: corpsOrder(key),
      rank: maxCat ?? inferredRank(key),
    });
  }
  picked.sort(
    (a, b) => a.corps - b.corps || b.rank - a.rank || a.label.localeCompare(b.label, 'ar'),
  );
  return {
    list: picked.map(({ row, label }) => ({ id: row.id, name_ar: label, name_fr: row.name_fr })),
    alias,
  };
}

export function gradeSelectValue(opts: GradeOptions, gradeId: string | null | undefined): string {
  if (!gradeId) return '';
  return opts.alias.get(gradeId) ?? gradeId;
}
