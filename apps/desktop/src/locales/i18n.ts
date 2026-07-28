import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from './ar.json';
import fr from './fr.json';

export type AppLanguage = 'ar' | 'fr';

export const LANGUAGE_META: Record<
  AppLanguage,
  { dir: 'rtl' | 'ltr'; fontClass: string; label: string }
> = {
  ar: { dir: 'rtl', fontClass: 'font-arabic', label: 'العربية' },
  fr: { dir: 'ltr', fontClass: 'font-latin', label: 'Français' },
};

const saved =
  (typeof localStorage !== 'undefined' &&
    (localStorage.getItem('paie.lang') as AppLanguage | null)) ||
  'ar';

void i18n.use(initReactI18next).init({
  resources: {
    ar: { translation: ar },
    fr: { translation: fr },
  },
  lng: saved,
  fallbackLng: 'ar',
  interpolation: { escapeValue: false },
  returnNull: false,
});

/** Apply document direction + font when language changes. */
export function applyDocumentLanguage(lang: AppLanguage): void {
  const meta = LANGUAGE_META[lang];
  document.documentElement.lang = lang;
  document.documentElement.dir = meta.dir;
  document.body.classList.remove('font-arabic', 'font-latin');
  document.body.classList.add(meta.fontClass);
  localStorage.setItem('paie.lang', lang);
}

export async function setAppLanguage(lang: AppLanguage): Promise<void> {
  await i18n.changeLanguage(lang);
  applyDocumentLanguage(lang);
}

// Initial DOM sync
if (typeof document !== 'undefined') {
  applyDocumentLanguage(saved);
}

export default i18n;
