import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { WorkerCreateStepperDialog } from './WorkerCreateStepperDialog';
import {
  Button,
  Checkbox,
  CommandBar,
  CommandSep,
  ConfirmDialog,
  DataGrid,
  Dialog,
  isNonEmpty,
  isValidPhone,
  FilterCount,
  FilterSearch,
  PageFrame,
  SegmentedFilter,
  Select,
  SplitPane,
  StatusMsg,
  TabStrip,
  TextField,
  ToolbarMenu,
  ToolbarSelect,
  Icons,
  useFlash,
} from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import {
  effectiveEmpType,
  empTypeLabel,
  filiereLabel,
  normalizeEmpType,
  pickArFr,
} from '../../lib/labels';
import { useAuth } from '../auth/types';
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
import {
  WORKER_SECTION_TITLE_KEYS,
  WorkerSectionDialog,
  type WorkerSectionKind,
} from './WorkerSectionDialog';
import { WorkerProfileDialog } from './WorkerProfileDialog';
import { useCanEditPersonnel } from '../auth/personnelEditAccess';
import { scheduleAfterMutation } from '../sync';
import {
  CONTRACT_ECHELON,
  CONTRACT_IEP_PER_YEAR,
  contractPctFromIep,
  contractYearsFromIep,
  countChildrenForAf,
  countChildrenForMajoration,
  echelonPointsFromScale,
  isContractEchelon,
  isMaleDependentGender,
  isMarriedForAllowances,
  isWorkforceActive,
  normalizeCareerState,
  normalizeMaritalStatus,
  normalizeStatusCode,
  paymentChannelOf,
  type CategoryScaleRow,
} from '@paie/shared';
import { encodeFieldValueIfChanged, toPlainFieldValue } from '../../crypto/fieldCrypto';
import { usePayrollReport } from '../payroll/PayrollReportProvider';
import {
  confirmPayChanges,
  formatPlainPayValue,
  loadPendingPayChanges,
  type PendingPayChange,
} from '../payroll/payChanges';
import { WorkerPendingNotice } from '../payroll/WorkerPendingNotice';
import {
  closeCurrentDetailWindow,
  isDetailWindow,
  registerDetailDirtyCheck,
  setDetailWindowTitle,
} from '../windows/detailEvents';
import { openSlipWindow, openWorkerWindow } from '../windows/detailWindows';
import { useDetailWindowRefresh } from '../windows/useDetailWindowRefresh';
import type { PersonnelReportKind } from './personnelReports';
import { CAREER_POSTE_NAME_SQL, resolvePosteId } from './posteSuperieur';
import {
  PERSONNEL_LIST_REPORT_GROUPS,
  personnelReportsForListPage,
  personnelReportsForWorkerPage,
} from './personnelReports';

function isMeaningfulField(value: string | null | undefined): boolean {
  if (!isNonEmpty(value)) return false;
  const v = value!.trim();
  return v !== '—' && v !== '-' && v !== '–' && v.toUpperCase() !== 'N/A';
}

function IdentitySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-sm border border-desk bg-desk-raised p-2">
      <h3 className="mb-2 border-b border-desk pb-1 text-[13px] font-semibold text-navy">{title}</h3>
      <div className="grid gap-2 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export interface WorkerRow {
  id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
  employment_type: string | null;
  status_code: string | null;
  career_state: string | null;
  separation_date: string | null;
  filiere_code: string | null;
  phone: string | null;
  nin: string | null;
  hire_date: string | null;
  marital_status: string | null;
  spouse_unemployed: number | null;
  is_handicapped: number | null;
  regie_da?: number | null;
  children_count: number | null;
  children_over_10: number | null;
  gender: string | null;
  address: string | null;
  cnas_number: string | null;
  service_id: string | null;
  nomination_date: string | null;
  exit_code: string | null;
  budget_code: string | null;
  fonction_code: string | null;
  mutuelle_number: string | null;
  mutuelle_code: string | null;
  father_name: string | null;
  mother_name: string | null;
  name_ar_full: string | null;
  cat_sec_origine: string | null;
  aln_oc_fln: string | null;
  f_v_chahid: string | null;
  payment_method_id: string | null;
  bank_id: string | null;
  bank_account_enc: string | null;
  /** List preview join (optional). */
  payment_method_code?: string | null;
  payment_name_ar?: string | null;
  payment_name_fr?: string | null;
}

interface BankOption {
  id: string;
  code: string | null;
  abr_ar: string | null;
  abr_fr: string | null;
  payment_method_id: string | null;
  pm_code: string | null;
  pm_name_ar: string | null;
  pm_name_fr: string | null;
}

interface CareerRow {
  id: string;
  grade_id: string | null;
  category_no: number | null;
  echelon: number | null;
  section: string | null;
  base_index: number | null;
  echelon_index: number | null;
  poste_superieur_index: number | null;
  poste_superieur_id: string | null;
  effective_from: string;
  effective_to: string | null;
  _isNew?: boolean;
}

interface CategoryScaleUi {
  category_no: number;
  base_index: number;
  e1: number | null;
  e2: number | null;
  e3: number | null;
  e4: number | null;
  e5: number | null;
  e6: number | null;
  e7: number | null;
  e8: number | null;
  e9: number | null;
  e10: number | null;
  e11: number | null;
  e12: number | null;
}

interface GradeRef {
  id: string;
  name_ar: string;
  name_fr: string | null;
}

interface PosteRef {
  id: string;
  name_ar: string;
  name_fr: string | null;
  points: number;
  scale_code: string;
}

interface DepRow {
  id: string;
  full_name: string | null;
  birth_date: string | null;
  gender: string | null;
  in_school: number | null;
  relation_type: string | null;
  is_unemployed: number | null;
  is_excluded_af?: number | null;
  _isNew?: boolean;
}

interface AbsenceRow {
  id: string;
  type_code: string | null;
  date_from: string | null;
  date_to: string | null;
  days: number | null;
  reason: string | null;
  year: number | null;
  month: number | null;
  _isNew?: boolean;
}

interface SickRow {
  id: string;
  date_from: string | null;
  date_to: string | null;
  days: number | null;
  nature: string | null;
  code: string | null;
  details: string | null;
  year: number | null;
  month: number | null;
  _isNew?: boolean;
}

interface LeaveRow {
  id: string;
  leave_type: string | null;
  nature: string | null;
  interim: string | null;
  date_from: string | null;
  date_to: string | null;
  days_taken: number | null;
  days_remaining: number | null;
  total_days: number | null;
  debt_years: number | null;
  address_abroad: string | null;
  leave_year: number | null;
  _isNew?: boolean;
}

export function PersonnelListPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { go, hasRole, nav, user } = useAuth();
  const { flash } = useFlash();
  const canEdit = useCanEditPersonnel();
  const canEditAttendance = canEdit && !hasRole('accountant');
  const canConfirmPay = hasRole('accountant', 'admin');
  const canPrintPersonnel = !hasRole('accountant');
  const { openPersonnelReport } = usePayrollReport();
  const [rows, setRows] = useState<WorkerRow[]>([]);
  const [services, setServices] = useState<{ id: string; name_ar: string; name_fr: string | null }[]>(
    [],
  );
  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [serviceFilter, setServiceFilter] = useState('');
  /** Default Active — '' = All, '1' = Active, '0' = Archived */
  const [statusFilter, setStatusFilter] = useState('1');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [attendancePopup, setAttendancePopup] = useState<{
    kind: AttendanceTabKind;
    mode: AttendanceDialogMode;
  } | null>(null);
  const [attendanceCounts, setAttendanceCounts] = useState<Record<AttendanceTabKind, number>>({
    absences: 0,
    leaves: 0,
    sick: 0,
  });
  const [currentCareer, setCurrentCareer] = useState<SidebarCareerSummary | null>(null);
  const [careerPopup, setCareerPopup] = useState<CareerDialogMode | null>(null);
  const [careerHistoryOpen, setCareerHistoryOpen] = useState(false);
  const [careerRev, setCareerRev] = useState(0);
  const [sectionPopup, setSectionPopup] = useState<WorkerSectionKind | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [payApplyDialog, setPayApplyDialog] = useState<PendingPayChange | null>(null);
  const [payApplyBusy, setPayApplyBusy] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<WorkerRow | null>(null);
  const [archiveCareer, setArchiveCareer] = useState('démissioné');
  const [archiveSepDate, setArchiveSepDate] = useState('');
  const [restoreId, setRestoreId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkerRow | null>(null);
  const [selectedHasPayroll, setSelectedHasPayroll] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [createMatricule, setCreateMatricule] = useState('');
  const [createLastAr, setCreateLastAr] = useState('');
  const [createFirstAr, setCreateFirstAr] = useState('');
  const [createEmpType, setCreateEmpType] = useState('titulaire');
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedId || attendancePopup) return;
    let cancelled = false;
    void (async () => {
      const r = await queryAll<{ a: number; l: number; s: number; p: number }>(
        `SELECT
           (SELECT COUNT(*) FROM employee_absences WHERE employee_id=? AND is_deleted=0) AS a,
           (SELECT COUNT(*) FROM employee_leaves WHERE employee_id=? AND is_deleted=0) AS l,
           (SELECT COUNT(*) FROM employee_sick_leaves WHERE employee_id=? AND is_deleted=0) AS s,
           (SELECT COUNT(*) FROM payslips WHERE employee_id=? AND is_deleted=0) +
           (SELECT COUNT(*) FROM rendement_slips WHERE employee_id=? AND is_deleted=0) AS p`,
        [selectedId, selectedId, selectedId, selectedId, selectedId],
      );
      if (cancelled) return;
      setAttendanceCounts({
        absences: Number(r[0]?.a ?? 0),
        leaves: Number(r[0]?.l ?? 0),
        sick: Number(r[0]?.s ?? 0),
      });
      setSelectedHasPayroll(Number(r[0]?.p ?? 0) > 0);
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId, attendancePopup, careerRev]);

  useEffect(() => {
    if (!selectedId) {
      setCurrentCareer(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const rows = await queryAll<SidebarCareerSummary>(
        `SELECT c.id, c.grade_id, g.name_ar AS grade_name_ar, g.name_fr AS grade_name_fr,
                ${CAREER_POSTE_NAME_SQL} AS poste_name_ar,
                c.category_no, c.echelon, c.section, c.base_index, c.echelon_index,
                c.poste_superieur_index, c.poste_superieur_id, c.effective_from, c.effective_to
         FROM employee_career c
         LEFT JOIN ref_grade g ON g.id = c.grade_id AND g.is_deleted=0
         WHERE c.employee_id=? AND c.is_deleted=0
         ORDER BY c.effective_from DESC, c.created_at DESC
         LIMIT 1`,
        [selectedId],
      );
      if (!cancelled) setCurrentCareer(rows[0] ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId, careerRev]);

  // Restore list selection when returning from detail / payroll
  useEffect(() => {
    if (typeof nav.workerId === 'string' && nav.workerId) {
      setSelectedId(nav.workerId);
    }
  }, [nav.workerId]);

  async function reload() {
    const data = await queryAll<WorkerRow>(
      `SELECT e.id, e.matricule, e.last_name_ar, e.first_name_ar, e.last_name_fr, e.first_name_fr,
              e.employment_type, e.status_code, e.career_state, e.separation_date, e.filiere_code,
              e.phone, e.nin, e.hire_date, e.children_count, e.children_over_10, e.gender,
              e.address, e.cnas_number, e.service_id,
              e.payment_method_id, e.bank_id, e.bank_account_enc,
              pm.code AS payment_method_code, pm.name_ar AS payment_name_ar, pm.name_fr AS payment_name_fr
       FROM employees e
       LEFT JOIN ref_payment_method pm ON pm.id = e.payment_method_id AND pm.is_deleted=0
       WHERE e.is_deleted=0
       ORDER BY e.last_name_ar, e.first_name_ar`,
    );
    setRows(data);
    setServices(
      await queryAll(
        `SELECT id, name_ar, name_fr FROM ref_service WHERE is_deleted=0 ORDER BY name_ar, name_fr`,
      ),
    );
  }

  useEffect(() => {
    void reload();
  }, []);

  useDetailWindowRefresh(() => {
    void reload();
    setCareerRev((n) => n + 1);
  });

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (typeFilter) {
        if (effectiveEmpType(r.employment_type, r.filiere_code) !== typeFilter) return false;
      }
      if (serviceFilter && (r.service_id || '') !== serviceFilter) return false;
      if (statusFilter === '1' || statusFilter === '0') {
        if (normalizeStatusCode(r.status_code) !== statusFilter) return false;
      }
      if (!s) return true;
      const blob = [r.matricule, r.last_name_ar, r.first_name_ar, r.last_name_fr, r.first_name_fr]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return blob.includes(s);
    });
  }, [rows, q, typeFilter, serviceFilter, statusFilter]);

  const selected = filtered.find((r) => r.id === selectedId) ?? null;

  async function promptPayApplyIfNeeded(employeeId: string | null | undefined) {
    if (!canConfirmPay || !employeeId) return;
    const l: 'ar' | 'fr' = i18n.language?.startsWith('fr') ? 'fr' : 'ar';
    const list = await loadPendingPayChanges(l, [employeeId]);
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

  function openCreateDialog() {
    if (!canEdit) return;
    setCreateMatricule('');
    setCreateLastAr('');
    setCreateFirstAr('');
    setCreateEmpType('titulaire');
    setCreateError(null);
    setCreateOpen(true);
  }

  async function createWorker() {
    if (!canEdit) return;
    const mat = createMatricule.trim();
    const last = createLastAr.trim();
    const first = createFirstAr.trim();
    if (!isMeaningfulField(mat) || !isMeaningfulField(last) || !isMeaningfulField(first)) {
      setCreateError(t('personnel.createValidation'));
      return;
    }
    const dup = rows.some(
      (r) => (r.matricule || '').trim().toLowerCase() === mat.toLowerCase(),
    );
    if (dup) {
      setCreateError(t('personnel.createMatriculeExists'));
      return;
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    try {
      await runSql(
        `INSERT INTO employees (
          id, matricule, last_name_ar, first_name_ar, employment_type, status_code, career_state,
          created_at, updated_at, is_deleted, is_synced
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
        [id, mat, last, first, createEmpType || 'titulaire', '1', 'employé', now, now],
      );
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : String(e));
      return;
    }
    scheduleAfterMutation('employees', id);
    setCreateOpen(false);
    flash(t('personnel.workerCreated'));
    await reload();
    setSelectedId(id);
    void openWorkerWindow(go, id);
  }

  async function confirmDeleteWorker() {
    if (!canEdit || !deleteTarget) return;
    const chk = await queryAll<{ n: number }>(
      `SELECT
         (SELECT COUNT(*) FROM payslips WHERE employee_id=? AND is_deleted=0) +
         (SELECT COUNT(*) FROM rendement_slips WHERE employee_id=? AND is_deleted=0) AS n`,
      [deleteTarget.id, deleteTarget.id],
    );
    if (Number(chk[0]?.n ?? 0) > 0) {
      setDeleteTarget(null);
      setSelectedHasPayroll(true);
      flash(
        lang === 'fr'
          ? 'Impossible de supprimer : cet agent figure déjà dans un mois de paie.'
          : 'لا يمكن الحذف: هذا الموظف مدرج في شهر راتب سابق (استعمل الأرشفة).',
        'error',
      );
      return;
    }
    const now = new Date().toISOString();
    const wid = deleteTarget.id;
    await runSql(`UPDATE employee_career SET is_deleted=1, updated_at=?, is_synced=0 WHERE employee_id=? AND is_deleted=0`, [now, wid]);
    await runSql(`UPDATE employee_bank_accounts SET is_deleted=1, updated_at=?, is_synced=0 WHERE employee_id=? AND is_deleted=0`, [now, wid]);
    await runSql(`UPDATE employee_dependents SET is_deleted=1, updated_at=?, is_synced=0 WHERE employee_id=? AND is_deleted=0`, [now, wid]);
    await runSql(`UPDATE employee_payroll_snapshot SET is_deleted=1, updated_at=?, is_synced=0 WHERE employee_id=? AND is_deleted=0`, [now, wid]);
    await runSql(`UPDATE employees SET is_deleted=1, status_code='0', updated_at=?, is_synced=0 WHERE id=?`, [now, wid]);
    scheduleAfterMutation('employees', wid);
    setDeleteTarget(null);
    setSelectedId(null);
    flash(lang === 'fr' ? 'Agent supprimé.' : 'تم حذف الموظف.');
    await reload();
  }

  function openArchiveDialog(row: WorkerRow) {
    const career = normalizeCareerState(row.career_state);
    setArchiveCareer(career === 'employé' ? 'démissioné' : career);
    setArchiveSepDate(
      (row.separation_date || '').replace(/\//g, '-').slice(0, 10) ||
        new Date().toISOString().slice(0, 10),
    );
    setArchiveTarget(row);
  }

  async function confirmArchive() {
    if (!canEdit || !archiveTarget) return;
    if (!archiveSepDate) {
      flash(t('personnel.careerNeedSeparation'), 'error');
      return;
    }
    const now = new Date().toISOString();
    try {
      await runSql(
        `UPDATE employees SET status_code='0', career_state=?, separation_date=?,
          updated_at=?, is_synced=0 WHERE id=?`,
        [archiveCareer, archiveSepDate, now, archiveTarget.id],
      );
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
      return;
    }
    scheduleAfterMutation('employees', archiveTarget.id);
    setArchiveTarget(null);
    flash(t('personnel.workerArchived'));
    await reload();
  }

  async function confirmRestore() {
    if (!canEdit || !restoreId) return;
    const now = new Date().toISOString();
    try {
      await runSql(
        `UPDATE employees SET status_code='1', career_state='employé',
          updated_at=?, is_synced=0 WHERE id=?`,
        [now, restoreId],
      );
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
      return;
    }
    scheduleAfterMutation('employees', restoreId);
    setRestoreId(null);
    flash(t('personnel.workerRestored'));
    await reload();
  }

  return (
    <PageFrame
      title={t('personnel.title')}
      subtitle={t('personnel.subtitle')}
      command={
        <CommandBar>
          <FilterSearch placeholder={t('personnel.search')} value={q} onChange={setQ} />
          <SegmentedFilter
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { value: '', label: t('personnel.allTypes') },
              { value: 'titulaire', label: t('personnel.typeTitulaire') },
              { value: 'contractuel', label: t('personnel.typeContractuel') },
            ]}
          />
          <SegmentedFilter
            label={t('personnel.workforceFilter')}
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: '1', label: t('personnel.active') },
              { value: '0', label: t('personnel.archived') },
              { value: '', label: t('personnel.allStatuses') },
            ]}
          />
          <ToolbarSelect
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="!w-44"
            aria-label={t('personnel.allServices')}
          >
            <option value="">{t('personnel.allServices')}</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {pickArFr(lang, s.name_ar, s.name_fr)}
              </option>
            ))}
          </ToolbarSelect>
          <CommandSep />
          {canPrintPersonnel && (
            <ToolbarMenu
              icon={Icons.print}
              label={t('personnel.printMenu')}
            items={(() => {
              const byKind = new Map(
                personnelReportsForListPage().map((r) => [r.kind, r]),
              );
              return PERSONNEL_LIST_REPORT_GROUPS.flatMap((grp) => {
                const submenu = grp.kinds
                  .map((k) => byKind.get(k))
                  .filter((r): r is NonNullable<typeof r> => r != null)
                  .map((r) => ({
                    id: r.kind,
                    label: t(r.labelKey),
                    onClick: () => openPersonnelReport(r.kind),
                  }));
                if (submenu.length === 0) return [];
                return [
                  {
                    id: grp.id,
                    label: t(grp.labelKey),
                    icon: Icons[grp.iconKey],
                    submenu,
                  },
                ];
              });
            })()}
          />
          )}
          {canEdit && (
            <Button
              icon={Icons.addWorker}
              variant="primary"
              className="shrink-0 whitespace-nowrap !h-auto min-h-7 py-1"
              onClick={openCreateDialog}
            >
              {t('personnel.newWorker')}
            </Button>
          )}
          <FilterCount
            label={t('common.rowsShown')}
            shown={filtered.length}
            total={rows.length}
          />
        </CommandBar>
      }
    >
      <SplitPane
        master={
          <DataGrid
            rows={filtered}
            selectedId={selectedId}
            framed={false}
            rowNumbers
            onSelect={(r) => {
              setSelectedId(r.id);
              go({ page: 'personnel', workerId: r.id });
            }}
            onOpen={(r) => {
              setSelectedId(r.id);
              void openWorkerWindow(go, r.id);
            }}
            empty={t('personnel.empty')}
            columns={[
              {
                key: 'mat',
                header: t('personnel.colMatricule'),
                width: '90px',
                className: 'font-mono font-medium',
                cell: (r) => r.matricule,
              },
              {
                key: 'name',
                header: t('personnel.colName'),
                cell: (r) => (
                  <span className="font-medium">
                    {lang === 'ar'
                      ? `${r.last_name_ar ?? ''} ${r.first_name_ar ?? ''}`
                      : `${r.last_name_fr ?? r.last_name_ar ?? ''} ${r.first_name_fr ?? r.first_name_ar ?? ''}`}
                  </span>
                ),
              },
              {
                key: 'type',
                header: t('personnel.colType'),
                width: '90px',
                className: 'font-medium',
                cell: (r) => empTypeLabel(effectiveEmpType(r.employment_type, r.filiere_code), lang),
              },
              {
                key: 'fil',
                header: t('personnel.colFiliere'),
                width: '100px',
                className: 'font-medium',
                cell: (r) => filiereLabel(r.filiere_code, lang),
              },
              {
                key: 'act',
                header: t('common.actions'),
                width: '72px',
                stopRowClick: true,
                cell: (r) => (
                  <Button icon={Icons.open}
                    variant="link"
                    onClick={() => {
                      setSelectedId(r.id);
                      go({ page: 'personnel', workerId: r.id });
                    }}
                  >
                    {t('common.open')}
                  </Button>
                ),
              },
            ]}
          />
        }
        detail={
          <div className="personnel-sidebar flex h-full flex-col overflow-auto p-2 text-[14px]">
            {!selected ? (
              <p className="text-admin-400">{t('personnel.selectHint')}</p>
            ) : (
              <>
                <div className="mb-2 flex items-start justify-between gap-2 border-b border-desk pb-2">
                  <div className="min-w-0 text-[13px] font-semibold text-navy">
                    {selected.last_name_ar} {selected.first_name_ar}
                    <div className="font-normal text-admin-500 text-[13px]">
                      {selected.last_name_fr} {selected.first_name_fr} · {selected.matricule}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1">
                    <Button
                      icon={Icons.view}
                      variant="secondary"
                      onClick={() => setProfileOpen(true)}
                    >
                      {t('personnel.viewFile')}
                    </Button>
                    <Button icon={Icons.edit}
                      variant="primary"
                      onClick={() => void openWorkerWindow(go, selected.id)}
                    >
                      {t('personnel.editFile')}
                    </Button>
                    {hasRole('accountant', 'admin') && (
                      <Button icon={Icons.payroll}
                        variant="secondary"
                        onClick={() => go({ page: 'payroll', workerId: selected.id })}
                      >
                        {t('personnel.goPayroll')}
                      </Button>
                    )}
                    {canEdit && isWorkforceActive(selected.status_code) && (
                      <Button icon={Icons.archive} variant="warning" onClick={() => openArchiveDialog(selected)}>
                        {t('personnel.archive')}
                      </Button>
                    )}
                    {canEdit && !isWorkforceActive(selected.status_code) && (
                      <Button icon={Icons.restore} variant="successOutline" onClick={() => setRestoreId(selected.id)}>
                        {t('personnel.restore')}
                      </Button>
                    )}
                    {canEdit && !selectedHasPayroll && (
                      <Button icon={Icons.delete} variant="danger" onClick={() => setDeleteTarget(selected)}>
                        {lang === 'fr' ? 'Supprimer' : 'حذف'}
                      </Button>
                    )}
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-x-2 gap-y-1">
                  <dt className="font-extrabold text-admin-500">{t('personnel.employmentType')}</dt>
                  <dd className="font-extrabold">
                    {empTypeLabel(effectiveEmpType(selected.employment_type, selected.filiere_code), lang)}
                  </dd>
                  <dt className="font-extrabold text-admin-500">{t('personnel.filiere')}</dt>
                  <dd className="font-extrabold">{filiereLabel(selected.filiere_code, lang)}</dd>
                  <dt className="font-extrabold text-admin-500">{t('personnel.workforceFilter')}</dt>
                  <dd className="font-extrabold">
                    {isWorkforceActive(selected.status_code)
                      ? t('personnel.active')
                      : t('personnel.archived')}
                  </dd>
                  <dt className="font-extrabold text-admin-500">{t('personnel.phone')}</dt>
                  <dd className="font-extrabold">{selected.phone}</dd>
                  <dt className="font-extrabold text-admin-500">{t('personnel.cnas')}</dt>
                  <dd className="font-extrabold">{selected.cnas_number}</dd>
                  <dt className="font-extrabold text-admin-500">{t('personnel.paymentBank')}</dt>
                  <dd className="font-extrabold">
                    {selected.payment_method_code
                      ? `${selected.payment_method_code}${
                          pickArFr(lang, selected.payment_name_ar, selected.payment_name_fr) !== '—'
                            ? ` — ${pickArFr(lang, selected.payment_name_ar, selected.payment_name_fr)}`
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
                          <Button
                            icon={Icons.add}
                            variant="secondary"
                            onClick={() => setCareerPopup('upgrade')}
                          >
                            {t('personnel.upgradePost')}
                          </Button>
                          {currentCareer && (
                            <Button
                              icon={Icons.edit}
                              variant="primary"
                              onClick={() => setCareerPopup('edit')}
                            >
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
                      <dd className="font-extrabold">{pickArFr(lang, currentCareer.grade_name_ar, currentCareer.grade_name_fr)}</dd>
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
                          <dt className="font-extrabold text-admin-500">
                            {t('personnel.careerEchelonIndex')}
                          </dt>
                          <dd className="font-mono font-extrabold">
                            {currentCareer.echelon_index ?? '—'}
                          </dd>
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
                      <dd className="font-mono font-extrabold">{(currentCareer.effective_from || '').slice(0, 10)}</dd>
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
                            title={t('personnel.viewList')}
                            onClick={() => setAttendancePopup({ kind: item.kind, mode: 'list' })}
                          >
                            {t('personnel.viewList')}
                          </Button>
                          {canEditAttendance && (
                            <Button
                              icon={Icons.add}
                              variant="primary"
                              title={
                                item.kind === 'absences'
                                  ? t('personnel.quickAddAbsence')
                                  : item.kind === 'leaves'
                                    ? t('personnel.quickAddLeave')
                                    : t('personnel.quickAddSick')
                              }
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
                <div className="mt-2.5 border-t border-desk pt-2.5">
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
                {canPrintPersonnel && (
                  <div className="mt-2.5 border-t border-desk pt-2.5">
                    <div className="mb-1.5 text-[11px] font-medium text-admin-500">
                      {t('personnel.printMenu')}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {personnelReportsForWorkerPage().map((r) => (
                        <Button icon={Icons.print}
                          key={r.kind}
                          variant="secondary"
                          onClick={() =>
                            openPersonnelReport(r.kind, {
                              initial: { workerId: selected.id },
                              lockWorker: true,
                            })
                          }
                        >
                          {t(r.labelKey)}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        }
      />
      <WorkerAttendanceDialog
        open={attendancePopup !== null}
        initialKind={attendancePopup?.kind ?? 'absences'}
        initialMode={attendancePopup?.mode ?? 'add'}
        worker={selected}
        canEdit={canEditAttendance}
        onClose={() => setAttendancePopup(null)}
      />
      <WorkerCareerHistoryDialog
        open={careerHistoryOpen}
        worker={selected}
        canEdit={canEdit}
        onClose={() => setCareerHistoryOpen(false)}
        onUpgrade={() => setCareerPopup('upgrade')}
      />
      <WorkerCareerDialog
        open={careerPopup !== null}
        mode={careerPopup ?? 'upgrade'}
        worker={selected}
        current={currentCareer}
        canEdit={canEdit}
        onClose={() => setCareerPopup(null)}
        onSaved={() => {
          setCareerRev((n) => n + 1);
          flash(t('personnel.saved'));
          void promptPayApplyIfNeeded(selected?.id);
        }}
      />
      <WorkerSectionDialog
        open={sectionPopup !== null}
        section={sectionPopup ?? 'names'}
        worker={selected}
        canEdit={canEdit}
        onClose={() => setSectionPopup(null)}
        onSaved={() => {
          void reload();
          flash(t('personnel.saved'));
          void promptPayApplyIfNeeded(selected?.id);
        }}
      />
      <WorkerProfileDialog
        open={profileOpen}
        worker={selected}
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
                  const l = i18n.language?.startsWith('fr') ? 'fr' : 'ar';
                  const before =
                    d.beforeText ??
                    formatPlainPayValue(d.key, d.before, t as (k: string) => string);
                  const after =
                    d.afterText ??
                    formatPlainPayValue(d.key, d.after, t as (k: string) => string);
                  return (
                    <li key={d.key}>
                      <span className="font-medium">
                        {l === 'fr' ? d.label_fr : d.label_ar}:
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
      <WorkerCreateStepperDialog
        open={createOpen}
        existingMatricules={rows.map((r) => r.matricule || '')}
        onClose={() => setCreateOpen(false)}
        onCreated={(id) => {
          setCreateOpen(false);
          flash(t('personnel.workerCreated'));
          void reload().then(() => setSelectedId(id));
        }}
      />
      <Dialog
        open={!!deleteTarget}
        title={lang === 'fr' ? 'Supprimer l’agent' : 'حذف الموظف'}
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <Button icon={Icons.cancel} variant="secondary" onClick={() => setDeleteTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button icon={Icons.delete} variant="danger" onClick={() => void confirmDeleteWorker()}>
              {lang === 'fr' ? 'Supprimer' : 'حذف'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink">
          {lang === 'fr'
            ? `Supprimer définitivement l’agent « ${deleteTarget?.last_name_ar ?? ''} ${deleteTarget?.first_name_ar ?? ''} » (${deleteTarget?.matricule ?? ''}) ?`
            : `هل تريد حذف الموظف «${deleteTarget?.last_name_ar ?? ''} ${deleteTarget?.first_name_ar ?? ''}» (${deleteTarget?.matricule ?? ''}) نهائياً؟`}
        </p>
      </Dialog>
      <Dialog
        open={!!archiveTarget}
        title={t('personnel.archive')}
        onClose={() => setArchiveTarget(null)}
        footer={
          <>
            <Button icon={Icons.cancel} variant="secondary" onClick={() => setArchiveTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button icon={Icons.archive}
              variant="danger"
              disabled={!archiveSepDate}
              onClick={() => void confirmArchive()}
            >
              {t('personnel.archive')}
            </Button>
          </>
        }
      >
        <p className="mb-2 text-[13px] text-ink-muted">{t('personnel.archiveHelp')}</p>
        <Select
          label={t('personnel.careerState')}
          value={archiveCareer}
          onChange={(e) => setArchiveCareer(e.target.value)}
        >
          <option value="retraité">{t('personnel.careerRetraite')}</option>
          <option value="transféré">{t('personnel.careerTransfere')}</option>
          <option value="mise_dispo">{t('personnel.careerMiseDispo')}</option>
          <option value="détaché">{t('personnel.careerDetache')}</option>
          <option value="démissioné">{t('personnel.careerDemissione')}</option>
        </Select>
        <TextField
          label={t('personnel.separationDate')}
          type="date"
          value={archiveSepDate}
          onChange={(e) => setArchiveSepDate(e.target.value)}
        />
      </Dialog>
      <ConfirmDialog
        open={!!restoreId}
        title={t('personnel.restore')}
        message={t('personnel.restoreConfirm')}
        confirmLabel={t('personnel.restore')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setRestoreId(null)}
        onConfirm={() => void confirmRestore()}
      />
    </PageFrame>
  );
}

/** Identity-form fields compared for the detail window's unsaved-edit guard. */
function identitySnapshot(w: WorkerRow | null, bankAccount: string): string | null {
  if (!w) return null;
  return JSON.stringify({ ...w, bank_account_enc: null, bankAccount: bankAccount.trim() });
}

export function PersonnelDetailPage() {
  const { t, i18n } = useTranslation();
  const { user, nav, go, hasRole } = useAuth();
  const canEdit = useCanEditPersonnel();
  const canEditAttendance = canEdit && !hasRole('accountant');
  const canConfirmPay = hasRole('admin', 'accountant');
  const { openPersonnelReport, setPersonnelPagePrefill, personnelReports } =
    usePayrollReport();
  const workerPrintReports = useMemo(
    () =>
      personnelReports.filter((r) =>
        personnelReportsForWorkerPage().some((w) => w.kind === r.kind),
      ),
    [personnelReports],
  );  const id = nav.workerId;
  const [tab, setTab] = useState<
    'identity' | 'career' | 'dependents' | 'absences' | 'leaves' | 'sick'
  >(nav.workerTab ?? 'identity');
  useEffect(() => {
    if (nav.workerTab) setTab(nav.workerTab);
  }, [nav.workerTab]);
  const [worker, setWorker] = useState<WorkerRow | null>(null);
  const [career, setCareer] = useState<CareerRow[]>([]);
  const [deps, setDeps] = useState<DepRow[]>([]);
  const [absences, setAbsences] = useState<AbsenceRow[]>([]);
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  const [sickLeaves, setSickLeaves] = useState<SickRow[]>([]);
  const [categories, setCategories] = useState<CategoryScaleUi[]>([]);
  const [grades, setGrades] = useState<GradeRef[]>([]);
  const [postes, setPostes] = useState<PosteRef[]>([]);
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [bankAccount, setBankAccount] = useState('');
  const { flash } = useFlash();
  const [confirmDep, setConfirmDep] = useState<string | null>(null);
  const [confirmCareer, setConfirmCareer] = useState<string | null>(null);
  const [payApplyDialog, setPayApplyDialog] = useState<PendingPayChange | null>(null);
  const [payApplyBusy, setPayApplyBusy] = useState(false);
  const [pendingTick, setPendingTick] = useState(0);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveCareer, setArchiveCareer] = useState('démissioné');
  const [archiveSepDate, setArchiveSepDate] = useState('');
  const [restoreOpen, setRestoreOpen] = useState(false);
  const savedIdentity = useRef<string | null>(null);
  const identityState = useRef({ worker, bankAccount, canEdit });
  identityState.current = { worker, bankAccount, canEdit };

  useEffect(() => {
    if (!isDetailWindow()) return;
    registerDetailDirtyCheck(() => {
      const s = identityState.current;
      if (!s.canEdit || !s.worker || savedIdentity.current === null) return false;
      return identitySnapshot(s.worker, s.bankAccount) !== savedIdentity.current;
    });
    return () => registerDetailDirtyCheck(null);
  }, []);

  useEffect(() => {
    if (!worker) return;
    const name = `${worker.last_name_ar ?? ''} ${worker.first_name_ar ?? ''}`.trim();
    void setDetailWindowTitle(`${worker.matricule ?? ''} — ${name}`);
  }, [worker?.matricule, worker?.last_name_ar, worker?.first_name_ar]);

  const selectedBank = useMemo(
    () => banks.find((b) => b.id === worker?.bank_id) ?? null,
    [banks, worker?.bank_id],
  );
  const paymentChannelHint = useMemo(() => {
    const code =
      selectedBank?.pm_code ??
      banks.find((b) => b.payment_method_id === worker?.payment_method_id)?.pm_code ??
      null;
    if (!code) return null;
    const channel = paymentChannelOf(code);
    if (channel === 'CCP') return t('payroll.channelCcp');
    if (channel === 'TRESOR') return t('payroll.channelTresor');
    return t('payroll.channelBanks');
  }, [banks, selectedBank?.pm_code, worker?.payment_method_id, t]);

  useEffect(() => {
    if (id) {
      setPersonnelPagePrefill({ workerId: id });
    } else {
      setPersonnelPagePrefill(null);
    }
    return () => setPersonnelPagePrefill(null);
  }, [id, setPersonnelPagePrefill]);

  function openReport(kind: PersonnelReportKind) {
    openPersonnelReport(kind, {
      initial: id ? { workerId: id } : undefined,
      lockWorker: !!id,
    });
  }

  async function reloadWorker() {
    if (!id) return;
    const rows = await queryAll<WorkerRow>(
      `SELECT id, matricule, last_name_ar, first_name_ar, last_name_fr, first_name_fr,
              employment_type, status_code, career_state, separation_date, filiere_code, phone, nin, hire_date,
              marital_status, spouse_unemployed, is_handicapped, regie_da,
              children_count, children_over_10, gender, address, cnas_number, service_id,
              nomination_date, exit_code, budget_code, fonction_code,
              mutuelle_number, mutuelle_code, father_name, mother_name, name_ar_full,
              cat_sec_origine, aln_oc_fln, f_v_chahid,
              payment_method_id, bank_id, bank_account_enc
       FROM employees WHERE id=? AND is_deleted=0`,
      [id],
    );
    const row = rows[0] ?? null;
    setWorker(row);
    const plain = row ? await toPlainFieldValue(row.bank_account_enc) : null;
    setBankAccount(plain ?? '');
    savedIdentity.current = identitySnapshot(row, plain ?? '');
    setPhoneError(null);
    await reloadExtras();
  }

  async function reloadExtras() {
    if (!id) return;
    setCareer(
      await queryAll<CareerRow>(
        `SELECT id, grade_id, category_no, echelon, section, base_index, echelon_index, poste_superieur_index,
                poste_superieur_id, effective_from, effective_to
         FROM employee_career WHERE employee_id=? AND is_deleted=0 ORDER BY effective_from DESC`,
        [id],
      ),
    );
    setDeps(
      await queryAll<DepRow>(
        `SELECT id, full_name, birth_date, gender, in_school, relation_type, is_unemployed, is_excluded_af
         FROM employee_dependents WHERE employee_id=? AND is_deleted=0
         ORDER BY CASE relation_type WHEN 'spouse' THEN 0 ELSE 1 END, full_name`,
        [id],
      ),
    );
    setAbsences(
      await queryAll<AbsenceRow>(
        `SELECT id, type_code, date_from, date_to, days, reason, year, month
         FROM employee_absences WHERE employee_id=? AND is_deleted=0
         ORDER BY year DESC, month DESC, date_from DESC, created_at DESC`,
        [id],
      ),
    );
    setLeaves(
      await queryAll<LeaveRow>(
        `SELECT id, leave_type, nature, interim, date_from, date_to,
                days_taken, days_remaining, total_days, debt_years, address_abroad, leave_year
         FROM employee_leaves WHERE employee_id=? AND is_deleted=0
         ORDER BY leave_year DESC, date_from DESC, created_at DESC`,
        [id],
      ),
    );
    setSickLeaves(
      await queryAll<SickRow>(
        `SELECT id, date_from, date_to, days, nature, code, details, year, month
         FROM employee_sick_leaves WHERE employee_id=? AND is_deleted=0
         ORDER BY year DESC, month DESC, date_from DESC, created_at DESC`,
        [id],
      ),
    );
  }

  useEffect(() => {
    void (async () => {
      setCategories(
        await queryAll<CategoryScaleUi>(
          `SELECT category_no, base_index, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12
           FROM ref_category_scale WHERE is_deleted=0 ORDER BY category_no`,
        ),
      );
      setGrades(
        await queryAll<GradeRef>(
          `SELECT id, name_ar, name_fr FROM ref_grade WHERE is_deleted=0 ORDER BY name_ar`,
        ),
      );
      setPostes(
        await queryAll<PosteRef>(
          `SELECT id, name_ar, points, scale_code FROM ref_poste_superieur
           WHERE is_deleted=0 ORDER BY points DESC, scale_code DESC, name_ar`,
        ).then((rows) => rows.map((r) => ({ ...r, name_fr: null }))),
      );
      setBanks(
        await queryAll<BankOption>(
          `SELECT b.id, b.code, b.abr_ar, b.abr_fr, b.payment_method_id,
                  pm.code AS pm_code, pm.name_ar AS pm_name_ar, pm.name_fr AS pm_name_fr
           FROM ref_bank b
           LEFT JOIN ref_payment_method pm ON pm.id = b.payment_method_id AND pm.is_deleted=0
           WHERE b.is_deleted=0 AND b.payment_method_id IS NOT NULL
           ORDER BY CASE UPPER(COALESCE(pm.code,''))
             WHEN 'CCP' THEN 0 WHEN 'TRESOR' THEN 1 WHEN 'ORDER' THEN 2
             ELSE 3 END, b.code`,
        ),
      );
    })();
  }, []);

  useEffect(() => {
    if (!id) return;
    void reloadWorker();
  }, [id]);

  useEffect(() => {
    const bankId = worker?.bank_id;
    if (!bankId) return;
    if (banks.some((b) => b.id === bankId)) return;
    void (async () => {
      const extra = await queryAll<BankOption>(
        `SELECT b.id, b.code, b.abr_ar, b.abr_fr, b.payment_method_id,
                pm.code AS pm_code, pm.name_ar AS pm_name_ar, pm.name_fr AS pm_name_fr
         FROM ref_bank b
         LEFT JOIN ref_payment_method pm ON pm.id = b.payment_method_id AND pm.is_deleted=0
         WHERE b.id=? AND b.is_deleted=0`,
        [bankId],
      );
      if (extra[0]) setBanks((prev) => [...prev, extra[0]]);
    })();
  }, [worker?.bank_id, banks]);

  async function saveIdentity() {
    if (!worker || !canEdit) return;
    if (
      !isMeaningfulField(worker.matricule) ||
      !isMeaningfulField(worker.last_name_ar) ||
      !isMeaningfulField(worker.first_name_ar)
    ) {
      flash(t('personnel.validationRequired'), 'error');
      return;
    }
    if (!isValidPhone(worker.phone ?? '')) {
      setPhoneError(t('personnel.validationPhone'));
      flash(t('personnel.validationPhone'), 'error');
      return;
    }
    const career = worker.career_state || 'employé';
    if (career !== 'employé' && !worker.separation_date) {
      flash(t('personnel.careerNeedSeparation'), 'error');
      return;
    }
    setPhoneError(null);
    const marital = normalizeMaritalStatus(worker.marital_status);
    const married = marital === 'متزوج';
    const spouseFlag = married ? (worker.spouse_unemployed ?? 0) : 0;
    const warnSpouse =
      !married &&
      (!!worker.spouse_unemployed ||
        deps.some((d) => d.relation_type === 'spouse' && d.is_unemployed));
    const accountTrim = bankAccount.trim();
    const bankAccountEnc = await encodeFieldValueIfChanged(accountTrim, worker.bank_account_enc);
    const now = new Date().toISOString();
    await runSql(
      `UPDATE employees SET matricule=?, last_name_ar=?, first_name_ar=?, last_name_fr=?,
        first_name_fr=?, employment_type=?, filiere_code=?, phone=?, nin=?, hire_date=?,
        address=?, cnas_number=?, marital_status=?, spouse_unemployed=?, is_handicapped=?, regie_da=?,
        children_count=?, children_over_10=?, gender=?, career_state=?, separation_date=?,
        nomination_date=?, exit_code=?, budget_code=?, fonction_code=?,
        mutuelle_number=?, mutuelle_code=?, father_name=?, mother_name=?, name_ar_full=?,
        cat_sec_origine=?, aln_oc_fln=?, f_v_chahid=?,
        payment_method_id=?, bank_id=?, bank_account_enc=?,
        updated_at=?, is_synced=0
       WHERE id=?`,
      [
        worker.matricule,
        worker.last_name_ar,
        worker.first_name_ar,
        worker.last_name_fr,
        worker.first_name_fr,
        worker.employment_type
          ? normalizeEmpType(worker.employment_type) || worker.employment_type
          : null,
        worker.filiere_code,
        worker.phone,
        worker.nin,
        worker.hire_date,
        worker.address,
        worker.cnas_number,
        marital,
        spouseFlag,
        worker.is_handicapped ? 1 : 0,
        Math.max(0, Number(worker.regie_da ?? 0) || 0),
        worker.children_count ?? 0,
        worker.children_over_10 ?? 0,
        worker.gender,
        worker.career_state || 'employé',
        worker.separation_date,
        worker.nomination_date,
        worker.exit_code,
        worker.budget_code,
        worker.fonction_code,
        worker.mutuelle_number,
        worker.mutuelle_code,
        worker.father_name,
        worker.mother_name,
        worker.name_ar_full,
        worker.cat_sec_origine,
        worker.aln_oc_fln,
        worker.f_v_chahid,
        worker.payment_method_id,
        worker.bank_id,
        bankAccountEnc,
        now,
        worker.id,
      ],
    );
    scheduleAfterMutation('employees', worker.id);
    const savedWorker = {
      ...worker,
      marital_status: marital,
      spouse_unemployed: spouseFlag,
      bank_account_enc: bankAccountEnc,
    };
    setWorker(savedWorker);
    setBankAccount(accountTrim);
    savedIdentity.current = identitySnapshot(savedWorker, accountTrim);
    const warnPay = !worker.payment_method_id;
    flash(
      warnSpouse
        ? t('personnel.warnSpouseNotMarried')
        : warnPay
          ? t('personnel.savedNoPayment')
          : t('personnel.saved'),
      warnSpouse || warnPay ? 'error' : 'ok',
    );
    await promptPayApplyIfNeeded();
  }

  /** Admin / accountant: ask whether to apply pay-affecting edits now or keep pending. RH never sees this. */
  async function promptPayApplyIfNeeded() {
    setPendingTick((n) => n + 1);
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
      setPendingTick((n) => n + 1);
      flash(t('payPending.appliedNow'));
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setPayApplyBusy(false);
    }
  }

  function openArchiveFromDetail() {
    if (!worker) return;
    const career = normalizeCareerState(worker.career_state);
    setArchiveCareer(career === 'employé' ? 'démissioné' : career);
    setArchiveSepDate(
      (worker.separation_date || '').replace(/\//g, '-').slice(0, 10) ||
        new Date().toISOString().slice(0, 10),
    );
    setArchiveOpen(true);
  }

  async function confirmArchiveDetail() {
    if (!canEdit || !worker || !archiveSepDate) return;
    const now = new Date().toISOString();
    await runSql(
      `UPDATE employees SET status_code='0', career_state=?, separation_date=?,
        updated_at=?, is_synced=0 WHERE id=?`,
      [archiveCareer, archiveSepDate, now, worker.id],
    );
    scheduleAfterMutation('employees', worker.id);
    setArchiveOpen(false);
    await reloadWorker();
    flash(t('personnel.archiveDone'));
  }

  async function confirmRestoreDetail() {
    if (!canEdit || !worker) return;
    const now = new Date().toISOString();
    await runSql(
      `UPDATE employees SET status_code='1', career_state='employé',
        updated_at=?, is_synced=0 WHERE id=?`,
      [now, worker.id],
    );
    scheduleAfterMutation('employees', worker.id);
    setRestoreOpen(false);
    await reloadWorker();
    flash(t('personnel.restoreDone'));
  }

  function addCareer() {
    if (!id || !canEdit) return;
    const scale = scaleFor(1);
    const draft: CareerRow = {
      id: crypto.randomUUID(),
      grade_id: null,
      category_no: 1,
      echelon: 1,
      section: null,
      base_index: scale?.base_index ?? null,
      echelon_index: echelonPointsFromScale(scale, 1),
      poste_superieur_index: null,
      poste_superieur_id: null,
      effective_from: new Date().toISOString().slice(0, 10),
      effective_to: null,
      _isNew: true,
    };
    setCareer((prev) => [draft, ...prev]);
  }

  function discardCareer(careerId: string) {
    setCareer((prev) => prev.filter((c) => c.id !== careerId));
  }

  async function saveCareer(row: CareerRow) {
    if (!canEdit || !id) return;
    if (row.category_no == null || row.echelon == null || !isNonEmpty(row.effective_from)) {
      flash(t('personnel.validationCareer'), 'error');
      return;
    }
    if (row.echelon < 1 || row.echelon > 12) {
      flash(t('personnel.validationCareer'), 'error');
      return;
    }
    if (row.effective_to && row.effective_from && row.effective_to < row.effective_from) {
      flash(t('personnel.validationCareerDates'), 'error');
      return;
    }
    const now = new Date().toISOString();
    const posteVal = posteSelectValue(row);
    const posteId = !posteVal || posteVal.startsWith('__pts:') ? null : posteVal;
    if (row._isNew) {
      await runSql(
        `INSERT INTO employee_career (
          id, employee_id, grade_id, category_no, echelon, section, base_index, echelon_index,
          poste_superieur_index, poste_superieur_id, effective_from, effective_to, created_at, updated_at,
          is_deleted, is_synced
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
        [
          row.id,
          id,
          row.grade_id,
          row.category_no,
          row.echelon,
          row.section,
          row.base_index,
          row.echelon_index,
          row.poste_superieur_index,
          posteId,
          row.effective_from,
          row.effective_to,
          now,
          now,
        ],
      );
      patchCareer(row.id, { _isNew: false });
    } else {
      await runSql(
        `UPDATE employee_career SET grade_id=?, category_no=?, echelon=?, section=?, base_index=?, echelon_index=?,
          poste_superieur_index=?, poste_superieur_id=?, effective_from=?, effective_to=?, updated_at=?, is_synced=0
         WHERE id=?`,
        [
          row.grade_id,
          row.category_no,
          row.echelon,
          row.section,
          row.base_index,
          row.echelon_index,
          row.poste_superieur_index,
          posteId,
          row.effective_from,
          row.effective_to,
          now,
          row.id,
        ],
      );
    }
    scheduleAfterMutation('employee_career', row.id);
    flash(t('personnel.careerSaved'));
    await promptPayApplyIfNeeded();
  }

  async function softDeleteCareer(careerId: string) {
    if (!canEdit) return;
    const now = new Date().toISOString();
    await runSql(
      `UPDATE employee_career SET is_deleted=1, updated_at=?, is_synced=0 WHERE id=?`,
      [now, careerId],
    );
    scheduleAfterMutation('employee_career', careerId);
    setConfirmCareer(null);
    await reloadExtras();
    flash(t('personnel.careerDeleted'));
  }

  async function clearCareerPoste(row: CareerRow) {
    if (!canEdit) return;
    patchCareer(row.id, { poste_superieur_index: null, poste_superieur_id: null });
    if (row._isNew) return;
    const now = new Date().toISOString();
    await runSql(
      `UPDATE employee_career SET poste_superieur_index=NULL, poste_superieur_id=NULL, updated_at=?, is_synced=0
       WHERE id=?`,
      [now, row.id],
    );
    scheduleAfterMutation('employee_career', row.id);
    flash(t('personnel.careerSaved'));
    await promptPayApplyIfNeeded();
  }

  function patchCareer(id: string, patch: Partial<CareerRow>) {
    setCareer((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function scaleFor(categoryNo: number | null | undefined): CategoryScaleRow | null {
    if (categoryNo == null) return null;
    const cat = categories.find((c) => c.category_no === categoryNo);
    return cat ?? null;
  }

  function onCategoryChange(rowId: string, categoryNo: number | null) {
    const row = career.find((c) => c.id === rowId);
    const scale = scaleFor(categoryNo);
    const base = scale?.base_index ?? null;
    const echelonIndex =
      row?.echelon != null ? echelonPointsFromScale(scale, row.echelon) : null;
    patchCareer(rowId, {
      category_no: categoryNo,
      base_index: base,
      echelon_index: echelonIndex ?? (row?.echelon_index ?? null),
    });
  }

  function onEchelonChange(rowId: string, echelon: number | null) {
    const row = career.find((c) => c.id === rowId);
    const scale = scaleFor(row?.category_no);
    const echelonIndex =
      echelon === CONTRACT_ECHELON
        ? (row?.echelon_index ?? null)
        : echelonPointsFromScale(scale, echelon);
    patchCareer(rowId, {
      echelon,
      echelon_index: echelonIndex,
    });
  }

  function preferAncienneScale(
    categoryNo: number | null | undefined,
    baseIndex: number | null | undefined,
  ): boolean {
    if (categoryNo == null || baseIndex == null) return true;
    const cur = categories.find((c) => c.category_no === categoryNo);
    if (!cur) return true;
    return cur.base_index !== baseIndex;
  }

  function posteSelectValue(row: CareerRow): string {
    const scale = preferAncienneScale(row.category_no, row.base_index) ? 'ancienne' : 'current';
    return resolvePosteId(postes, row.poste_superieur_index, row.poste_superieur_id, scale);
  }

  async function onPosteChange(rowId: string, posteId: string) {
    if (!canEdit || posteId.startsWith('__pts:')) return;
    const poste = posteId ? postes.find((p) => p.id === posteId) : undefined;
    const points = poste?.points ?? null;
    const storedId = poste?.id ?? null;
    patchCareer(rowId, { poste_superieur_index: points, poste_superieur_id: storedId });
    if (career.find((c) => c.id === rowId)?._isNew) return;
    const now = new Date().toISOString();
    await runSql(
      `UPDATE employee_career SET poste_superieur_index=?, poste_superieur_id=?, updated_at=?, is_synced=0
       WHERE id=?`,
      [points, storedId, now, rowId],
    );
    scheduleAfterMutation('employee_career', rowId);
    flash(t('personnel.careerSaved'));
    await promptPayApplyIfNeeded();
  }

  async function syncFamilyCountsFromDeps(all: DepRow[] = deps) {
    if (!id || !worker) return;
    const list = all.filter((d) => !d._isNew);
    const children = list.filter((d) => (d.relation_type ?? 'child') === 'child');
    const spouses = list.filter((d) => d.relation_type === 'spouse');
    const afCount = countChildrenForAf(children);
    const over10 = countChildrenForMajoration(children);
    const married = isMarriedForAllowances(worker.marital_status);
    // Prefer spouse rows when present; otherwise keep the worker-level flag (Paradox FEMME_FOYER).
    const spouseUnemployed = !married
      ? 0
      : spouses.length > 0
        ? spouses.some((s) => !!s.is_unemployed)
          ? 1
          : 0
        : worker.spouse_unemployed
          ? 1
          : 0;
    if (!married && spouses.some((s) => !!s.is_unemployed)) {
      flash(t('personnel.warnSpouseNotMarried'), 'error');
    }
    const now = new Date().toISOString();
    await runSql(
      `UPDATE employees SET children_count=?, children_over_10=?, spouse_unemployed=?, updated_at=?
       WHERE id=?`,
      [afCount, over10, spouseUnemployed, now, id],
    );
    setWorker({
      ...worker,
      children_count: afCount,
      children_over_10: over10,
      spouse_unemployed: spouseUnemployed,
    });
    await promptPayApplyIfNeeded();
  }

  function addDependent(kind: 'spouse' | 'child') {
    if (!id || !canEdit) return;
    if (kind === 'spouse') {
      const existing = deps.find((d) => d.relation_type === 'spouse');
      if (existing) {
        flash(t('personnel.spouseExists'), 'error');
        return;
      }
    }
    const draft: DepRow = {
      id: crypto.randomUUID(),
      full_name: '',
      birth_date: null,
      gender: null,
      in_school: 0,
      relation_type: kind,
      is_unemployed: 0,
      is_excluded_af: 0,
      _isNew: true,
    };
    setDeps((prev) => (kind === 'spouse' ? [draft, ...prev] : [...prev, draft]));
  }

  function discardDep(depId: string) {
    setDeps((prev) => prev.filter((d) => d.id !== depId));
  }

  async function saveDep(row: DepRow) {
    if (!canEdit || !id) return;
    if (!isNonEmpty(row.full_name)) {
      flash(t('personnel.validationRequired'), 'error');
      return;
    }
    const now = new Date().toISOString();
    const excludedAf =
      (row.relation_type ?? 'child') === 'child' && !isMaleDependentGender(row.gender)
        ? (row.is_excluded_af ?? 0)
        : 0;
    if (row._isNew) {
      await runSql(
        `INSERT INTO employee_dependents (
          id, employee_id, full_name, birth_date, gender, in_school, relation_type, is_unemployed, is_excluded_af,
          created_at, updated_at, is_deleted, is_synced
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
        [
          row.id,
          id,
          row.full_name,
          row.birth_date,
          row.gender,
          row.in_school ?? 0,
          row.relation_type ?? 'child',
          row.is_unemployed ?? 0,
          excludedAf,
          now,
          now,
        ],
      );
    } else {
      await runSql(
        `UPDATE employee_dependents SET full_name=?, birth_date=?, gender=?, in_school=?,
          relation_type=?, is_unemployed=?, is_excluded_af=?, updated_at=?
         WHERE id=?`,
        [
          row.full_name,
          row.birth_date,
          row.gender,
          row.in_school ?? 0,
          row.relation_type ?? 'child',
          row.is_unemployed ?? 0,
          excludedAf,
          now,
          row.id,
        ],
      );
    }
    const next = deps.map((d) => (d.id === row.id ? { ...row, _isNew: false } : d));
    setDeps(next);
    await syncFamilyCountsFromDeps(next.filter((d) => !d._isNew));
    flash(t('personnel.depSaved'));
  }

  async function softDeleteDep(depId: string) {
    if (!canEdit) return;
    await runSql(`UPDATE employee_dependents SET is_deleted=1, updated_at=? WHERE id=?`, [
      new Date().toISOString(),
      depId,
    ]);
    setConfirmDep(null);
    flash(t('personnel.depDeleted'));
    await reloadExtras();
    const remaining = await queryAll<DepRow>(
      `SELECT id, full_name, birth_date, gender, in_school, relation_type, is_unemployed, is_excluded_af
       FROM employee_dependents WHERE employee_id=? AND is_deleted=0`,
      [id],
    );
    await syncFamilyCountsFromDeps(remaining);
  }

  function daysBetween(from: string | null, to: string | null): number {
    if (!from || !to) return 0;
    const a = new Date(from);
    const b = new Date(to);
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
    return Math.max(0, Math.round((b.getTime() - a.getTime()) / 86400000) + 1);
  }

  function yearMonthFromDate(iso: string | null | undefined): { year: number; month: number } {
    const now = new Date();
    if (!iso || iso.length < 7) {
      return { year: now.getFullYear(), month: now.getMonth() + 1 };
    }
    return {
      year: Number(iso.slice(0, 4)) || now.getFullYear(),
      month: Number(iso.slice(5, 7)) || now.getMonth() + 1,
    };
  }

  function patchAbsence(
    row: AbsenceRow,
    patch: Partial<AbsenceRow>,
  ): AbsenceRow {
    const next = { ...row, ...patch };
    const from = next.date_from;
    const to = next.date_to;
    if (patch.date_from !== undefined || patch.date_to !== undefined) {
      if (from && to && to < from) next.date_to = from;
      next.days = daysBetween(next.date_from, next.date_to);
      const ym = yearMonthFromDate(next.date_from);
      next.year = ym.year;
      next.month = ym.month;
    }
    return next;
  }

  function patchSick(row: SickRow, patch: Partial<SickRow>): SickRow {
    const next = { ...row, ...patch };
    const from = next.date_from;
    const to = next.date_to;
    if (patch.date_from !== undefined || patch.date_to !== undefined) {
      if (from && to && to < from) next.date_to = from;
      next.days = daysBetween(next.date_from, next.date_to);
      const ym = yearMonthFromDate(next.date_from);
      next.year = ym.year;
      next.month = ym.month;
    }
    return next;
  }

  function patchLeave(row: LeaveRow, patch: Partial<LeaveRow>): LeaveRow {
    const next = { ...row, ...patch };
    if (patch.date_from !== undefined || patch.date_to !== undefined) {
      if (next.date_from && next.date_to && next.date_to < next.date_from) {
        next.date_to = next.date_from;
      }
      const taken = daysBetween(next.date_from, next.date_to);
      next.days_taken = taken;
      if (next.date_from && next.date_from.length >= 4) {
        next.leave_year = Number(next.date_from.slice(0, 4)) || next.leave_year;
      }
    }
    if (
      patch.date_from !== undefined ||
      patch.date_to !== undefined ||
      patch.days_taken !== undefined ||
      patch.total_days !== undefined
    ) {
      const total = Number(next.total_days ?? 30);
      const taken = Number(next.days_taken ?? 0);
      next.days_remaining = Math.max(0, total - taken);
    }
    return next;
  }

  function addAbsence() {
    if (!canEditAttendance || !id) return;
    const now = new Date();
    const d = now.toISOString().slice(0, 10);
    const draft: AbsenceRow = {
      id: crypto.randomUUID(),
      type_code: '',
      date_from: d,
      date_to: d,
      days: 1,
      reason: '',
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      _isNew: true,
    };
    setAbsences((prev) => [draft, ...prev]);
  }

  async function saveAbsence(row: AbsenceRow) {
    if (!canEditAttendance || !id) return;
    if (!row.date_from || !row.date_to) {
      flash(t('personnel.absenceNeedDates'), 'error');
      return;
    }
    if (row.date_to < row.date_from) {
      flash(t('personnel.dateRangeInvalid'), 'error');
      return;
    }
    const days = row.days ?? daysBetween(row.date_from, row.date_to);
    const ym = yearMonthFromDate(row.date_from);
    const y = row.year ?? ym.year;
    const m = row.month ?? ym.month;
    const iso = new Date().toISOString();
    if (row._isNew) {
      await runSql(
        `INSERT INTO employee_absences (
           id, employee_id, type_code, date_from, date_to, days, reason, year, month,
           created_at, updated_at, is_deleted, is_synced
         ) VALUES (?,?,?,?,?,?,?,?,?,?,?,0,0)`,
        [row.id, id, row.type_code ?? '', row.date_from, row.date_to, days, row.reason ?? '', y, m, iso, iso],
      );
    } else {
      await runSql(
        `UPDATE employee_absences SET type_code=?, date_from=?, date_to=?, days=?, reason=?,
          year=?, month=?, updated_at=? WHERE id=?`,
        [
          row.type_code,
          row.date_from,
          row.date_to,
          days,
          row.reason,
          y,
          m,
          iso,
          row.id,
        ],
      );
    }
    await reloadExtras();
    flash(t('personnel.absenceSaved'));
  }

  async function softDeleteAbsence(absenceId: string) {
    if (!canEditAttendance) return;
    if (absences.find((x) => x.id === absenceId)?._isNew) {
      setAbsences((prev) => prev.filter((x) => x.id !== absenceId));
      return;
    }
    await runSql(`UPDATE employee_absences SET is_deleted=1, updated_at=? WHERE id=?`, [
      new Date().toISOString(),
      absenceId,
    ]);
    await reloadExtras();
    flash(t('personnel.absenceDeleted'));
  }

  function addLeave() {
    if (!canEditAttendance || !id) return;
    const now = new Date();
    const d = now.toISOString().slice(0, 10);
    const prev = leaves[0];
    const remaining = prev?.days_remaining ?? 30;
    const draft: LeaveRow = {
      id: crypto.randomUUID(),
      leave_type: 'سنوية',
      nature: 'داخل الوطن',
      interim: '',
      date_from: d,
      date_to: d,
      days_taken: 0,
      days_remaining: remaining,
      total_days: remaining,
      debt_years: 0,
      address_abroad: '',
      leave_year: now.getFullYear(),
      _isNew: true,
    };
    setLeaves((prevList) => [draft, ...prevList]);
  }

  async function saveLeave(row: LeaveRow) {
    if (!canEditAttendance || !id) return;
    if (!row.date_from || !row.date_to) {
      flash(t('personnel.leaveNeedDates'), 'error');
      return;
    }
    if (row.date_to < row.date_from) {
      flash(t('personnel.dateRangeInvalid'), 'error');
      return;
    }
    if (!row.leave_year) {
      flash(t('personnel.leaveNeedYear'), 'error');
      return;
    }
    const taken = Number(row.days_taken ?? daysBetween(row.date_from, row.date_to));
    const total = Number(row.total_days ?? 30);
    if (taken < 0 || total < 0) {
      flash(t('personnel.leaveDaysInvalid'), 'error');
      return;
    }
    const remaining =
      row.days_remaining != null ? Number(row.days_remaining) : Math.max(0, total - taken);
    const iso = new Date().toISOString();
    if (row._isNew) {
      await runSql(
        `INSERT INTO employee_leaves (
           id, employee_id, leave_type, nature, interim, date_from, date_to,
           days_taken, days_remaining, total_days, debt_years, address_abroad, leave_year,
           created_at, updated_at, is_deleted, is_synced
         ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,0)`,
        [
          row.id,
          id,
          row.leave_type ?? 'سنوية',
          row.nature ?? 'داخل الوطن',
          row.interim ?? '',
          row.date_from,
          row.date_to,
          taken,
          remaining,
          total,
          row.debt_years ?? 0,
          row.address_abroad ?? '',
          row.leave_year,
          iso,
          iso,
        ],
      );
    } else {
      await runSql(
        `UPDATE employee_leaves SET leave_type=?, nature=?, interim=?, date_from=?, date_to=?,
          days_taken=?, days_remaining=?, total_days=?, debt_years=?, address_abroad=?,
          leave_year=?, updated_at=? WHERE id=?`,
        [
          row.leave_type,
          row.nature,
          row.interim,
          row.date_from,
          row.date_to,
          taken,
          remaining,
          total,
          row.debt_years ?? 0,
          row.address_abroad,
          row.leave_year,
          iso,
          row.id,
        ],
      );
    }
    await reloadExtras();
    flash(t('personnel.leaveSaved'));
  }

  async function softDeleteLeave(leaveId: string) {
    if (!canEditAttendance) return;
    if (leaves.find((x) => x.id === leaveId)?._isNew) {
      setLeaves((prev) => prev.filter((x) => x.id !== leaveId));
      return;
    }
    await runSql(`UPDATE employee_leaves SET is_deleted=1, updated_at=? WHERE id=?`, [
      new Date().toISOString(),
      leaveId,
    ]);
    await reloadExtras();
    flash(t('personnel.leaveDeleted'));
  }

  function addSick() {
    if (!canEditAttendance || !id) return;
    const now = new Date();
    const d = now.toISOString().slice(0, 10);
    const draft: SickRow = {
      id: crypto.randomUUID(),
      date_from: d,
      date_to: d,
      days: 1,
      nature: '',
      code: '',
      details: '',
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      _isNew: true,
    };
    setSickLeaves((prev) => [draft, ...prev]);
  }

  async function saveSick(row: SickRow) {
    if (!canEditAttendance || !id) return;
    if (!row.date_from || !row.date_to) {
      flash(t('personnel.sickNeedDates'), 'error');
      return;
    }
    if (row.date_to < row.date_from) {
      flash(t('personnel.dateRangeInvalid'), 'error');
      return;
    }
    const days = row.days ?? daysBetween(row.date_from, row.date_to);
    const ym = yearMonthFromDate(row.date_from);
    const y = row.year ?? ym.year;
    const m = row.month ?? ym.month;
    const iso = new Date().toISOString();
    if (row._isNew) {
      await runSql(
        `INSERT INTO employee_sick_leaves (
           id, employee_id, date_from, date_to, days, nature, code, details, year, month,
           is_closed, created_at, updated_at, is_deleted, is_synced
         ) VALUES (?,?,?,?,?,?,?,?,?,?,0,?,?,0,0)`,
        [
          row.id,
          id,
          row.date_from,
          row.date_to,
          days,
          row.nature ?? '',
          row.code ?? '',
          row.details ?? '',
          y,
          m,
          iso,
          iso,
        ],
      );
    } else {
      await runSql(
        `UPDATE employee_sick_leaves SET date_from=?, date_to=?, days=?, nature=?, code=?, details=?,
          year=?, month=?, updated_at=? WHERE id=?`,
        [
          row.date_from,
          row.date_to,
          days,
          row.nature,
          row.code,
          row.details,
          y,
          m,
          iso,
          row.id,
        ],
      );
    }
    await reloadExtras();
    flash(t('personnel.sickSaved'));
  }

  async function softDeleteSick(sickId: string) {
    if (!canEditAttendance) return;
    if (sickLeaves.find((x) => x.id === sickId)?._isNew) {
      setSickLeaves((prev) => prev.filter((x) => x.id !== sickId));
      return;
    }
    await runSql(`UPDATE employee_sick_leaves SET is_deleted=1, updated_at=? WHERE id=?`, [
      new Date().toISOString(),
      sickId,
    ]);
    await reloadExtras();
    flash(t('personnel.sickDeleted'));
  }

  const spouseDeps = deps.filter((d) => d.relation_type === 'spouse');
  const childDeps = deps.filter((d) => (d.relation_type ?? 'child') !== 'spouse');
  const isMarried = isMarriedForAllowances(worker?.marital_status);

  const inDetailWindow = isDetailWindow();
  const backButton = (variant?: 'ghost') =>
    inDetailWindow ? (
      <Button icon={Icons.cancel} variant={variant} onClick={() => void closeCurrentDetailWindow()}>
        {t('common.closeWindow')}
      </Button>
    ) : (
      <Button icon={Icons.back} variant={variant} onClick={() => go({ page: 'personnel' })}>
        {t('personnel.backList')}
      </Button>
    );

  async function goPayroll() {
    if (!id) return;
    if (!inDetailWindow) {
      go({ page: 'payroll', workerId: id });
      return;
    }
    const latest = await queryAll<{ run_id: string; payslip_id: string }>(
      `SELECT r.id AS run_id, p.id AS payslip_id
       FROM payslips p JOIN payroll_runs r ON r.id = p.run_id
       WHERE p.employee_id=? AND p.is_deleted=0 AND r.is_deleted=0
       ORDER BY r.year DESC, r.month DESC LIMIT 1`,
      [id],
    );
    const row = latest[0];
    if (!row) {
      go({ page: 'payroll', workerId: id });
      return;
    }
    await openSlipWindow(go, { runId: row.run_id, payslipId: row.payslip_id, workerId: id });
  }

  if (!id) {
    return (
      <PageFrame title={t('personnel.title')}>
        <div className="p-3">{backButton()}</div>
      </PageFrame>
    );
  }

  return (
    <PageFrame
      title={`${worker?.last_name_ar ?? ''} ${worker?.first_name_ar ?? ''}`}
      subtitle={worker?.matricule ?? id}
      command={
        <CommandBar>
          {backButton('ghost')}
          <CommandSep />
          {tab === 'identity' && canEdit && (
            <>
              <Button icon={Icons.save} variant="primary" onClick={() => void saveIdentity()}>
                {t('common.save')}
              </Button>
              <Button icon={Icons.discard}
                variant="secondary"
                onClick={() => {
                  void reloadWorker();
                  flash(t('common.discard'));
                }}
              >
                {t('common.discard')}
              </Button>
              <CommandSep />
              {worker && isWorkforceActive(worker.status_code) && (
                <Button icon={Icons.archive} variant="warning" onClick={openArchiveFromDetail}>
                  {t('personnel.archive')}
                </Button>
              )}
              {worker && !isWorkforceActive(worker.status_code) && (
                <Button icon={Icons.restore} variant="successOutline" onClick={() => setRestoreOpen(true)}>
                  {t('personnel.restore')}
                </Button>
              )}
              <CommandSep />
            </>
          )}
          {hasRole('accountant', 'admin') && id && (
            <Button icon={Icons.payroll}
              variant="secondary"
              onClick={() => void goPayroll()}
            >
              {t('personnel.goPayroll')}
            </Button>
          )}
          {id && !hasRole('accountant') && (
            <ToolbarMenu
              icon={Icons.print}
              label={t('common.print')}
              items={workerPrintReports.map((r) => ({
                id: r.kind,
                label: t(r.labelKey),
                onClick: () => openReport(r.kind),
              }))}
            />
          )}
        </CommandBar>
      }
    >
      <WorkerPendingNotice
        employeeId={id}
        refreshKey={[
          pendingTick,
          JSON.stringify(career),
          deps.length,
          worker?.children_count,
          worker?.children_over_10,
          worker?.spouse_unemployed,
          worker?.marital_status,
          worker?.filiere_code,
          worker?.employment_type,
          worker?.payment_method_id,
          worker?.bank_account_enc,
        ].join('|')}
      />
      <TabStrip
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'identity', label: t('personnel.tabIdentity') },
          { id: 'career', label: t('personnel.tabCareer') },
          { id: 'dependents', label: t('personnel.tabFamily') },
          { id: 'absences', label: t('personnel.tabAbsences') },
          { id: 'leaves', label: t('personnel.tabLeaves') },
          { id: 'sick', label: t('personnel.tabSick') },
        ]}
      />
      <div className="min-h-0 flex-1 overflow-auto p-2">
        {tab === 'identity' && worker && (
          <div className="mx-auto flex max-w-3xl flex-col gap-3">
            <IdentitySection title={t('personnel.sectionNames')}>
              <TextField
                label={t('personnel.matricule')}
                required
                disabled={!canEdit}
                value={worker.matricule ?? ''}
                onChange={(e) => setWorker({ ...worker, matricule: e.target.value })}
              />
              <Select
                label={t('personnel.gender')}
                disabled={!canEdit}
                value={worker.gender ?? ''}
                onChange={(e) => setWorker({ ...worker, gender: e.target.value })}
              >
                <option value="">—</option>
                <option value="M">{t('personnel.genderMale')}</option>
                <option value="F">{t('personnel.genderFemale')}</option>
              </Select>
              <TextField
                label={t('personnel.lastNameAr')}
                required
                disabled={!canEdit}
                value={worker.last_name_ar ?? ''}
                onChange={(e) => setWorker({ ...worker, last_name_ar: e.target.value })}
              />
              <TextField
                label={t('personnel.firstNameAr')}
                required
                disabled={!canEdit}
                value={worker.first_name_ar ?? ''}
                onChange={(e) => setWorker({ ...worker, first_name_ar: e.target.value })}
              />
              <TextField
                label={t('personnel.lastNameFr')}
                disabled={!canEdit}
                value={worker.last_name_fr ?? ''}
                onChange={(e) => setWorker({ ...worker, last_name_fr: e.target.value })}
              />
              <TextField
                label={t('personnel.firstNameFr')}
                disabled={!canEdit}
                value={worker.first_name_fr ?? ''}
                onChange={(e) => setWorker({ ...worker, first_name_fr: e.target.value })}
              />
              <TextField
                label={t('personnel.fatherName')}
                disabled={!canEdit}
                value={worker.father_name ?? ''}
                onChange={(e) => setWorker({ ...worker, father_name: e.target.value })}
              />
              <TextField
                label={t('personnel.motherName')}
                disabled={!canEdit}
                value={worker.mother_name ?? ''}
                onChange={(e) => setWorker({ ...worker, mother_name: e.target.value })}
              />
              <TextField
                label={t('personnel.fvChahid')}
                disabled={!canEdit}
                value={worker.f_v_chahid ?? ''}
                onChange={(e) => setWorker({ ...worker, f_v_chahid: e.target.value })}
              />
              {/* Administrative dossier flag from legacy import; not used in payroll calc. */}
              <p className="sm:col-span-2 -mt-1 text-[13px] text-ink-muted">{t('personnel.fvChahidHelp')}</p>
            </IdentitySection>

            <IdentitySection title={t('personnel.sectionStatus')}>
              <Select
                label={t('personnel.employmentType')}
                disabled={!canEdit}
                value={effectiveEmpType(worker.employment_type, worker.filiere_code) || worker.employment_type || ''}
                onChange={(e) => setWorker({ ...worker, employment_type: e.target.value })}
              >
                <option value="titulaire">{t('personnel.typeTitulaire')}</option>
                <option value="contractuel">{t('personnel.typeContractuel')}</option>
              </Select>
              <Select
                label={t('personnel.filiere')}
                disabled={!canEdit}
                value={worker.filiere_code ?? ''}
                onChange={(e) => setWorker({ ...worker, filiere_code: e.target.value })}
              >
                <option value="">—</option>
                <option value="administratif">{t('personnel.filiereAdmin')}</option>
                <option value="technique">{t('personnel.filiereTech')}</option>
                <option value="contractuel">{t('personnel.filiereCont')}</option>
              </Select>
              <Select
                label={t('personnel.careerState')}
                disabled={!canEdit}
                value={worker.career_state || 'employé'}
                onChange={(e) => setWorker({ ...worker, career_state: e.target.value })}
              >
                <option value="employé">{t('personnel.careerEmploye')}</option>
                <option value="retraité">{t('personnel.careerRetraite')}</option>
                <option value="transféré">{t('personnel.careerTransfere')}</option>
                <option value="mise_dispo">{t('personnel.careerMiseDispo')}</option>
                <option value="détaché">{t('personnel.careerDetache')}</option>
                <option value="démissioné">{t('personnel.careerDemissione')}</option>
              </Select>
              <TextField
                label={t('personnel.separationDate')}
                type="date"
                disabled={!canEdit || (worker.career_state || 'employé') === 'employé'}
                value={(worker.separation_date || '').replace(/\//g, '-').slice(0, 10)}
                onChange={(e) => setWorker({ ...worker, separation_date: e.target.value || null })}
              />
              <Select
                label={t('personnel.exitCode')}
                disabled={!canEdit || (worker.career_state || 'employé') === 'employé'}
                value={worker.exit_code ?? ''}
                onChange={(e) => setWorker({ ...worker, exit_code: e.target.value || null })}
              >
                <option value="">—</option>
                <option value="Retraite">{t('personnel.exitRetraite')}</option>
                <option value="Demission">{t('personnel.exitDemission')}</option>
                <option value="Mort">{t('personnel.exitMort')}</option>
                <option value="Revocation">{t('personnel.exitRevocation')}</option>
              </Select>
              <p className="sm:col-span-2 text-[13px] text-ink-muted">{t('personnel.careerStateHint')}</p>
              <Checkbox
                label={t('personnel.isHandicapped')}
                disabled={!canEdit}
                checked={!!worker.is_handicapped}
                onChange={(e) =>
                  setWorker({ ...worker, is_handicapped: e.target.checked ? 1 : 0 })
                }
              />
              <TextField
                label={t('personnel.regieDa')}
                type="number"
                min={0}
                step="0.01"
                disabled={!canEdit}
                value={worker.regie_da ?? 0}
                onChange={(e) =>
                  setWorker({ ...worker, regie_da: Math.max(0, Number(e.target.value) || 0) })
                }
              />
              <div className="sm:col-span-2 rounded-sm border border-desk bg-desk-chrome px-2 py-1.5 text-[13px]">
                <strong>{t('personnel.workforceFilter')}: </strong>
                {isWorkforceActive(worker.status_code)
                  ? t('personnel.active')
                  : t('personnel.archived')}
                {!isWorkforceActive(worker.status_code) ? (
                  <span className="ms-1 text-ink-muted">— {t('personnel.archivedHint')}</span>
                ) : null}
              </div>
            </IdentitySection>

            <IdentitySection title={t('personnel.sectionContact')}>
              <TextField
                label={t('personnel.phone')}
                type="tel"
                inputMode="tel"
                disabled={!canEdit}
                value={worker.phone ?? ''}
                error={phoneError}
                onChange={(e) => {
                  setPhoneError(null);
                  setWorker({ ...worker, phone: e.target.value });
                }}
              />
              <TextField
                label={t('personnel.address')}
                disabled={!canEdit}
                value={worker.address ?? ''}
                onChange={(e) => setWorker({ ...worker, address: e.target.value })}
              />
            </IdentitySection>

            <IdentitySection title={t('personnel.sectionPayment')}>
              <Select
                label={t('personnel.paymentBank')}
                disabled={!canEdit}
                value={worker.bank_id ?? ''}
                onChange={(e) => {
                  const bankId = e.target.value || null;
                  const bank = banks.find((b) => b.id === bankId);
                  setWorker({
                    ...worker,
                    bank_id: bankId,
                    payment_method_id: bank?.payment_method_id ?? null,
                  });
                }}
              >
                <option value="">{t('personnel.paymentBankNone')}</option>
                {banks.map((b) => {
                  const abr = pickArFr(i18n.language, b.abr_ar, b.abr_fr) || b.code || '';
                  const label = b.code && abr && abr !== b.code ? `${b.code} — ${abr}` : b.code || abr || b.id;
                  return (
                    <option key={b.id} value={b.id}>
                      {label}
                    </option>
                  );
                })}
              </Select>
              <TextField
                label={t('personnel.bankAccount')}
                disabled={!canEdit}
                inputMode="numeric"
                autoComplete="off"
                placeholder={t('personnel.bankAccountPlaceholder')}
                value={bankAccount}
                onChange={(e) => setBankAccount(e.target.value)}
              />
              <div className="sm:col-span-2 rounded-sm border border-desk bg-desk-chrome px-2 py-1.5 text-[13px]">
                <strong>{t('personnel.paymentChannel')}: </strong>
                {paymentChannelHint ?? t('personnel.paymentChannelNone')}
                {selectedBank?.pm_code ? (
                  <span className="ms-1 text-ink-muted">
                    ({selectedBank.pm_code}
                    {pickArFr(i18n.language, selectedBank.pm_name_ar, selectedBank.pm_name_fr)
                      ? ` — ${pickArFr(i18n.language, selectedBank.pm_name_ar, selectedBank.pm_name_fr)}`
                      : ''}
                    )
                  </span>
                ) : null}
              </div>
              <p className="sm:col-span-2 -mt-1 text-[13px] text-ink-muted">{t('personnel.paymentHelp')}</p>
            </IdentitySection>

            <IdentitySection title={t('personnel.sectionFamily')}>
              <Select
                label={t('personnel.maritalStatus')}
                disabled={!canEdit}
                value={normalizeMaritalStatus(worker.marital_status) ?? ''}
                onChange={(e) => {
                  const v = e.target.value || null;
                  setWorker({
                    ...worker,
                    marital_status: v,
                    spouse_unemployed: isMarriedForAllowances(v) ? worker.spouse_unemployed : 0,
                  });
                }}
              >
                <option value="">—</option>
                <option value="أعزب">{t('personnel.maritalSingle')}</option>
                <option value="متزوج">{t('personnel.maritalMarried')}</option>
                <option value="مطلق">{t('personnel.maritalDivorced')}</option>
                <option value="أرمل">{t('personnel.maritalWidowed')}</option>
              </Select>
              <Checkbox
                label={t('personnel.spouseUnemployed')}
                disabled={!canEdit || !isMarriedForAllowances(worker.marital_status)}
                checked={
                  isMarriedForAllowances(worker.marital_status) && !!worker.spouse_unemployed
                }
                onChange={(e) =>
                  setWorker({ ...worker, spouse_unemployed: e.target.checked ? 1 : 0 })
                }
              />
              <TextField
                label={t('personnel.childrenCount')}
                type="number"
                min={0}
                disabled={!canEdit}
                value={worker.children_count ?? 0}
                onChange={(e) => {
                  const nextCount = Math.max(0, Math.round(Number(e.target.value) || 0));
                  setWorker({
                    ...worker,
                    children_count: nextCount,
                    children_over_10: Math.min(nextCount, Math.max(0, worker.children_over_10 ?? 0)),
                  });
                }}
              />
              <TextField
                label={t('personnel.childrenOver10')}
                type="number"
                min={0}
                max={Math.max(0, worker.children_count ?? 0)}
                disabled={!canEdit}
                value={Math.min(
                  Math.max(0, worker.children_count ?? 0),
                  Math.max(0, worker.children_over_10 ?? 0),
                )}
                onChange={(e) => {
                  const max = Math.max(0, worker.children_count ?? 0);
                  const next = Math.min(max, Math.max(0, Math.round(Number(e.target.value) || 0)));
                  setWorker({ ...worker, children_over_10: next });
                }}
              />
              <p className="sm:col-span-2 rounded-sm border border-desk bg-admin-50 px-2 py-1.5 text-[13px] text-admin-600">
                {t('personnel.familyPayHelp')}
              </p>
            </IdentitySection>

            <IdentitySection title={t('personnel.sectionDatesSocial')}>
              <TextField
                label={t('personnel.hireDate')}
                type="date"
                disabled={!canEdit}
                value={(worker.hire_date || '').replace(/\//g, '-').slice(0, 10)}
                onChange={(e) => setWorker({ ...worker, hire_date: e.target.value })}
              />
              <TextField
                label={t('personnel.nominationDate')}
                type="date"
                disabled={!canEdit}
                value={(worker.nomination_date || '').replace(/\//g, '-').slice(0, 10)}
                onChange={(e) => setWorker({ ...worker, nomination_date: e.target.value || null })}
              />
              <TextField
                label={t('personnel.nin')}
                disabled={!canEdit}
                value={worker.nin ?? ''}
                onChange={(e) => setWorker({ ...worker, nin: e.target.value })}
              />
              <TextField
                label={t('personnel.cnas')}
                disabled={!canEdit}
                value={worker.cnas_number ?? ''}
                onChange={(e) => setWorker({ ...worker, cnas_number: e.target.value })}
              />
              <p className="sm:col-span-2 -mt-1 text-[13px] text-ink-muted">{t('personnel.ninHelp')}</p>
              <TextField
                label={t('personnel.mutuelleNumber')}
                disabled={!canEdit}
                value={worker.mutuelle_number ?? ''}
                onChange={(e) => setWorker({ ...worker, mutuelle_number: e.target.value })}
              />
              <TextField
                label={t('personnel.mutuelleCode')}
                disabled={!canEdit}
                value={worker.mutuelle_code ?? ''}
                onChange={(e) => setWorker({ ...worker, mutuelle_code: e.target.value })}
              />
            </IdentitySection>

            <IdentitySection title={t('personnel.sectionAdminCodes')}>
              <TextField
                label={t('personnel.budgetCode')}
                disabled={!canEdit}
                value={worker.budget_code ?? ''}
                onChange={(e) => setWorker({ ...worker, budget_code: e.target.value })}
              />
              <TextField
                label={t('personnel.fonctionCode')}
                disabled={!canEdit}
                value={worker.fonction_code ?? ''}
                onChange={(e) => setWorker({ ...worker, fonction_code: e.target.value })}
              />
              <TextField
                label={t('personnel.catSecOrigine')}
                disabled={!canEdit}
                value={worker.cat_sec_origine ?? ''}
                onChange={(e) => setWorker({ ...worker, cat_sec_origine: e.target.value })}
              />
              <TextField
                label={t('personnel.alnOcFln')}
                disabled={!canEdit}
                value={worker.aln_oc_fln ?? ''}
                onChange={(e) => setWorker({ ...worker, aln_oc_fln: e.target.value })}
              />
            </IdentitySection>
          </div>
        )}
        {tab === 'career' && (
          <div className="space-y-2">
            <p className="rounded-sm border border-desk bg-admin-50 px-2 py-1.5 text-[13px] text-admin-600">
              {t('personnel.careerHelp')}
            </p>
            {canEdit && (
              <Button icon={Icons.add} variant="primary" onClick={() => void addCareer()}>
                {t('personnel.addCareer')}
              </Button>
            )}
            {postes.length === 0 && (
              <p className="text-xs text-danger">{t('personnel.careerPosteLoadError')}</p>
            )}
            {career.map((c) => {
              const lang = i18n.language;
              const posteVal = posteSelectValue(c);
              const customPts =
                posteVal.startsWith('__pts:') && c.poste_superieur_index != null
                  ? Number(c.poste_superieur_index)
                  : null;
              return (
              <div key={c.id} className="grid gap-1.5 border border-desk bg-desk-raised p-2 sm:grid-cols-3">
                <Select
                  label={t('personnel.careerGrade')}
                  disabled={!canEdit}
                  value={c.grade_id ?? ''}
                  onChange={(e) =>
                    patchCareer(c.id, { grade_id: e.target.value || null })
                  }
                >
                  <option value="">—</option>
                  {grades.map((g) => (
                    <option key={g.id} value={g.id}>
                      {pickArFr(lang, g.name_ar, g.name_fr)}
                    </option>
                  ))}
                </Select>
                <Select
                  label={t('personnel.careerCategory')}
                  disabled={!canEdit}
                  value={c.category_no ?? ''}
                  onChange={(e) =>
                    onCategoryChange(
                      c.id,
                      e.target.value === '' ? null : Number(e.target.value),
                    )
                  }
                >
                  <option value="">—</option>
                  {categories.map((cat) => (
                    <option key={cat.category_no} value={cat.category_no}>
                      {t('personnel.careerCategoryOption', {
                        n: cat.category_no,
                        pi: cat.base_index,
                      })}
                    </option>
                  ))}
                </Select>
                <Select
                  label={t('personnel.careerEchelon')}
                  disabled={!canEdit}
                  value={c.echelon ?? ''}
                  onChange={(e) =>
                    onEchelonChange(
                      c.id,
                      e.target.value === '' ? null : Number(e.target.value),
                    )
                  }
                >
                  <option value="">—</option>
                  {Array.from({ length: 13 }, (_, i) => i).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                  <option value={CONTRACT_ECHELON}>{t('personnel.careerEchelonContract')}</option>
                </Select>
                <TextField
                  label={t('personnel.careerSection')}
                  disabled={!canEdit}
                  value={c.section ?? ''}
                  onChange={(e) => patchCareer(c.id, { section: e.target.value || null })}
                />
                <div className="grid grid-cols-1 items-end gap-1.5 sm:col-span-2 sm:grid-cols-[3fr_5fr]">
                  <TextField
                    label={t('personnel.careerBaseIndex')}
                    type="number"
                    min={0}
                    readOnly
                    disabled
                    value={c.base_index ?? ''}
                  />
                  {c.echelon === CONTRACT_ECHELON ? (
                    <div className="flex items-end gap-1">
                      <TextField
                        className="min-w-0 flex-1"
                        label={t('personnel.careerContractYears')}
                        type="number"
                        min={0}
                        step={1}
                        disabled={!canEdit}
                        value={Math.round((c.echelon_index ?? 0) / CONTRACT_IEP_PER_YEAR)}
                        onChange={(e) => {
                          const years = Math.max(0, Math.round(Number(e.target.value) || 0));
                          patchCareer(c.id, { echelon_index: years * CONTRACT_IEP_PER_YEAR });
                        }}
                      />
                      <span
                        dir="ltr"
                        className="flex h-[26px] min-w-[3.5rem] shrink-0 items-center justify-center rounded-sm border border-desk bg-desk-sunken px-1.5 font-mono text-xs text-desk-muted tabular-nums"
                      >
                        {(((c.echelon_index ?? 0) / 10) || 0).toLocaleString(i18n.language, {
                          maximumFractionDigits: 2,
                        })}
                        %
                      </span>
                    </div>
                  ) : (
                    <TextField
                      label={t('personnel.careerEchelonIndex')}
                      type="number"
                      min={0}
                      readOnly
                      disabled
                      value={c.echelon_index ?? ''}
                    />
                  )}
                </div>
                <Select
                  label={t('personnel.careerPoste')}
                  disabled={!canEdit}
                  value={posteVal.startsWith('__pts:') ? posteVal : posteVal}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.startsWith('__pts:')) return;
                    void onPosteChange(c.id, v);
                  }}
                >
                  <option value="">{t('personnel.careerPosteNone')}</option>
                  {customPts != null && (
                    <option value={`__pts:${customPts}`}>
                      {t('personnel.careerPosteCustom', { n: customPts })}
                    </option>
                  )}
                  {postes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {pickArFr(lang, p.name_ar, p.name_fr)} ({p.points}
                      {p.scale_code === 'ancienne'
                        ? ` — ${t('personnel.careerPosteScaleAncienne')}`
                        : ''}
                      )
                    </option>
                  ))}
                </Select>
                {canEdit &&
                  c.poste_superieur_index != null &&
                  c.poste_superieur_index !== 0 && (
                    <div className="flex items-end">
                      <Button icon={Icons.clear} variant="secondary" onClick={() => void clearCareerPoste(c)}>
                        {t('personnel.careerClearPoste')}
                      </Button>
                    </div>
                  )}
                <TextField
                  label={t('personnel.careerPsIndex')}
                  type="number"
                  min={0}
                  readOnly
                  disabled
                  value={c.poste_superieur_index ?? ''}
                />
                <TextField
                  label={t('personnel.careerFrom')}
                  type="date"
                  required
                  disabled={!canEdit}
                  value={(c.effective_from || '').replace(/\//g, '-').slice(0, 10)}
                  onChange={(e) => patchCareer(c.id, { effective_from: e.target.value })}
                />
                <TextField
                  label={t('personnel.careerTo')}
                  type="date"
                  disabled={!canEdit}
                  value={(c.effective_to || '').replace(/\//g, '-').slice(0, 10)}
                  onChange={(e) =>
                    patchCareer(c.id, { effective_to: e.target.value || null })
                  }
                />
                {canEdit && (
                  <div className="flex items-end justify-end gap-1.5 sm:col-span-3">
                    <Button icon={Icons.save} variant={c._isNew ? 'primary' : 'secondary'} onClick={() => void saveCareer(c)}>
                      {c._isNew ? t('common.save') : t('common.edit')}
                    </Button>
                    <Button icon={Icons.delete}
                      variant="danger"
                      onClick={() => (c._isNew ? discardCareer(c.id) : setConfirmCareer(c.id))}
                    >
                      {t('personnel.deleteCareer')}
                    </Button>
                  </div>
                )}
              </div>
              );
            })}
            {career.length === 0 && <p className="text-xs text-admin-400">{t('personnel.noCareer')}</p>}
          </div>
        )}
        {tab === 'dependents' && (
          <div className="space-y-3">
            <p className="rounded-sm border border-desk bg-admin-50 px-2 py-1.5 text-[13px] text-admin-600">
              {t('personnel.familyHelp')}
            </p>

            <section className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[13px] font-semibold text-navy">{t('personnel.sectionSpouse')}</h3>
                {canEdit && isMarried && (
                  <Button icon={Icons.add} variant="secondary" onClick={() => void addDependent('spouse')}>
                    {t('personnel.addSpouse')}
                  </Button>
                )}
                {!isMarried && (
                  <span className="text-[13px] text-ink-muted">{t('personnel.spouseOnlyIfMarried')}</span>
                )}
              </div>
              {spouseDeps.map((d) => (
                <div key={d.id} className="grid gap-1.5 border border-desk bg-desk-raised p-2 sm:grid-cols-2">
                  <TextField
                    label={t('personnel.depName')}
                    required
                    disabled={!canEdit}
                    value={d.full_name ?? ''}
                    onChange={(e) =>
                      setDeps((prev) =>
                        prev.map((x) => (x.id === d.id ? { ...x, full_name: e.target.value } : x)),
                      )
                    }
                  />
                  <TextField
                    label={t('personnel.depBirth')}
                    type="date"
                    disabled={!canEdit}
                    value={(d.birth_date || '').replace(/\//g, '-').slice(0, 10)}
                    onChange={(e) =>
                      setDeps((prev) =>
                        prev.map((x) => (x.id === d.id ? { ...x, birth_date: e.target.value } : x)),
                      )
                    }
                  />
                  <Select
                    label={t('personnel.depGender')}
                    disabled={!canEdit}
                    value={d.gender ?? ''}
                    onChange={(e) =>
                      setDeps((prev) =>
                        prev.map((x) => (x.id === d.id ? { ...x, gender: e.target.value } : x)),
                      )
                    }
                  >
                    <option value="">—</option>
                    <option value="M">{t('personnel.genderMale')}</option>
                    <option value="F">{t('personnel.genderFemale')}</option>
                  </Select>
                  <Checkbox
                    label={t('personnel.spouseUnemployed')}
                    disabled={!canEdit}
                    checked={!!d.is_unemployed}
                    onChange={(e) =>
                      setDeps((prev) =>
                        prev.map((x) =>
                          x.id === d.id ? { ...x, is_unemployed: e.target.checked ? 1 : 0 } : x,
                        ),
                      )
                    }
                  />
                  {canEdit && (
                    <div className="flex items-end justify-end gap-1.5 sm:col-span-2">
                      <Button icon={Icons.save} variant={d._isNew ? 'primary' : 'secondary'} onClick={() => void saveDep(d)}>
                        {d._isNew ? t('common.save') : t('common.edit')}
                      </Button>
                      <Button icon={Icons.delete} variant="danger" onClick={() => (d._isNew ? discardDep(d.id) : setConfirmDep(d.id))}>
                        {t('common.delete')}
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              {spouseDeps.length === 0 && (
                <p className="text-xs text-admin-400">{t('personnel.noSpouse')}</p>
              )}
            </section>

            <section className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[13px] font-semibold text-navy">{t('personnel.sectionChildren')}</h3>
                {canEdit && (
                  <Button icon={Icons.add} variant="primary" onClick={() => void addDependent('child')}>
                    {t('personnel.addChild')}
                  </Button>
                )}
              </div>
              {childDeps.map((d) => (
                <div key={d.id} className="grid gap-1.5 border border-desk bg-desk-raised p-2 sm:grid-cols-2">
                  <TextField
                    label={t('personnel.depName')}
                    required
                    disabled={!canEdit}
                    value={d.full_name ?? ''}
                    onChange={(e) =>
                      setDeps((prev) =>
                        prev.map((x) => (x.id === d.id ? { ...x, full_name: e.target.value } : x)),
                      )
                    }
                  />
                  <TextField
                    label={t('personnel.depBirth')}
                    type="date"
                    disabled={!canEdit}
                    value={(d.birth_date || '').replace(/\//g, '-').slice(0, 10)}
                    onChange={(e) =>
                      setDeps((prev) =>
                        prev.map((x) => (x.id === d.id ? { ...x, birth_date: e.target.value } : x)),
                      )
                    }
                  />
                  <Select
                    label={t('personnel.depGender')}
                    disabled={!canEdit}
                    value={d.gender ?? ''}
                    onChange={(e) =>
                      setDeps((prev) =>
                        prev.map((x) => (x.id === d.id ? { ...x, gender: e.target.value } : x)),
                      )
                    }
                  >
                    <option value="">—</option>
                    <option value="M">{t('personnel.genderMale')}</option>
                    <option value="F">{t('personnel.genderFemale')}</option>
                  </Select>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:col-span-full">
                    <Checkbox
                      label={t('personnel.depInSchool')}
                      disabled={!canEdit}
                      checked={!!d.in_school}
                      onChange={(e) =>
                        setDeps((prev) =>
                          prev.map((x) =>
                            x.id === d.id ? { ...x, in_school: e.target.checked ? 1 : 0 } : x,
                          ),
                        )
                      }
                    />
                    {!isMaleDependentGender(d.gender) && (
                      <Checkbox
                        label={t('personnel.depExcludeAf')}
                        disabled={!canEdit}
                        checked={!!d.is_excluded_af}
                        onChange={(e) =>
                          setDeps((prev) =>
                            prev.map((x) =>
                              x.id === d.id
                                ? { ...x, is_excluded_af: e.target.checked ? 1 : 0 }
                                : x,
                            ),
                          )
                        }
                      />
                    )}
                  </div>
                  {canEdit && (
                    <div className="flex items-end justify-end gap-1.5 sm:col-span-2">
                      <Button icon={Icons.save} variant={d._isNew ? 'primary' : 'secondary'} onClick={() => void saveDep(d)}>
                        {d._isNew ? t('common.save') : t('common.edit')}
                      </Button>
                      <Button icon={Icons.delete} variant="danger" onClick={() => (d._isNew ? discardDep(d.id) : setConfirmDep(d.id))}>
                        {t('common.delete')}
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              {childDeps.length === 0 && (
                <p className="text-xs text-admin-400">{t('personnel.noChildren')}</p>
              )}
            </section>
          </div>
        )}
        {tab === 'absences' && (
          <div className="space-y-2">
            {canEditAttendance && (
              <Button icon={Icons.add} variant="primary" onClick={() => void addAbsence()}>
                {t('personnel.addAbsence')}
              </Button>
            )}
            <p className="text-[13px] text-ink-muted">{t('personnel.ymFromDatesHint')}</p>
            {absences.length === 0 && (
              <div className="space-y-1">
                <p className="text-xs text-admin-400">{t('personnel.noAbsences')}</p>
                <p className="text-[13px] text-ink-muted">{t('personnel.noAbsencesHint')}</p>
              </div>
            )}
            {absences.map((a) => (
              <div key={a.id} className="grid gap-1.5 border border-desk bg-desk-raised p-2 sm:grid-cols-3">
                <TextField
                  label={t('personnel.absenceFrom')}
                  type="date"
                  disabled={!canEditAttendance}
                  value={(a.date_from || '').slice(0, 10)}
                  onChange={(e) =>
                    setAbsences((prev) =>
                      prev.map((x) =>
                        x.id === a.id ? patchAbsence(x, { date_from: e.target.value }) : x,
                      ),
                    )
                  }
                />
                <TextField
                  label={t('personnel.absenceTo')}
                  type="date"
                  disabled={!canEditAttendance}
                  value={(a.date_to || '').slice(0, 10)}
                  onChange={(e) =>
                    setAbsences((prev) =>
                      prev.map((x) =>
                        x.id === a.id ? patchAbsence(x, { date_to: e.target.value }) : x,
                      ),
                    )
                  }
                />
                <TextField
                  label={t('personnel.absenceDays')}
                  type="number"
                  disabled={!canEditAttendance}
                  value={String(a.days ?? '')}
                  onChange={(e) =>
                    setAbsences((prev) =>
                      prev.map((x) =>
                        x.id === a.id ? { ...x, days: Number(e.target.value) || 0 } : x,
                      ),
                    )
                  }
                />
                <TextField
                  label={t('personnel.absenceYear')}
                  type="number"
                  disabled
                  value={String(a.year ?? '')}
                />
                <TextField
                  label={t('personnel.absenceMonth')}
                  type="number"
                  disabled
                  value={String(a.month ?? '')}
                />
                <TextField
                  label={t('personnel.absenceReason')}
                  disabled={!canEditAttendance}
                  value={a.reason ?? ''}
                  onChange={(e) =>
                    setAbsences((prev) =>
                      prev.map((x) => (x.id === a.id ? { ...x, reason: e.target.value } : x)),
                    )
                  }
                />
                {canEditAttendance && (
                  <div className="flex items-end justify-end gap-1.5 sm:col-span-3">
                    <Button icon={Icons.save} variant={a._isNew ? 'primary' : 'secondary'} onClick={() => void saveAbsence(a)}>
                      {a._isNew ? t('common.save') : t('common.edit')}
                    </Button>
                    <Button icon={Icons.delete} variant="danger" onClick={() => void softDeleteAbsence(a.id)}>
                      {t('personnel.deleteAbsence')}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {tab === 'leaves' && (
          <div className="space-y-2">
            {canEditAttendance && (
              <Button icon={Icons.add} variant="primary" onClick={() => void addLeave()}>
                {t('personnel.addLeave')}
              </Button>
            )}
            <p className="text-[13px] text-ink-muted">{t('personnel.leaveAutoHint')}</p>
            {leaves.length === 0 && (
              <div className="space-y-1">
                <p className="text-xs text-admin-400">{t('personnel.noLeaves')}</p>
                <p className="text-[13px] text-ink-muted">{t('personnel.noLeavesHint')}</p>
              </div>
            )}
            {leaves.map((lv) => (
              <div key={lv.id} className="grid gap-1.5 border border-desk bg-desk-raised p-2 sm:grid-cols-3">
                <TextField
                  label={t('personnel.leaveType')}
                  disabled={!canEditAttendance}
                  value={lv.leave_type ?? ''}
                  onChange={(e) =>
                    setLeaves((prev) =>
                      prev.map((x) => (x.id === lv.id ? { ...x, leave_type: e.target.value } : x)),
                    )
                  }
                />
                <TextField
                  label={t('personnel.leaveNature')}
                  disabled={!canEditAttendance}
                  value={lv.nature ?? ''}
                  onChange={(e) =>
                    setLeaves((prev) =>
                      prev.map((x) => (x.id === lv.id ? { ...x, nature: e.target.value } : x)),
                    )
                  }
                />
                <TextField
                  label={t('personnel.leaveInterim')}
                  disabled={!canEditAttendance}
                  value={lv.interim ?? ''}
                  onChange={(e) =>
                    setLeaves((prev) =>
                      prev.map((x) => (x.id === lv.id ? { ...x, interim: e.target.value } : x)),
                    )
                  }
                />
                <TextField
                  label={t('personnel.absenceFrom')}
                  type="date"
                  disabled={!canEditAttendance}
                  value={(lv.date_from || '').slice(0, 10)}
                  onChange={(e) =>
                    setLeaves((prev) =>
                      prev.map((x) =>
                        x.id === lv.id ? patchLeave(x, { date_from: e.target.value }) : x,
                      ),
                    )
                  }
                />
                <TextField
                  label={t('personnel.absenceTo')}
                  type="date"
                  disabled={!canEditAttendance}
                  value={(lv.date_to || '').slice(0, 10)}
                  onChange={(e) =>
                    setLeaves((prev) =>
                      prev.map((x) =>
                        x.id === lv.id ? patchLeave(x, { date_to: e.target.value }) : x,
                      ),
                    )
                  }
                />
                <TextField
                  label={t('personnel.leaveYear')}
                  type="number"
                  disabled={!canEditAttendance}
                  value={String(lv.leave_year ?? '')}
                  onChange={(e) =>
                    setLeaves((prev) =>
                      prev.map((x) =>
                        x.id === lv.id
                          ? patchLeave(x, { leave_year: Number(e.target.value) || null })
                          : x,
                      ),
                    )
                  }
                />
                <TextField
                  label={t('personnel.leaveTaken')}
                  type="number"
                  disabled={!canEditAttendance}
                  value={String(lv.days_taken ?? '')}
                  onChange={(e) =>
                    setLeaves((prev) =>
                      prev.map((x) =>
                        x.id === lv.id
                          ? patchLeave(x, { days_taken: Number(e.target.value) || 0 })
                          : x,
                      ),
                    )
                  }
                />
                <TextField
                  label={t('personnel.leaveRemaining')}
                  type="number"
                  disabled
                  value={String(lv.days_remaining ?? '')}
                />
                <TextField
                  label={t('personnel.leaveTotal')}
                  type="number"
                  disabled={!canEditAttendance}
                  value={String(lv.total_days ?? '')}
                  onChange={(e) =>
                    setLeaves((prev) =>
                      prev.map((x) =>
                        x.id === lv.id
                          ? patchLeave(x, { total_days: Number(e.target.value) || 0 })
                          : x,
                      ),
                    )
                  }
                />
                <TextField
                  label={t('personnel.leaveDebt')}
                  type="number"
                  disabled={!canEditAttendance}
                  value={String(lv.debt_years ?? '')}
                  onChange={(e) =>
                    setLeaves((prev) =>
                      prev.map((x) =>
                        x.id === lv.id ? { ...x, debt_years: Number(e.target.value) || 0 } : x,
                      ),
                    )
                  }
                />
                <TextField
                  label={t('personnel.leaveAddress')}
                  className="sm:col-span-2"
                  disabled={!canEditAttendance}
                  value={lv.address_abroad ?? ''}
                  onChange={(e) =>
                    setLeaves((prev) =>
                      prev.map((x) =>
                        x.id === lv.id ? { ...x, address_abroad: e.target.value } : x,
                      ),
                    )
                  }
                />
                {canEditAttendance && (
                  <div className="flex items-end justify-end gap-1.5 sm:col-span-3">
                    <Button icon={Icons.save} variant={lv._isNew ? 'primary' : 'secondary'} onClick={() => void saveLeave(lv)}>
                      {lv._isNew ? t('common.save') : t('common.edit')}
                    </Button>
                    <Button icon={Icons.delete} variant="danger" onClick={() => void softDeleteLeave(lv.id)}>
                      {t('personnel.deleteLeave')}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {tab === 'sick' && (
          <div className="space-y-2">
            {canEditAttendance && (
              <Button icon={Icons.add} variant="primary" onClick={() => void addSick()}>
                {t('personnel.addSick')}
              </Button>
            )}
            <p className="text-[13px] text-ink-muted">{t('personnel.ymFromDatesHint')}</p>
            {sickLeaves.length === 0 && (
              <div className="space-y-1">
                <p className="text-xs text-admin-400">{t('personnel.noSick')}</p>
                <p className="text-[13px] text-ink-muted">{t('personnel.noSickHint')}</p>
              </div>
            )}
            {sickLeaves.map((s) => (
              <div key={s.id} className="grid gap-1.5 border border-desk bg-desk-raised p-2 sm:grid-cols-3">
                <TextField
                  label={t('personnel.absenceFrom')}
                  type="date"
                  disabled={!canEditAttendance}
                  value={(s.date_from || '').slice(0, 10)}
                  onChange={(e) =>
                    setSickLeaves((prev) =>
                      prev.map((x) =>
                        x.id === s.id ? patchSick(x, { date_from: e.target.value }) : x,
                      ),
                    )
                  }
                />
                <TextField
                  label={t('personnel.absenceTo')}
                  type="date"
                  disabled={!canEditAttendance}
                  value={(s.date_to || '').slice(0, 10)}
                  onChange={(e) =>
                    setSickLeaves((prev) =>
                      prev.map((x) =>
                        x.id === s.id ? patchSick(x, { date_to: e.target.value }) : x,
                      ),
                    )
                  }
                />
                <TextField
                  label={t('personnel.absenceDays')}
                  type="number"
                  disabled={!canEditAttendance}
                  value={String(s.days ?? '')}
                  onChange={(e) =>
                    setSickLeaves((prev) =>
                      prev.map((x) =>
                        x.id === s.id ? { ...x, days: Number(e.target.value) || 0 } : x,
                      ),
                    )
                  }
                />
                <TextField
                  label={t('personnel.absenceYear')}
                  type="number"
                  disabled
                  value={String(s.year ?? '')}
                />
                <TextField
                  label={t('personnel.absenceMonth')}
                  type="number"
                  disabled
                  value={String(s.month ?? '')}
                />
                <TextField
                  label={t('personnel.sickNature')}
                  disabled={!canEditAttendance}
                  value={s.nature ?? ''}
                  onChange={(e) =>
                    setSickLeaves((prev) =>
                      prev.map((x) => (x.id === s.id ? { ...x, nature: e.target.value } : x)),
                    )
                  }
                />
                <TextField
                  label={t('personnel.sickCode')}
                  disabled={!canEditAttendance}
                  value={s.code ?? ''}
                  onChange={(e) =>
                    setSickLeaves((prev) =>
                      prev.map((x) => (x.id === s.id ? { ...x, code: e.target.value } : x)),
                    )
                  }
                />
                <TextField
                  label={t('personnel.sickDetails')}
                  disabled={!canEditAttendance}
                  value={s.details ?? ''}
                  onChange={(e) =>
                    setSickLeaves((prev) =>
                      prev.map((x) => (x.id === s.id ? { ...x, details: e.target.value } : x)),
                    )
                  }
                />
                {canEditAttendance && (
                  <div className="flex items-end justify-end gap-1.5 sm:col-span-3">
                    <Button icon={Icons.save} variant={s._isNew ? 'primary' : 'secondary'} onClick={() => void saveSick(s)}>
                      {s._isNew ? t('common.save') : t('common.edit')}
                    </Button>
                    <Button icon={Icons.delete} variant="danger" onClick={() => void softDeleteSick(s.id)}>
                      {t('personnel.deleteSick')}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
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
                  const lang = i18n.language?.startsWith('fr') ? 'fr' : 'ar';
                  const before =
                    d.beforeText ??
                    formatPlainPayValue(d.key, d.before, t as (k: string) => string);
                  const after =
                    d.afterText ??
                    formatPlainPayValue(d.key, d.after, t as (k: string) => string);
                  return (
                    <li key={d.key}>
                      <span className="font-medium">
                        {lang === 'fr' ? d.label_fr : d.label_ar}:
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
      <ConfirmDialog
        open={!!confirmDep}
        title={t('personnel.deleteDep')}
        message={t('personnel.deleteDepConfirm')}
        danger
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmDep(null)}
        onConfirm={() => confirmDep && void softDeleteDep(confirmDep)}
      />
      <ConfirmDialog
        open={!!confirmCareer}
        title={t('personnel.deleteCareer')}
        message={t('personnel.deleteCareerConfirm')}
        danger
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmCareer(null)}
        onConfirm={() => confirmCareer && void softDeleteCareer(confirmCareer)}
      />
      <Dialog
        open={archiveOpen}
        title={t('personnel.archive')}
        onClose={() => setArchiveOpen(false)}
        footer={
          <>
            <Button icon={Icons.cancel} variant="secondary" onClick={() => setArchiveOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button icon={Icons.archive}
              variant="danger"
              disabled={!archiveSepDate}
              onClick={() => void confirmArchiveDetail()}
            >
              {t('personnel.archive')}
            </Button>
          </>
        }
      >
        <p className="mb-2 text-[13px] text-ink-muted">{t('personnel.archiveHelp')}</p>
        <Select
          label={t('personnel.careerState')}
          value={archiveCareer}
          onChange={(e) => setArchiveCareer(e.target.value)}
        >
          <option value="retraité">{t('personnel.careerRetraite')}</option>
          <option value="transféré">{t('personnel.careerTransfere')}</option>
          <option value="mise_dispo">{t('personnel.careerMiseDispo')}</option>
          <option value="détaché">{t('personnel.careerDetache')}</option>
          <option value="démissioné">{t('personnel.careerDemissione')}</option>
        </Select>
        <TextField
          label={t('personnel.separationDate')}
          type="date"
          value={archiveSepDate}
          onChange={(e) => setArchiveSepDate(e.target.value)}
        />
      </Dialog>
      <ConfirmDialog
        open={restoreOpen}
        title={t('personnel.restore')}
        message={t('personnel.restoreConfirm')}
        confirmLabel={t('personnel.restore')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setRestoreOpen(false)}
        onConfirm={() => void confirmRestoreDetail()}
      />
    </PageFrame>
  );
}
