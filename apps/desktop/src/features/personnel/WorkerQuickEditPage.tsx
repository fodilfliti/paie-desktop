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
import {
  WORKER_SECTION_TITLE_KEYS,
  WorkerSectionDialog,
  type WorkerSectionKind,
} from './WorkerSectionDialog';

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
  const [sectionPopup, setSectionPopup] = useState<WorkerSectionKind | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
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
    <div className="personnel-sidebar flex h-full flex-col overflow-auto bg-desk-raised p-3 text-[14px]">
      <div className="mb-2 flex items-start justify-between gap-2 border-b border-desk pb-2">
        <div className="min-w-0">
          <div className="truncate text-[14px] font-extrabold text-navy">
            {worker.last_name_ar} {worker.first_name_ar}
          </div>
          <div className="font-mono text-[12px] font-bold text-ink-muted">
            {worker.matricule ?? '—'}
          </div>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button icon={Icons.view} variant="secondary" onClick={() => setProfileOpen(true)}>
            {t('personnel.viewFile')}
          </Button>
          <Button
            icon={Icons.cancel}
            variant="secondary"
            onClick={() => void closeCurrentDetailWindow()}
          >
            {t('common.closeWindow')}
          </Button>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-2 gap-y-1">
        <dt className="font-extrabold text-admin-500">{t('personnel.workforceFilter')}</dt>
        <dd className="font-extrabold">
          {isWorkforceActive(worker.status_code) ? t('personnel.active') : t('personnel.archived')}
        </dd>
        <dt className="font-extrabold text-admin-500">{t('personnel.employmentType')}</dt>
        <dd className="font-extrabold">
          {empTypeLabel(effectiveEmpType(worker.employment_type, worker.filiere_code), lang)}
        </dd>
        <dt className="font-extrabold text-admin-500">{t('personnel.filiere')}</dt>
        <dd className="font-extrabold">{filiereLabel(worker.filiere_code, lang)}</dd>
        <dt className="font-extrabold text-admin-500">{t('personnel.service')}</dt>
        <dd className="font-extrabold">
          {pickArFr(lang, worker.service_name_ar, worker.service_name_fr)}
        </dd>
        <dt className="font-extrabold text-admin-500">{t('personnel.hireDate')}</dt>
        <dd className="font-mono font-extrabold">{(worker.hire_date || '—').slice(0, 10)}</dd>
        <dt className="font-extrabold text-admin-500">{t('personnel.phone')}</dt>
        <dd className="font-mono font-extrabold">{worker.phone || '—'}</dd>
        <dt className="font-extrabold text-admin-500">{t('personnel.paymentChannel')}</dt>
        <dd className="font-extrabold">
          {worker.payment_method_code
            ? `${worker.payment_method_code}${
                pickArFr(lang, worker.payment_name_ar, worker.payment_name_fr) !== '—'
                  ? ` — ${pickArFr(lang, worker.payment_name_ar, worker.payment_name_fr)}`
                  : ''
              }`
            : t('personnel.paymentChannelNone')}
        </dd>
      </dl>

      <div className="mt-3 border-t border-desk pt-2.5">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-navy">{t('personnel.currentPost')}</span>
          <div className="flex flex-wrap gap-1">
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
          </div>
        </div>
        {currentCareer ? (
          <dl className="grid grid-cols-2 gap-x-2 gap-y-1">
            <dt className="font-extrabold text-admin-500">{t('personnel.careerGrade')}</dt>
            <dd className="font-extrabold">
              {pickArFr(lang, currentCareer.grade_name_ar, currentCareer.grade_name_fr)}
            </dd>
            {currentCareer.poste_superieur_index != null &&
              currentCareer.poste_superieur_index > 0 && (
                <>
                  <dt className="font-extrabold text-admin-500">{t('personnel.careerPoste')}</dt>
                  <dd className="font-extrabold">
                    {currentCareer.poste_name_ar || `${currentCareer.poste_superieur_index}`}
                  </dd>
                </>
              )}
            <dt className="font-extrabold text-admin-500">{t('personnel.careerCategory')}</dt>
            <dd className="font-mono font-extrabold">{currentCareer.category_no ?? '—'}</dd>
            <dt className="font-extrabold text-admin-500">{t('personnel.careerEchelon')}</dt>
            <dd className="font-mono font-extrabold">
              {isContractEchelon(currentCareer.echelon)
                ? t('personnel.careerEchelonContract')
                : (currentCareer.echelon ?? '—')}
            </dd>
            {currentCareer.section ? (
              <>
                <dt className="font-extrabold text-admin-500">{t('personnel.careerSection')}</dt>
                <dd className="font-extrabold">{currentCareer.section}</dd>
              </>
            ) : null}
            <dt className="font-extrabold text-admin-500">{t('personnel.careerBaseIndex')}</dt>
            <dd className="font-mono font-extrabold">{currentCareer.base_index ?? '—'}</dd>
            {isContractEchelon(currentCareer.echelon) ? (
              <>
                <dt className="font-extrabold text-admin-500">
                  {t('personnel.careerContractYears')}
                </dt>
                <dd className="font-mono font-extrabold">
                  <span dir="ltr">
                    {contractYearsFromIep(currentCareer.echelon_index)} (
                    {contractPctFromIep(currentCareer.echelon_index).toLocaleString(lang, {
                      maximumFractionDigits: 2,
                    })}
                    %)
                  </span>
                </dd>
              </>
            ) : (
              <>
                <dt className="font-extrabold text-admin-500">{t('personnel.careerEchelonIndex')}</dt>
                <dd className="font-mono font-extrabold">{currentCareer.echelon_index ?? '—'}</dd>
              </>
            )}
            {currentCareer.poste_superieur_index != null &&
              currentCareer.poste_superieur_index > 0 && (
                <>
                  <dt className="font-extrabold text-admin-500">{t('personnel.careerPsIndex')}</dt>
                  <dd className="font-mono font-extrabold">{currentCareer.poste_superieur_index}</dd>
                </>
              )}
            {!isContractEchelon(currentCareer.echelon) && (
              <>
                <dt className="font-extrabold text-navy">{t('personnel.careerTotalIndex')}</dt>
                <dd className="font-mono font-extrabold text-navy">
                  {(currentCareer.base_index ?? 0) +
                    (currentCareer.echelon_index ?? 0) +
                    (currentCareer.poste_superieur_index ?? 0)}
                </dd>
              </>
            )}
            <dt className="font-extrabold text-admin-500">{t('personnel.careerFrom')}</dt>
            <dd className="font-mono font-extrabold">
              {(currentCareer.effective_from || '').slice(0, 10)}
            </dd>
          </dl>
        ) : (
          <p className="text-admin-400">—</p>
        )}
      </div>

      <div className="mt-3 divide-y divide-desk border-y border-desk">
        {(
          [
            { kind: 'absences', icon: Icons.absences, label: t('personnel.tabAbsences') },
            { kind: 'leaves', icon: Icons.leaves, label: t('personnel.tabLeaves') },
            { kind: 'sick', icon: Icons.sick, label: t('personnel.tabSick') },
          ] as const
        ).map((item) => {
          const ItemIcon = item.icon;
          return (
            <div key={item.kind} className="flex items-center gap-2 py-1.5">
              <ItemIcon className="h-4 w-4 shrink-0 text-navy" aria-hidden />
              <span className="font-extrabold text-ink">{item.label}</span>
              <span className="rounded-sm border border-desk bg-desk-chrome px-1.5 font-mono font-extrabold text-ink-secondary">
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
                {canEdit && (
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

      <div className="mt-2.5">
        <div className="mb-1.5 text-[11px] font-medium text-admin-500">
          {t('personnel.editFile')}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'names', icon: Icons.identity },
              { id: 'status', icon: Icons.posts },
              { id: 'contact', icon: Icons.contact },
              { id: 'payment', icon: Icons.banks },
              { id: 'family', icon: Icons.workers },
              { id: 'dates', icon: Icons.month },
              { id: 'admin', icon: Icons.codes },
            ] as const
          ).map((sec) => (
            <Button
              key={sec.id}
              icon={sec.icon}
              variant="secondary"
              onClick={() => setSectionPopup(sec.id)}
            >
              {t(WORKER_SECTION_TITLE_KEYS[sec.id])}
            </Button>
          ))}
        </div>
      </div>

      <WorkerAttendanceDialog
        open={attendancePopup !== null}
        initialKind={attendancePopup?.kind ?? 'absences'}
        initialMode={attendancePopup?.mode ?? 'add'}
        worker={worker}
        canEdit={canEdit}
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
      <WorkerSectionDialog
        open={sectionPopup !== null}
        section={sectionPopup ?? 'names'}
        worker={worker}
        canEdit={canEdit}
        onClose={() => setSectionPopup(null)}
        onSaved={() => {
          markChanged();
          flash(t('personnel.saved'));
          void promptPayApplyIfNeeded();
        }}
      />
      <WorkerProfileDialog
        open={profileOpen}
        worker={worker}
        onClose={() => setProfileOpen(false)}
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
