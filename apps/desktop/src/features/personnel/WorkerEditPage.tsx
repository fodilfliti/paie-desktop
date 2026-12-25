/**
 * Worker edit window — same 6-step stepper as create, pre-filled, free step jumps.
 * Replaces the old all-sections dossier page.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog, PageFrame, useFlash } from '../../components/ui';
import { useAuth } from '../auth/types';
import { useCanEditPersonnel } from '../auth/personnelEditAccess';
import {
  confirmPayChanges,
  formatPlainPayValue,
  loadPendingPayChanges,
  type PendingPayChange,
} from '../payroll/payChanges';
import {
  closeCurrentDetailWindow,
  isDetailWindow,
  notifyDataChanged,
} from '../windows/detailEvents';
import { WorkerCreateStepperDialog } from './WorkerCreateStepperDialog';

export function WorkerEditPage() {
  const { t, i18n } = useTranslation();
  const { user, nav, go, hasRole } = useAuth();
  const canEdit = useCanEditPersonnel();
  const canConfirmPay = hasRole('admin', 'accountant');
  const { flash } = useFlash();
  const id = nav.workerId ?? null;
  const [payApplyDialog, setPayApplyDialog] = useState<PendingPayChange | null>(null);
  const [payApplyBusy, setPayApplyBusy] = useState(false);

  function close() {
    if (isDetailWindow()) void closeCurrentDetailWindow();
    else go({ page: 'personnel', workerId: id ?? undefined });
  }

  async function promptPayApplyIfNeeded() {
    if (!canConfirmPay || !id) return;
    const lang: 'ar' | 'fr' = i18n.language?.startsWith('fr') ? 'fr' : 'ar';
    const list = await loadPendingPayChanges(lang, [id]);
    if (list[0]) setPayApplyDialog(list[0]);
  }

  async function confirmPayApplyNow() {
    if (!payApplyDialog || !user) return;
    setPayApplyBusy(true);
    try {
      await confirmPayChanges([payApplyDialog.employeeId], user.username);
      setPayApplyDialog(null);
      flash(t('payPending.appliedNow'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setPayApplyBusy(false);
    }
  }

  if (!id) {
    return (
      <PageFrame title={t('personnel.title')}>
        <p className="p-3 text-admin-400">{t('personnel.selectHint')}</p>
      </PageFrame>
    );
  }

  return (
    <>
      <WorkerCreateStepperDialog
        open
        embedded
        workerId={id}
        canEdit={canEdit}
        onClose={close}
        onSaved={() => {
          flash(t('personnel.saved'));
          notifyDataChanged('employees', id);
          void promptPayApplyIfNeeded();
        }}
      />
      <ConfirmDialog
        open={!!payApplyDialog}
        title={t('payPending.applyDialogTitle')}
        confirmLabel={payApplyBusy ? t('common.loading') : t('payPending.applyNow')}
        cancelLabel={t('payPending.keepLater')}
        onCancel={() => setPayApplyDialog(null)}
        onConfirm={() => void confirmPayApplyNow()}
        message={
          payApplyDialog ? (
            <span className="block space-y-2 text-ink">
              <span className="block">{t('payPending.applyDialogPrompt')}</span>
              <ul className="space-y-0.5 rounded-sm border border-desk bg-desk p-2 text-[13px]">
                {payApplyDialog.diffs.map((d) => {
                  const before =
                    d.beforeText ?? formatPlainPayValue(d.key, d.before, t as (k: string) => string);
                  const after =
                    d.afterText ?? formatPlainPayValue(d.key, d.after, t as (k: string) => string);
                  return (
                    <li key={d.key}>
                      <span className="font-medium">
                        {i18n.language?.startsWith('fr') ? d.label_fr : d.label_ar}:
                      </span>{' '}
                      <span className="font-mono text-ink-muted">{before}</span>
                      {' → '}
                      <span className="font-mono font-semibold text-[var(--warning)]">{after}</span>
                    </li>
                  );
                })}
              </ul>
            </span>
          ) : null
        }
      />
    </>
  );
}
