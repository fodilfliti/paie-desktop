/**
 * Amount-in-words line for Arabic/French print HTML.
 * FastReport keeps label and words as separate memos; a leading ":" in the
 * Arabic label breaks Unicode bidi and parks the phrase on the wrong side.
 */

export function normalizeAmountWordsLabel(label: string, locale: 'ar' | 'fr'): string {
  const t = label.trim();
  if (locale === 'fr') return t.endsWith(':') ? t : `${t} :`;
  // Move leading colon to the end (next to the amount, which sits to the left in RTL).
  if (t.startsWith(':') || t.startsWith('：')) {
    return `${t.replace(/^[:：]\s*/, '').trim()} :`;
  }
  if (!t.endsWith(':')) return `${t} :`;
  return t;
}

/** Label on the inline-start side (right in RTL, left in LTR); amount fills the rest. */
export function amountWordsLineHtml(
  label: string,
  words: string,
  locale: 'ar' | 'fr',
  esc: (s: string) => string,
): string {
  const lab = normalizeAmountWordsLabel(label, locale);
  return `<div class="words" dir="${locale === 'fr' ? 'ltr' : 'rtl'}"><span class="words-lab">${esc(lab)}</span><strong class="words-amt">${esc(words)}</strong></div>`;
}

/** Shared CSS fragment for `.words` (append into print stylesheets). */
export const AMOUNT_WORDS_CSS = `
.words {
  display: flex;
  flex-direction: row;
  align-items: baseline;
  gap: 0.35em;
  font-weight: 700;
}
.words-lab { flex-shrink: 0; white-space: nowrap; }
.words-amt { flex: 1; min-width: 0; }
/* Arabic amount in words: +4px over the report's own .words size (child em = parent size). */
.words[dir="rtl"] > * { font-size: calc(1em + 4px); }
`;
