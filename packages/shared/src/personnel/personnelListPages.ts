/**
 * A4 portrait RH roster pages.
 * Letterhead + table header leave room for these data rows on one sheet.
 * Lists with a subtitle or filter line keep a slightly lower count.
 */
export const PERSONNEL_LIST_ROWS_PER_PAGE = 30;
export const PERSONNEL_LIST_ROWS_PER_PAGE_SUB = 28;
export const PERSONNEL_LIST_ROWS_PER_PAGE_FILTER = 27;

export function chunkPersonnelListRows<T>(
  rows: readonly T[],
  size: number = PERSONNEL_LIST_ROWS_PER_PAGE,
): T[][] {
  if (rows.length === 0) return [[]];
  const pages: T[][] = [];
  for (let i = 0; i < rows.length; i += size) {
    pages.push(rows.slice(i, i + size));
  }
  return pages;
}

export function personnelListPageClass(last: boolean): string {
  return last ? 'page' : 'page break';
}
