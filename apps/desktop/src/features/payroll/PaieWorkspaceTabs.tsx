/**
 * Shared Paie workspace tabs — monthly payroll / rendement / decomptes.
 * Windows document-area pattern: one workspace, switch views via TabStrip (not Back buttons).
 */
import { useTranslation } from 'react-i18next';
import { TabStrip } from '../../components/ui';
import { useAuth } from '../auth/types';
import type { AppPage } from '../auth/types';
import { showInNav } from '../../config/navVisibility';

export type PaieTabId = 'payroll' | 'payroll-rendement' | 'payroll-decomptes';

const TAB_PAGES: PaieTabId[] = ['payroll', 'payroll-rendement', 'payroll-decomptes'];

export function isPaieWorkspacePage(page: string): page is PaieTabId {
  return (TAB_PAGES as string[]).includes(page);
}

export function PaieWorkspaceTabs({ active }: { active: PaieTabId }) {
  const { t } = useTranslation();
  const { go, canAccess } = useAuth();

  const tabs = TAB_PAGES.filter(
    (id) => id === active || (canAccess(id as AppPage) && showInNav(id as AppPage)),
  ).map((id) => ({
    id,
    label:
      id === 'payroll'
        ? t('payroll.tabMonthly')
        : id === 'payroll-rendement'
          ? t('payroll.tabRendement')
          : t('payroll.tabDecomptes'),
  }));

  if (tabs.length <= 1) return null;

  return (
    <TabStrip
      tabs={tabs}
      value={active}
      onChange={(id) => go({ page: id })}
    />
  );
}
