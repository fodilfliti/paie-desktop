/**
 * Sidebar-style quick-edit window for a single worker, opened from the payments list.
 * Supports editing post, attendance, and profile sections directly; on close (or when
 * confirming pay changes), automatically recalculates the worker's slip in open months.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, ConfirmDialog, Icons, useFlash } from '../../components/ui';
import { queryAll } from '../../db/client';
import {
  contractPctFromIep,
  contractYearsFromIep,
  isContractEchelon,
  isWorkforceActive,
} from '@paie/shared';
import { effectiveEmpType, empTypeLabel, filiereLabel, pickArFr } from '../../lib/labels';
import { useAuth } from '../auth/types';
import { useCanEditPersonnel } from '../auth/personnelEditAccess';
import {
  confirmPayChanges,
  formatPlainPayValue,
  loadPendingPayChanges,
  type PendingPayChange,
} from '../payroll/payChanges';
import { recalcWorkerSlipsInOpenMonths } from '../payroll/payrollCalc';
import {
  closeCurrentDetailWindow,
  registerDetailBeforeClose,
  setDetailWindowTitle,
} from '../windows/detailEvents';
import {
  WorkerAttendanceDialog,
  type AttendanceDialogMode,
  type AttendanceTabKind,
} from './WorkerAttendanceDialog';
import {
  WorkerCareerDialog,
  type CareerDialogMode,
  type SidebarCareerSummary,
} from './WorkerCareerDialog';
import { WorkerCareerHistoryDialog } from './WorkerCareerHistoryDialog';
import { WorkerProfileDialog } from './WorkerProfileDialog';
import { CAREER_POSTE_NAME_SQL } from './posteSuperieur';
import { WorkerCreateStepperDialog } from './WorkerCreateStepperDialog';
import { InfoCard, InfoRow, InfoRows } from './InfoRows';

interface QuickWorkerRow {
  id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
  employment_type: string | null;
  status_code: string | null;
  career_state: string | null;
  filiere_code: string | null;
  phone: string | null;
  hire_date: string | null;
  service_name_ar: string | null;
  service_name_fr: string | null;
  payment_method_code: string | null;
  payment_name_ar: string | null;
  payment_name_fr: string | null;
}

export function WorkerQuickEditPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { nav, hasRole, user } = useAuth();
  const { flash } = useFlash();
  const canEdit = useCanEditPersonnel();
  const canEditAttendance = canEdit && !hasRole('accountant');
  const canConfirmPay = hasRole('accountant', 'admin');
  const workerId = nav.workerId ?? null;
  const runId = nav.runId ?? undefined;

  const [worker, setWorker] = useState<QuickWorkerRow | null>(null);
  const [currentCareer, setCurrentCareer] = useState<SidebarCareerSummary | null>(null);
  const [attendanceCounts, setAttendanceCounts] = useState<Record<AttendanceTabKind, number>>({
    absences: 0,
    leaves: 0,
    sick: 0,
  });
  const [rev, setRev] = useState(0);
  const [attendancePopup, setAttendancePopup] = useState<{
    kind: AttendanceTabKind;
    mode: AttendanceDialogMode;
  } | null>(null);
  const [careerPopup, setCareerPopup] = useState<CareerDialogMode | null>(null);
  const [careerHistoryOpen, setCareerHistoryOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [payApplyDialog, setPayApplyDialog] = useState<PendingPayChange | null>(null);
  const [payApplyBusy, setPayApplyBusy] = useState(false);

  const changedRef = useRef(false);

  const loadAll = useCallback(async () => {
    if (!workerId) {
      setWorker(null);
      setCurrentCareer(null);
      return;
    }
    const [wRows, cRows, aRows] = await Promise.all([
      queryAll<QuickWorkerRow>(
        `SELECT e.id, e.matricule, e.last_name_ar, e.first_name_ar, e.last_name_fr, e.first_name_fr,
                e.employment_type, e.status_code, e.career_state, e.filiere_code,
                e.phone, e.hire_date,
                s.name_ar AS service_name_ar, s.name_fr AS service_name_fr,
                pm.code AS payment_method_code, pm.name_ar AS payment_name_ar, pm.name_fr AS payment_name_fr
         FROM employees e
         LEFT JOIN ref_service s ON s.id = e.service_id AND s.is_deleted=0
         LEFT JOIN ref_payment_method pm ON pm.id = e.payment_method_id AND pm.is_deleted=0
         WHERE e.id=? AND e.is_deleted=0
         LIMIT 1`,
        [workerId],
      ),
      queryAll<SidebarCareerSummary>(
        `SELECT c.id, c.grade_id, g.name_ar AS grade_name_ar, g.name_fr AS grade_name_fr,
                ${CAREER_POSTE_NAME_SQL} AS poste_name_ar,
                c.category_no, c.echelon, c.section, c.base_index, c.echelon_index,
                c.poste_superieur_index, c.poste_superieur_id, c.effective_from, c.effective_to
         FROM employee_career c
         LEFT JOIN ref_grade g ON g.id = c.grade_id AND g.is_deleted=0
         WHERE c.employee_id=? AND c.is_deleted=0
         ORDER BY c.effective_from DESC, c.created_at DESC
         LIMIT 1`,
        [workerId],
      ),
      queryAll<{ a: number; l: number; s: number }>(
        `SELECT
           (SELECT COUNT(*) FROM employee_absences WHERE employee_id=? AND is_deleted=0) AS a,
           (SELECT COUNT(*) FROM employee_leaves WHERE employee_id=? AND is_deleted=0) AS l,
           (SELECT COUNT(*) FROM employee_sick_leaves WHERE employee_id=? AND is_deleted=0) AS s`,
        [workerId, workerId, workerId],
      ),
    ]);
    const w = wRows[0] ?? null;
    setWorker(w);
    setCurrentCareer(cRows[0] ?? null);
    setAttendanceCounts({
      absences: Number(aRows[0]?.a ?? 0),
      leaves: Number(aRows[0]?.l ?? 0),
      sick: Number(aRows[0]?.s ?? 0),
    });
    if (w) {
      const name = `${w.last_name_ar ?? ''} ${w.first_name_ar ?? ''}`.trim();
      void setDetailWindowTitle(name ? `${name} (${w.matricule ?? ''})` : t('personnel.editFile'));
    }
  }, [workerId, t]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, rev]);

  // On window close: if anything changed, recalculate the worker's slip automatically.
  useEffect(() => {
    registerDetailBeforeClose(async () => {
      if (!changedRef.current || !workerId) return;
      changedRef.current = false;
      await recalcWorkerSlipsInOpenMonths([workerId], runId);
    });
    return () => registerDetailBeforeClose(null);
  }, [workerId, runId]);

  async function promptPayApplyIfNeeded() {
    if (!canConfirmPay || !workerId) return;
    const l: 'ar' | 'fr' = lang?.startsWith('fr') ? 'fr' : 'ar';
    const list = await loadPendingPayChanges(l, [workerId]);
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

  function markChanged() {
    changedRef.current = true;
    setRev((n) => n + 1);
  }

  if (!worker) {
    return (
      <div className="flex h-full items-center justify-center p-4 text-sm text-ink-muted">
        {t('common.loading')}
      </div>
    );
  }

  return (
    <div className="personnel-sidebar flex h-full flex-col overflow-auto bg-desk-sunken p-2 text-[14px]">
      <div className="space-y-2">
      <div className="rounded-sm border border-strong bg-desk-raised px-2 py-2">
        <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[14px] font-extrabold text-navy">
            {worker.last_name_ar} {worker.first_name_ar}
          </div>
          <div className="font-mono text-[12px] font-bold text-navy">
            {worker.matricule ?? '—'}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1">
          <Button icon={Icons.view} variant="secondary" onClick={() => setProfileOpen(true)}>
            {t('personnel.viewFile')}
          </Button>
          {canEdit && (
            <Button icon={Icons.edit} variant="primary" onClick={() => setEditOpen(true)}>
              {t('personnel.editFile')}
            </Button>
          )}
          <Button
            icon={Icons.cancel}
            variant="secondary"
            onClick={() => void closeCurrentDetailWindow()}
          >
            {t('common.closeWindow')}
          </Button>
        </div>
        </div>
      </div>

      <InfoCard title={t('personnel.status')}>
        <InfoRows>
          <InfoRow
            label={t('personnel.status')}
            value={isWorkforceActive(worker.status_code) ? t('personnel.active') : t('personnel.archived')}
          />
          <InfoRow
            label={t('personnel.employmentType')}
            value={empTypeLabel(effectiveEmpType(worker.employment_type, worker.filiere_code), lang)}
          />
          <InfoRow label={t('personnel.filiere')} value={filiereLabel(worker.filiere_code, lang)} />
          <InfoRow
            label={t('personnel.service')}
            value={pickArFr(lang, worker.service_name_ar, worker.service_name_fr)}
          />
          <InfoRow label={t('personnel.hireDate')} value={(worker.hire_date || '—').slice(0, 10)} mono />
          <InfoRow label={t('personnel.phone')} value={worker.phone || '—'} mono />
          <InfoRow
            label={t('personnel.paymentChannel')}
            value={
              worker.payment_method_code
                ? `${worker.payment_method_code}${
                    pickArFr(lang, worker.payment_name_ar, worker.payment_name_fr) !== '—'
                      ? ` — ${pickArFr(lang, worker.payment_name_ar, worker.payment_name_fr)}`
                      : ''
                  }`
                : t('personnel.paymentChannelNone')
            }
          />
        </InfoRows>
      </InfoCard>

      <InfoCard
        title={t('personnel.currentPost')}
        actions={
          <>
            <Button
              icon={Icons.list}
              variant="ghost"
              title={t('personnel.viewList')}
              onClick={() => setCareerHistoryOpen(true)}
            >
              {t('personnel.viewList')}
            </Button>
            {canEdit && (
              <>
                <Button icon={Icons.add} variant="secondary" onClick={() => setCareerPopup('upgrade')}>
                  {t('personnel.upgradePost')}
                </Button>
                {currentCareer && (
                  <Button icon={Icons.edit} variant="primary" onClick={() => setCareerPopup('edit')}>
                    {t('personnel.editCurrentPost')}
                  </Button>
                )}
              </>
            )}
          </>
        }
      >
        {currentCareer ? (
          <InfoRows>
            <InfoRow
              label={t('personnel.careerGrade')}
              value={pickArFr(lang, currentCareer.grade_name_ar, currentCareer.grade_name_fr)}
            />
            {currentCareer.poste_superieur_index != null &&
              currentCareer.poste_superieur_index > 0 && (
                <InfoRow
                  label={t('personnel.careerPoste')}
                  value={currentCareer.poste_name_ar || `${currentCareer.poste_superieur_index}`}
                />
              )}
            <InfoRow label={t('personnel.careerCategory')} value={currentCareer.category_no ?? '—'} mono />
            <InfoRow
              label={t('personnel.careerEchelon')}
              value={
                isContractEchelon(currentCareer.echelon)
                  ? t('personnel.careerEchelonContract')
                  : (currentCareer.echelon ?? '—')
              }
              mono
            />
            {currentCareer.section ? (
              <InfoRow label={t('personnel.careerSection')} value={currentCareer.section} />
            ) : null}
            <InfoRow label={t('personnel.careerBaseIndex')} value={currentCareer.base_index ?? '—'} mono />
            {isContractEchelon(currentCareer.echelon) ? (
              <InfoRow
                label={t('personnel.careerContractYears')}
                value={
                  <span dir="ltr">
                    {contractYearsFromIep(currentCareer.echelon_index)} (
                    {contractPctFromIep(currentCareer.echelon_index).toLocaleString(lang, {
                      maximumFractionDigits: 2,
                    })}
                    %)
                  </span>
                }
                mono
              />
            ) : (
              <InfoRow
                label={t('personnel.careerEchelonIndex')}
                value={currentCareer.echelon_index ?? '—'}
                mono
              />
            )}
            {currentCareer.poste_superieur_index != null &&
              currentCareer.poste_superieur_index > 0 && (
                <InfoRow
                  label={t('personnel.careerPsIndex')}
                  value={currentCareer.poste_superieur_index}
                  mono
                />
              )}
            {!isContractEchelon(currentCareer.echelon) && (
              <InfoRow
                label={t('personnel.careerTotalIndex')}
                value={
                  (currentCareer.base_index ?? 0) +
                  (currentCareer.echelon_index ?? 0) +
                  (currentCareer.poste_superieur_index ?? 0)
                }
                mono
                emphasize
              />
            )}
            <InfoRow
              label={t('personnel.careerFrom')}
              value={(currentCareer.effective_from || '').slice(0, 10) || '—'}
              mono
            />
          </InfoRows>
        ) : (
          <p className="px-2 py-1.5 text-ink-muted">—</p>
        )}
      </InfoCard>

      <InfoCard title={`${t('personnel.tabAbsences')} · ${t('personnel.tabLeaves')} · ${t('personnel.tabSick')}`}>
        <div className="divide-y divide-desk">
        {(
          [
            { kind: 'absences', icon: Icons.absences, label: t('personnel.tabAbsences') },
            { kind: 'leaves', icon: Icons.leaves, label: t('personnel.tabLeaves') },
            { kind: 'sick', icon: Icons.sick, label: t('personnel.tabSick') },
          ] as const
        ).map((item) => {
          const ItemIcon = item.icon;
          return (
            <div key={item.kind} className="flex items-center gap-2 bg-desk-raised px-2 py-1.5">
              <ItemIcon className="h-4 w-4 shrink-0 text-navy" aria-hidden />
              <span className="font-extrabold text-ink">{item.label}</span>
              <span className="rounded-sm border border-strong bg-desk-header px-1.5 font-mono font-extrabold text-ink-secondary">
                {attendanceCounts[item.kind]}
              </span>
              <div className="ms-auto flex gap-1">
                <Button
                  icon={Icons.list}
                  variant="ghost"
                  onClick={() => setAttendancePopup({ kind: item.kind, mode: 'list' })}
                >
                  {t('personnel.viewList')}
                </Button>
                {canEditAttendance && (
                  <Button
                    icon={Icons.add}
                    variant="primary"
                    onClick={() => setAttendancePopup({ kind: item.kind, mode: 'add' })}
                  >
                    {t('common.add')}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
        </div>
      </InfoCard>
      </div>

      <WorkerAttendanceDialog
        open={attendancePopup !== null}
        initialKind={attendancePopup?.kind ?? 'absences'}
        initialMode={attendancePopup?.mode ?? 'add'}
        worker={worker}
        canEdit={canEditAttendance}
        onClose={() => {
          setAttendancePopup(null);
          markChanged();
        }}
      />
      <WorkerCareerHistoryDialog
        open={careerHistoryOpen}
        worker={worker}
        canEdit={canEdit}
        onClose={() => setCareerHistoryOpen(false)}
        onUpgrade={() => setCareerPopup('upgrade')}
        onEditCurrent={() => setCareerPopup('edit')}
        onChanged={() => {
          markChanged();
          void promptPayApplyIfNeeded();
        }}
      />
      <WorkerCareerDialog
        open={careerPopup !== null}
        mode={careerPopup ?? 'upgrade'}
        worker={worker}
        current={currentCareer}
        canEdit={canEdit}
        onClose={() => setCareerPopup(null)}
        onSaved={() => {
          markChanged();
          flash(t('personnel.saved'));
          void promptPayApplyIfNeeded();
        }}
      />
      <WorkerCreateStepperDialog
        open={editOpen && !!worker}
        workerId={worker?.id ?? null}
        canEdit={canEdit}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          markChanged();
          flash(t('personnel.saved'));
          void promptPayApplyIfNeeded();
        }}
      />
      <WorkerProfileDialog
        open={profileOpen}
        worker={worker}
        canEdit={canEdit}
        onClose={() => setProfileOpen(false)}
        onEdit={() => {
          setProfileOpen(false);
          setEditOpen(true);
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
                        {lang?.startsWith('fr') ? d.label_fr : d.label_ar}:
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
    </div>
  );
}
