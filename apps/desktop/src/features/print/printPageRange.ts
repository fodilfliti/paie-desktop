/**
 * Page-range parsing and HTML `.page` filtering for PrintPreviewPage.
 * Supports specs like "1-5,7" or "2, 4-6". Empty string means all pages.
 */

import { stampPrintPageNumbers } from '@paie/shared';

export interface PageRangeResult {
  pages: Set<number> | null;
  error: 'invalid' | 'outOfRange' | null;
}

/**
 * Parse a page range string (e.g. "1-5,7") against `totalPages`.
 * Returns `pages: null` when `spec` is empty (meaning all pages).
 */
export function parsePageRange(spec: string, totalPages: number): PageRangeResult {
  const trimmed = spec.trim();
  if (!trimmed) return { pages: null, error: null };

  // Accept ASCII comma, Arabic comma (،), or semicolon as separators.
  const parts = trimmed.split(/[,،;]+/);
  const pages = new Set<number>();

  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) continue;

    const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(part);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) {
        return { pages: null, error: 'invalid' };
      }
      if (totalPages > 0 && end > totalPages) {
        return { pages: null, error: 'outOfRange' };
      }
      for (let p = start; p <= end; p++) pages.add(p);
      continue;
    }

    const singleMatch = /^(\d+)$/.exec(part);
    if (singleMatch) {
      const n = Number(singleMatch[1]);
      if (!Number.isInteger(n) || n < 1) {
        return { pages: null, error: 'invalid' };
      }
      if (totalPages > 0 && n > totalPages) {
        return { pages: null, error: 'outOfRange' };
      }
      pages.add(n);
      continue;
    }

    return { pages: null, error: 'invalid' };
  }

  if (pages.size === 0) return { pages: null, error: 'invalid' };
  return { pages, error: null };
}

export interface FilteredPagesHtml {
  html: string;
  totalPages: number;
  selectedCount: number;
  error: 'invalid' | 'outOfRange' | null;
}

/**
 * Filter `.page` elements in a report HTML document according to `spec`.
 * Keeps the document untouched when `spec` is empty or the report has ≤ 1 `.page`.
 */
export function filterHtmlPages(html: string, spec: string): FilteredPagesHtml {
  if (!html) return { html: '', totalPages: 0, selectedCount: 0, error: null };

  // Stamp original page numbers (e.g. 3 / 7, 4 / 7) BEFORE removing unselected pages.
  // `stampPrintPageNumbers` is idempotent (`data-ojor-pn-stamped`), so `preparePrintHtml`
  // will keep these original numbers intact during preview and print.
  const stampedHtml = stampPrintPageNumbers(html);

  const parser = new DOMParser();
  const doc = parser.parseFromString(stampedHtml, 'text/html');
  const pageEls = Array.from(doc.querySelectorAll('.page'));
  const totalPages = pageEls.length;

  if (totalPages <= 1 || !spec.trim()) {
    return { html, totalPages, selectedCount: totalPages, error: null };
  }

  const parsed = parsePageRange(spec, totalPages);
  if (parsed.error || !parsed.pages) {
    return { html, totalPages, selectedCount: 0, error: parsed.error };
  }

  const kept: Element[] = [];
  pageEls.forEach((el, idx) => {
    const pageNo = idx + 1;
    if (parsed.pages!.has(pageNo)) {
      kept.push(el);
    } else {
      el.remove();
    }
  });

  // Avoid a trailing blank page if the last kept page had a forced page-break class.
  const lastKept = kept[kept.length - 1];
  if (lastKept) {
    lastKept.classList.remove('break');
  }

  const outHtml = `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
  return {
    html: outHtml,
    totalPages,
    selectedCount: kept.length,
    error: null,
  };
}
