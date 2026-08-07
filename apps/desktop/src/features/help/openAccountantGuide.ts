/** Bundled accountant guides under `public/guides/`. */
export type AccountantGuideLang = 'ar' | 'fr';

const GUIDE_FILES: Record<AccountantGuideLang, string> = {
  ar: 'OjorDesk-comptable-ar.pdf',
  fr: 'OjorDesk-comptable-fr.pdf',
};

export function accountantGuideUrl(lang: AccountantGuideLang): string {
  const base = import.meta.env.BASE_URL || '/';
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}guides/${GUIDE_FILES[lang]}`;
}

/** Open the accountant PDF in a new window (WebView2 / browser PDF viewer). */
export function openAccountantGuide(lang: AccountantGuideLang): void {
  window.open(accountantGuideUrl(lang), '_blank', 'noopener,noreferrer');
}
