import type { AppPage } from '../features/auth/types';

/**
 * Pages hidden from navigation only (menus, tabs, home buttons, report shortcuts).
 * Pages, permissions, data and code stay intact — remove an entry to bring it back.
 * Rendement (المردودية) and décomptes (التسويات) are hidden for the first rollout so the
 * comptable is not confused; they return in a later release.
 */
export const NAV_HIDDEN_PAGES: ReadonlySet<AppPage> = new Set<AppPage>([
  'payroll-rendement',
  'payroll-decomptes',
  'reports',
]);

/** Top-level menu «مساعدة» (About + guides). Set to true to show it again. */
export const SHOW_HELP_MENU = false;

export function showInNav(page: AppPage): boolean {
  return !NAV_HIDDEN_PAGES.has(page);
}
