import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
  PageFrame,
  Select,
  SplitPane,
  StatusMsg,
  TabStrip,
  TextField,
  ToolbarField,
  ToolbarMenu,
  ToolbarSelect,
} from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import {
  empTypeLabel,
  filiereLabel,
  normalizeEmpType,
  pickArFr,
} from '../../lib/labels';
import { useAuth } from '../auth/types';
import { useCanEditPersonnel } from '../auth/personnelEditAccess';
import { scheduleAfterMutation } from '../sync';
import {
  countChildrenForAf,
  countChildrenForMajoration,
  echelonPointsFromScale,
  isMarriedForAllowances,
  isWorkforceActive,
  normalizeCareerState,
  normalizeStatusCode,
  type CategoryScaleRow,
} from '@paie/shared';
import { usePayrollReport } from '../payroll/PayrollReportProvider';
import type { PersonnelReportKind } from './personnelReports';
import {
  personnelReportsForListPage,
  personnelReportsForWorkerPage,
} from './personnelReports';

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
  children_count: number | null;
  children_over_10: number | null;
  gender: string | null;
  address: string | null;
  cnas_number: string | null;
  service_id: string | null;
}

interface CareerRow {
  id: string;
  grade_id: string | null;
  category_no: number | null;
  echelon: number | null;
  base_index: number | null;
  echelon_index: number | null;
  poste_superieur_index: number | null;
  effective_from: string;
  effective_to: string | null;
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
}

interface DepRow {
  id: string;
  full_name: string | null;
  birth_date: string | null;
  gender: string | null;
  in_school: number | null;
  relation_type: string | null;
  is_unemployed: number | null;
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
}

export function PersonnelListPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { go, hasRole, nav } = useAuth();
  const canEdit = useCanEditPersonnel();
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
  const [archiveTarget, setArchiveTarget] = useState<WorkerRow | null>(null);
  const [archiveCareer, setArchiveCareer] = useState('démissioné');
  const [archiveSepDate, setArchiveSepDate] = useState('');
  const [restoreId, setRestoreId] = useState<string | null>(null);

  // Restore list selection when returning from detail / payroll
  useEffect(() => {
    if (typeof nav.workerId === 'string' && nav.workerId) {
      setSelectedId(nav.workerId);
    }
  }, [nav.workerId]);

  async function reload() {
    const data = await queryAll<WorkerRow>(
      `SELECT id, matricule, last_name_ar, first_name_ar, last_name_fr, first_name_fr,
              employment_type, status_code, career_state, separation_date, filiere_code, phone, nin, hire_date,
              children_count, children_over_10, gender, address, cnas_number, service_id
       FROM employees WHERE is_deleted=0 ORDER BY last_name_ar, first_name_ar`,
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

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (typeFilter) {
        const n = normalizeEmpType(r.employment_type);
        if (n !== typeFilter && r.employment_type !== typeFilter) return false;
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

  async function createWorker() {
    if (!canEdit) return;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await runSql(
      `INSERT INTO employees (
        id, matricule, last_name_ar, first_name_ar, employment_type, status_code,
        created_at, updated_at, is_deleted, is_synced
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
      [id, `NEW-${id.slice(0, 6)}`, '—', '—', 'titulaire', '1', now, now],
    );
    scheduleAfterMutation('employees', id);
    go({ page: 'personnel-detail', workerId: id });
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
      return;
    }
    const now = new Date().toISOString();
    await runSql(
      `UPDATE employees SET status_code='0', career_state=?, separation_date=?,
        updated_at=?, is_synced=0 WHERE id=?`,
      [archiveCareer, archiveSepDate, now, archiveTarget.id],
    );
    scheduleAfterMutation('employees', archiveTarget.id);
    setArchiveTarget(null);
    await reload();
  }

  async function confirmRestore() {
    if (!canEdit || !restoreId) return;
    const now = new Date().toISOString();
    await runSql(
      `UPDATE employees SET status_code='1', career_state='employé',
        updated_at=?, is_synced=0 WHERE id=?`,
      [now, restoreId],
    );
    scheduleAfterMutation('employees', restoreId);
    setRestoreId(null);
    await reload();
  }

  return (
    <PageFrame
      title={t('personnel.title')}
      subtitle={t('personnel.subtitle')}
      command={
        <CommandBar>
          <ToolbarField
            className="!min-w-[160px] flex-1"
            placeholder={t('personnel.search')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <ToolbarSelect
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="!w-36"
          >
            <option value="">{t('personnel.allTypes')}</option>
            <option value="titulaire">{t('personnel.typeTitulaire')}</option>
            <option value="contractuel">{t('personnel.typeContractuel')}</option>
          </ToolbarSelect>
          <ToolbarSelect
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="!w-40"
          >
            <option value="">{t('personnel.allServices')}</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {pickArFr(lang, s.name_ar, s.name_fr)}
              </option>
            ))}
          </ToolbarSelect>
          <ToolbarSelect
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="!w-32"
            title={t('personnel.workforceFilter')}
          >
            <option value="1">{t('personnel.active')}</option>
            <option value="0">{t('personnel.archived')}</option>
            <option value="">{t('personnel.allStatuses')}</option>
          </ToolbarSelect>
          <CommandSep />
          {canEdit && (
            <Button variant="primary" onClick={() => void createWorker()}>
              {t('personnel.newWorker')}
            </Button>
          )}
          <Button
            variant="secondary"
            disabled={!selectedId}
            onClick={() => selectedId && go({ page: 'personnel-detail', workerId: selectedId })}
          >
            {t('personnel.openFile')}
          </Button>
          <ToolbarMenu
            label={t('personnel.printMenu')}
            items={personnelReportsForListPage().map((r) => ({
              id: r.kind,
              label: t(r.labelKey),
              onClick: () => openPersonnelReport(r.kind),
            }))}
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
            empty={t('personnel.empty')}
            columns={[
              {
                key: 'mat',
                header: t('personnel.colMatricule'),
                width: '90px',
                className: 'font-mono',
                cell: (r) => r.matricule,
              },
              {
                key: 'name',
                header: t('personnel.colName'),
                cell: (r) => (
                  <span>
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
                cell: (r) => empTypeLabel(r.employment_type, lang),
              },
              {
                key: 'fil',
                header: t('personnel.colFiliere'),
                width: '100px',
                cell: (r) => filiereLabel(r.filiere_code, lang),
              },
              {
                key: 'act',
                header: t('common.actions'),
                width: '72px',
                stopRowClick: true,
                cell: (r) => (
                  <Button
                    variant="link"
                    onClick={() => go({ page: 'personnel-detail', workerId: r.id })}
                  >
                    {t('common.open')}
                  </Button>
                ),
              },
            ]}
          />
        }
        detail={
          <div className="flex h-full flex-col overflow-auto p-2 text-xs">
            {!selected ? (
              <p className="text-admin-400">{t('personnel.selectHint')}</p>
            ) : (
              <>
                <div className="mb-2 border-b border-desk pb-2 font-semibold text-navy">
                  {selected.last_name_ar} {selected.first_name_ar}
                  <div className="font-normal text-admin-500">
                    {selected.last_name_fr} {selected.first_name_fr} · {selected.matricule}
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-x-2 gap-y-1">
                  <dt className="text-admin-500">{t('personnel.employmentType')}</dt>
                  <dd>{empTypeLabel(selected.employment_type, lang)}</dd>
                  <dt className="text-admin-500">{t('personnel.filiere')}</dt>
                  <dd>{filiereLabel(selected.filiere_code, lang)}</dd>
                  <dt className="text-admin-500">{t('personnel.workforceFilter')}</dt>
                  <dd>
                    {isWorkforceActive(selected.status_code)
                      ? t('personnel.active')
                      : t('personnel.archived')}
                  </dd>
                  <dt className="text-admin-500">{t('personnel.phone')}</dt>
                  <dd>{selected.phone}</dd>
                  <dt className="text-admin-500">{t('personnel.cnas')}</dt>
                  <dd>{selected.cnas_number}</dd>
                </dl>
                <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
                  <Button
                    variant="primary"
                    onClick={() => go({ page: 'personnel-detail', workerId: selected.id })}
                  >
                    {t('personnel.editFile')}
                  </Button>
                  {hasRole('accountant', 'admin') && (
                    <Button
                      variant="secondary"
                      onClick={() => go({ page: 'payroll', workerId: selected.id })}
                    >
                      {t('personnel.goPayroll')}
                    </Button>
                  )}
                  {canEdit && isWorkforceActive(selected.status_code) && (
                    <Button variant="warning" onClick={() => openArchiveDialog(selected)}>
                      {t('personnel.archive')}
                    </Button>
                  )}
                  {canEdit && !isWorkforceActive(selected.status_code) && (
                    <Button variant="successOutline" onClick={() => setRestoreId(selected.id)}>
                      {t('personnel.restore')}
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        }
      />
      <Dialog
        open={!!archiveTarget}
        title={t('personnel.archive')}
        onClose={() => setArchiveTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setArchiveTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={!archiveSepDate}
              onClick={() => void confirmArchive()}
            >
              {t('personnel.archive')}
            </Button>
          </>
        }
      >
        <p className="mb-2 text-[11px] text-ink-muted">{t('personnel.archiveHelp')}</p>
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

export function PersonnelDetailPage() {
  const { t, i18n } = useTranslation();
  const { nav, go, hasRole } = useAuth();
  const canEdit = useCanEditPersonnel();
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
  >('identity');
  const [worker, setWorker] = useState<WorkerRow | null>(null);
  const [career, setCareer] = useState<CareerRow[]>([]);
  const [deps, setDeps] = useState<DepRow[]>([]);
  const [absences, setAbsences] = useState<AbsenceRow[]>([]);
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  const [sickLeaves, setSickLeaves] = useState<SickRow[]>([]);
  const [categories, setCategories] = useState<CategoryScaleUi[]>([]);
  const [grades, setGrades] = useState<GradeRef[]>([]);
  const [postes, setPostes] = useState<PosteRef[]>([]);
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');
  const [confirmDep, setConfirmDep] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveCareer, setArchiveCareer] = useState('démissioné');
  const [archiveSepDate, setArchiveSepDate] = useState('');
  const [restoreOpen, setRestoreOpen] = useState(false);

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
    });
  }

  function flash(text: string, tone: 'ok' | 'error' = 'ok') {
    setMsg(text);
    setMsgTone(tone);
  }

  async function reloadWorker() {
    if (!id) return;
    const rows = await queryAll<WorkerRow>(
      `SELECT id, matricule, last_name_ar, first_name_ar, last_name_fr, first_name_fr,
              employment_type, status_code, career_state, separation_date, filiere_code, phone, nin, hire_date,
              marital_status, spouse_unemployed,
              children_count, children_over_10, gender, address, cnas_number, service_id
       FROM employees WHERE id=? AND is_deleted=0`,
      [id],
    );
    setWorker(rows[0] ?? null);
    setPhoneError(null);
    await reloadExtras();
  }

  async function reloadExtras() {
    if (!id) return;
    setCareer(
      await queryAll<CareerRow>(
        `SELECT id, grade_id, category_no, echelon, base_index, echelon_index, poste_superieur_index,
                effective_from, effective_to
         FROM employee_career WHERE employee_id=? AND is_deleted=0 ORDER BY effective_from DESC`,
        [id],
      ),
    );
    setDeps(
      await queryAll<DepRow>(
        `SELECT id, full_name, birth_date, gender, in_school, relation_type, is_unemployed
         FROM employee_dependents WHERE employee_id=? AND is_deleted=0
         ORDER BY CASE relation_type WHEN 'spouse' THEN 0 ELSE 1 END, full_name`,
        [id],
      ),
    );
    setAbsences(
      await queryAll<AbsenceRow>(
        `SELECT id, type_code, date_from, date_to, days, reason, year, month
         FROM employee_absences WHERE employee_id=? AND is_deleted=0
         ORDER BY date_from DESC`,
        [id],
      ),
    );
    setLeaves(
      await queryAll<LeaveRow>(
        `SELECT id, leave_type, nature, interim, date_from, date_to,
                days_taken, days_remaining, total_days, debt_years, address_abroad, leave_year
         FROM employee_leaves WHERE employee_id=? AND is_deleted=0
         ORDER BY date_from DESC`,
        [id],
      ),
    );
    setSickLeaves(
      await queryAll<SickRow>(
        `SELECT id, date_from, date_to, days, nature, code, details, year, month
         FROM employee_sick_leaves WHERE employee_id=? AND is_deleted=0
         ORDER BY date_from DESC`,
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
          `SELECT id, name_ar, name_fr, points FROM ref_poste_superieur
           WHERE is_deleted=0 AND scale_code='current' ORDER BY name_ar`,
        ),
      );
    })();
  }, []);

  useEffect(() => {
    if (!id) return;
    void reloadWorker();
  }, [id]);

  async function saveIdentity() {
    if (!worker || !canEdit) return;
    if (!isNonEmpty(worker.matricule) || !isNonEmpty(worker.last_name_ar)) {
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
    const married = isMarriedForAllowances(worker.marital_status);
    const spouseFlag = married ? (worker.spouse_unemployed ?? 0) : 0;
    const warnSpouse =
      !married &&
      (!!worker.spouse_unemployed ||
        deps.some((d) => d.relation_type === 'spouse' && d.is_unemployed));
    const now = new Date().toISOString();
    await runSql(
      `UPDATE employees SET matricule=?, last_name_ar=?, first_name_ar=?, last_name_fr=?,
        first_name_fr=?, employment_type=?, filiere_code=?, phone=?, nin=?, hire_date=?,
        address=?, cnas_number=?, marital_status=?, spouse_unemployed=?,
        children_count=?, children_over_10=?, gender=?, career_state=?, separation_date=?,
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
        worker.marital_status,
        spouseFlag,
        worker.children_count ?? 0,
        worker.children_over_10 ?? 0,
        worker.gender,
        worker.career_state || 'employé',
        worker.separation_date,
        now,
        worker.id,
      ],
    );
    scheduleAfterMutation('employees', worker.id);
    flash(warnSpouse ? t('personnel.warnSpouseNotMarried') : t('personnel.saved'), warnSpouse ? 'error' : 'ok');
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

  async function addCareer() {
    if (!id || !canEdit) return;
    const now = new Date().toISOString();
    await runSql(
      `INSERT INTO employee_career (
        id, employee_id, category_no, echelon, effective_from, created_at, updated_at, is_deleted, is_synced
      ) VALUES (?, ?, ?, ?, date('now'), ?, ?, 0, 0)`,
      [crypto.randomUUID(), id, 1, 1, now, now],
    );
    await reloadExtras();
  }

  async function saveCareer(row: CareerRow) {
    if (!canEdit) return;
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
    await runSql(
      `UPDATE employee_career SET grade_id=?, category_no=?, echelon=?, base_index=?, echelon_index=?,
        poste_superieur_index=?, effective_from=?, effective_to=?, updated_at=?, is_synced=0 WHERE id=?`,
      [
        row.grade_id,
        row.category_no,
        row.echelon,
        row.base_index,
        row.echelon_index,
        row.poste_superieur_index,
        row.effective_from,
        row.effective_to,
        new Date().toISOString(),
        row.id,
      ],
    );
    scheduleAfterMutation('employee_career', row.id);
    flash(t('personnel.careerSaved'));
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
    const echelonIndex = echelonPointsFromScale(scale, echelon);
    patchCareer(rowId, {
      echelon,
      echelon_index: echelonIndex,
    });
  }

  function onPosteChange(rowId: string, posteId: string) {
    if (!posteId) {
      patchCareer(rowId, { poste_superieur_index: null });
      return;
    }
    const poste = postes.find((p) => p.id === posteId);
    patchCareer(rowId, { poste_superieur_index: poste?.points ?? null });
  }

  function posteSelectValue(points: number | null | undefined): string {
    if (points == null || points === 0) return '';
    const match = postes.find((p) => p.points === points);
    return match?.id ?? `__pts:${points}`;
  }

  async function syncFamilyCountsFromDeps(list: DepRow[] = deps) {
    if (!id || !worker) return;
    const children = list.filter((d) => (d.relation_type ?? 'child') === 'child');
    const spouses = list.filter((d) => d.relation_type === 'spouse');
    const birthDates = children.map((d) => d.birth_date);
    const afCount = countChildrenForAf(birthDates);
    const over10 = countChildrenForMajoration(birthDates);
    const married = isMarriedForAllowances(worker.marital_status);
    const spouseUnemployed = married && spouses.some((s) => !!s.is_unemployed) ? 1 : 0;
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
  }

  async function addDependent(kind: 'spouse' | 'child') {
    if (!id || !canEdit) return;
    if (kind === 'spouse') {
      const existing = deps.find((d) => d.relation_type === 'spouse');
      if (existing) {
        flash(t('personnel.spouseExists'), 'error');
        return;
      }
    }
    const now = new Date().toISOString();
    await runSql(
      `INSERT INTO employee_dependents (
        id, employee_id, full_name, birth_date, gender, in_school, relation_type, is_unemployed,
        created_at, updated_at, is_deleted, is_synced
      ) VALUES (?, ?, ?, ?, ?, 0, ?, 0, ?, ?, 0, 0)`,
      [crypto.randomUUID(), id, '', null, null, kind, now, now],
    );
    await reloadExtras();
  }

  async function saveDep(row: DepRow) {
    if (!canEdit) return;
    if (!isNonEmpty(row.full_name)) {
      flash(t('personnel.validationRequired'), 'error');
      return;
    }
    await runSql(
      `UPDATE employee_dependents SET full_name=?, birth_date=?, gender=?, in_school=?,
        relation_type=?, is_unemployed=?, updated_at=?
       WHERE id=?`,
      [
        row.full_name,
        row.birth_date,
        row.gender,
        row.in_school ?? 0,
        row.relation_type ?? 'child',
        row.is_unemployed ?? 0,
        new Date().toISOString(),
        row.id,
      ],
    );
    const next = deps.map((d) => (d.id === row.id ? row : d));
    setDeps(next);
    await syncFamilyCountsFromDeps(next);
    flash(t('personnel.depSaved'));
  }

  async function softDeleteDep(depId: string) {
    if (!canEdit) return;
    await runSql(`UPDATE employee_dependents SET is_deleted=1, updated_at=? WHERE id=?`, [
      new Date().toISOString(),
      depId,
    ]);
    setConfirmDep(null);
    await reloadExtras();
    const remaining = await queryAll<DepRow>(
      `SELECT id, full_name, birth_date, gender, in_school, relation_type, is_unemployed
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

  async function addAbsence() {
    if (!canEdit || !id) return;
    const now = new Date();
    const iso = now.toISOString();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const rowId = crypto.randomUUID();
    await runSql(
      `INSERT INTO employee_absences (
         id, employee_id, type_code, date_from, date_to, days, reason, year, month,
         created_at, updated_at, is_deleted, is_synced
       ) VALUES (?,?,?,?,?,?,?,?,?,?,?,0,0)`,
      [rowId, id, '', iso.slice(0, 10), iso.slice(0, 10), 1, '', y, m, iso, iso],
    );
    await reloadExtras();
  }

  async function saveAbsence(row: AbsenceRow) {
    if (!canEdit) return;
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
        new Date().toISOString(),
        row.id,
      ],
    );
    await reloadExtras();
    flash(t('personnel.saved'));
  }

  async function softDeleteAbsence(absenceId: string) {
    if (!canEdit) return;
    await runSql(`UPDATE employee_absences SET is_deleted=1, updated_at=? WHERE id=?`, [
      new Date().toISOString(),
      absenceId,
    ]);
    await reloadExtras();
  }

  async function addLeave() {
    if (!canEdit || !id) return;
    const now = new Date();
    const iso = now.toISOString();
    const y = now.getFullYear();
    const prev = leaves[0];
    const remaining = prev?.days_remaining ?? 30;
    const rowId = crypto.randomUUID();
    await runSql(
      `INSERT INTO employee_leaves (
         id, employee_id, leave_type, nature, interim, date_from, date_to,
         days_taken, days_remaining, total_days, debt_years, address_abroad, leave_year,
         created_at, updated_at, is_deleted, is_synced
       ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,0)`,
      [
        rowId,
        id,
        'سنوية',
        'داخل الوطن',
        '',
        iso.slice(0, 10),
        iso.slice(0, 10),
        0,
        remaining,
        remaining,
        0,
        '',
        y,
        iso,
        iso,
      ],
    );
    await reloadExtras();
  }

  async function saveLeave(row: LeaveRow) {
    if (!canEdit) return;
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
        new Date().toISOString(),
        row.id,
      ],
    );
    await reloadExtras();
    flash(t('personnel.saved'));
  }

  async function softDeleteLeave(leaveId: string) {
    if (!canEdit) return;
    await runSql(`UPDATE employee_leaves SET is_deleted=1, updated_at=? WHERE id=?`, [
      new Date().toISOString(),
      leaveId,
    ]);
    await reloadExtras();
  }

  async function addSick() {
    if (!canEdit || !id) return;
    const now = new Date();
    const iso = now.toISOString();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const rowId = crypto.randomUUID();
    await runSql(
      `INSERT INTO employee_sick_leaves (
         id, employee_id, date_from, date_to, days, nature, code, details, year, month,
         is_closed, created_at, updated_at, is_deleted, is_synced
       ) VALUES (?,?,?,?,?,?,?,?,?,?,0,?,?,0,0)`,
      [rowId, id, iso.slice(0, 10), iso.slice(0, 10), 1, '', '', '', y, m, iso, iso],
    );
    await reloadExtras();
  }

  async function saveSick(row: SickRow) {
    if (!canEdit) return;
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
        new Date().toISOString(),
        row.id,
      ],
    );
    await reloadExtras();
    flash(t('personnel.saved'));
  }

  async function softDeleteSick(sickId: string) {
    if (!canEdit) return;
    await runSql(`UPDATE employee_sick_leaves SET is_deleted=1, updated_at=? WHERE id=?`, [
      new Date().toISOString(),
      sickId,
    ]);
    await reloadExtras();
  }

  const spouseDeps = deps.filter((d) => d.relation_type === 'spouse');
  const childDeps = deps.filter((d) => (d.relation_type ?? 'child') !== 'spouse');
  const isMarried = isMarriedForAllowances(worker?.marital_status);

  if (!id) {
    return (
      <PageFrame title={t('personnel.title')}>
        <div className="p-3">
          <Button onClick={() => go({ page: 'personnel' })}>{t('personnel.backList')}</Button>
        </div>
      </PageFrame>
    );
  }

  return (
    <PageFrame
      title={`${worker?.last_name_ar ?? ''} ${worker?.first_name_ar ?? ''}`}
      subtitle={worker?.matricule ?? id}
      command={
        <CommandBar>
          <Button variant="ghost" onClick={() => go({ page: 'personnel' })}>
            {t('personnel.backList')}
          </Button>
          <CommandSep />
          {tab === 'identity' && canEdit && (
            <>
              <Button variant="primary" onClick={() => void saveIdentity()}>
                {t('common.save')}
              </Button>
              <Button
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
                <Button variant="warning" onClick={openArchiveFromDetail}>
                  {t('personnel.archive')}
                </Button>
              )}
              {worker && !isWorkforceActive(worker.status_code) && (
                <Button variant="successOutline" onClick={() => setRestoreOpen(true)}>
                  {t('personnel.restore')}
                </Button>
              )}
              <CommandSep />
            </>
          )}
          {hasRole('accountant', 'admin') && id && (
            <Button
              variant="secondary"
              onClick={() => go({ page: 'payroll', workerId: id })}
            >
              {t('personnel.goPayroll')}
            </Button>
          )}
          {id && (
            <ToolbarMenu
              label={`${t('common.print')} ▾`}
              items={workerPrintReports.map((r) => ({
                id: r.kind,
                label: t(r.labelKey),
                onClick: () => openReport(r.kind),
              }))}
            />
          )}
          <StatusMsg tone={msgTone}>{msg}</StatusMsg>
        </CommandBar>
      }
    >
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
          <div className="grid max-w-3xl gap-2 sm:grid-cols-2">
            <TextField
              label={t('personnel.matricule')}
              required
              disabled={!canEdit}
              value={worker.matricule ?? ''}
              onChange={(e) => setWorker({ ...worker, matricule: e.target.value })}
            />
            <TextField
              label={t('personnel.lastNameAr')}
              required
              disabled={!canEdit}
              value={worker.last_name_ar ?? ''}
              onChange={(e) => setWorker({ ...worker, last_name_ar: e.target.value })}
            />
            <TextField
              label={t('personnel.firstNameAr')}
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
            <Select
              label={t('personnel.employmentType')}
              disabled={!canEdit}
              value={normalizeEmpType(worker.employment_type) || worker.employment_type || ''}
              onChange={(e) => setWorker({ ...worker, employment_type: e.target.value })}
            >
              <option value="titulaire">{t('personnel.typeTitulaire')}</option>
              <option value="contractuel">{t('personnel.typeContractuel')}</option>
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
            <p className="sm:col-span-2 text-[11px] text-ink-muted">{t('personnel.careerStateHint')}</p>
            <div className="sm:col-span-2 rounded-sm border border-desk bg-desk-chrome px-2 py-1.5 text-[11px]">
              <strong>{t('personnel.workforceFilter')}: </strong>
              {isWorkforceActive(worker.status_code)
                ? t('personnel.active')
                : t('personnel.archived')}
              {!isWorkforceActive(worker.status_code) ? (
                <span className="ms-1 text-ink-muted">— {t('personnel.archivedHint')}</span>
              ) : null}
            </div>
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
              label={t('personnel.nin')}
              disabled={!canEdit}
              value={worker.nin ?? ''}
              onChange={(e) => setWorker({ ...worker, nin: e.target.value })}
            />
            <p className="sm:col-span-2 -mt-1 text-[11px] text-ink-muted">{t('personnel.ninHelp')}</p>
            <TextField
              label={t('personnel.hireDate')}
              type="date"
              disabled={!canEdit}
              value={(worker.hire_date || '').replace(/\//g, '-').slice(0, 10)}
              onChange={(e) => setWorker({ ...worker, hire_date: e.target.value })}
            />
            <TextField
              label={t('personnel.cnas')}
              disabled={!canEdit}
              value={worker.cnas_number ?? ''}
              onChange={(e) => setWorker({ ...worker, cnas_number: e.target.value })}
            />
            <TextField
              label={t('personnel.address')}
              className="sm:col-span-2"
              disabled={!canEdit}
              value={worker.address ?? ''}
              onChange={(e) => setWorker({ ...worker, address: e.target.value })}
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
            <Select
              label={t('personnel.maritalStatus')}
              disabled={!canEdit}
              value={worker.marital_status ?? ''}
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
              checked={!!worker.spouse_unemployed}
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
              onChange={(e) =>
                setWorker({ ...worker, children_count: Number(e.target.value) })
              }
            />
            <TextField
              label={t('personnel.childrenOver10')}
              type="number"
              min={0}
              disabled={!canEdit}
              value={worker.children_over_10 ?? 0}
              onChange={(e) =>
                setWorker({ ...worker, children_over_10: Number(e.target.value) })
              }
            />
            <p className="sm:col-span-2 rounded-sm border border-desk bg-admin-50 px-2 py-1.5 text-[11px] text-admin-600">
              {t('personnel.familyPayHelp')}
            </p>
          </div>
        )}
        {tab === 'career' && (
          <div className="space-y-2">
            <p className="rounded-sm border border-desk bg-admin-50 px-2 py-1.5 text-[11px] text-admin-600">
              {t('personnel.careerHelp')}
            </p>
            {canEdit && (
              <Button variant="primary" onClick={() => void addCareer()}>
                {t('personnel.addCareer')}
              </Button>
            )}
            {career.map((c) => {
              const lang = i18n.language;
              const posteVal = posteSelectValue(c.poste_superieur_index);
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
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </Select>
                <TextField
                  label={t('personnel.careerBaseIndex')}
                  type="number"
                  min={0}
                  readOnly
                  disabled
                  value={c.base_index ?? ''}
                />
                <TextField
                  label={t('personnel.careerEchelonIndex')}
                  type="number"
                  min={0}
                  readOnly
                  disabled
                  value={c.echelon_index ?? ''}
                />
                <Select
                  label={t('personnel.careerPoste')}
                  disabled={!canEdit}
                  value={posteVal.startsWith('__pts:') ? posteVal : posteVal}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.startsWith('__pts:')) return;
                    onPosteChange(c.id, v);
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
                      {pickArFr(lang, p.name_ar, p.name_fr)} ({p.points})
                    </option>
                  ))}
                </Select>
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
                    <Button variant="secondary" onClick={() => void saveCareer(c)}>
                      {t('personnel.saveCareer')}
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
            <p className="rounded-sm border border-desk bg-admin-50 px-2 py-1.5 text-[11px] text-admin-600">
              {t('personnel.familyHelp')}
            </p>

            <section className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[11px] font-semibold text-navy">{t('personnel.sectionSpouse')}</h3>
                {canEdit && isMarried && (
                  <Button variant="secondary" onClick={() => void addDependent('spouse')}>
                    {t('personnel.addSpouse')}
                  </Button>
                )}
                {!isMarried && (
                  <span className="text-[11px] text-ink-muted">{t('personnel.spouseOnlyIfMarried')}</span>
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
                      <Button variant="secondary" onClick={() => void saveDep(d)}>
                        {t('common.save')}
                      </Button>
                      <Button variant="danger" onClick={() => setConfirmDep(d.id)}>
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
                <h3 className="text-[11px] font-semibold text-navy">{t('personnel.sectionChildren')}</h3>
                {canEdit && (
                  <Button variant="primary" onClick={() => void addDependent('child')}>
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
                  {canEdit && (
                    <div className="flex items-end justify-end gap-1.5 sm:col-span-2">
                      <Button variant="secondary" onClick={() => void saveDep(d)}>
                        {t('common.save')}
                      </Button>
                      <Button variant="danger" onClick={() => setConfirmDep(d.id)}>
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
            {canEdit && (
              <Button variant="primary" onClick={() => void addAbsence()}>
                {t('personnel.addAbsence')}
              </Button>
            )}
            <p className="text-[11px] text-ink-muted">{t('personnel.ymFromDatesHint')}</p>
            {absences.length === 0 && (
              <div className="space-y-1">
                <p className="text-xs text-admin-400">{t('personnel.noAbsences')}</p>
                <p className="text-[11px] text-ink-muted">{t('personnel.noAbsencesHint')}</p>
              </div>
            )}
            {absences.map((a) => (
              <div key={a.id} className="grid gap-1.5 border border-desk bg-desk-raised p-2 sm:grid-cols-3">
                <TextField
                  label={t('personnel.absenceFrom')}
                  type="date"
                  disabled={!canEdit}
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
                  disabled={!canEdit}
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
                  disabled={!canEdit}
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
                  disabled={!canEdit}
                  value={a.reason ?? ''}
                  onChange={(e) =>
                    setAbsences((prev) =>
                      prev.map((x) => (x.id === a.id ? { ...x, reason: e.target.value } : x)),
                    )
                  }
                />
                {canEdit && (
                  <div className="flex items-end justify-end gap-1.5 sm:col-span-3">
                    <Button variant="secondary" onClick={() => void saveAbsence(a)}>
                      {t('personnel.saveAbsence')}
                    </Button>
                    <Button variant="danger" onClick={() => void softDeleteAbsence(a.id)}>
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
            {canEdit && (
              <Button variant="primary" onClick={() => void addLeave()}>
                {t('personnel.addLeave')}
              </Button>
            )}
            <p className="text-[11px] text-ink-muted">{t('personnel.leaveAutoHint')}</p>
            {leaves.length === 0 && (
              <div className="space-y-1">
                <p className="text-xs text-admin-400">{t('personnel.noLeaves')}</p>
                <p className="text-[11px] text-ink-muted">{t('personnel.noLeavesHint')}</p>
              </div>
            )}
            {leaves.map((lv) => (
              <div key={lv.id} className="grid gap-1.5 border border-desk bg-desk-raised p-2 sm:grid-cols-3">
                <TextField
                  label={t('personnel.leaveType')}
                  disabled={!canEdit}
                  value={lv.leave_type ?? ''}
                  onChange={(e) =>
                    setLeaves((prev) =>
                      prev.map((x) => (x.id === lv.id ? { ...x, leave_type: e.target.value } : x)),
                    )
                  }
                />
                <TextField
                  label={t('personnel.leaveNature')}
                  disabled={!canEdit}
                  value={lv.nature ?? ''}
                  onChange={(e) =>
                    setLeaves((prev) =>
                      prev.map((x) => (x.id === lv.id ? { ...x, nature: e.target.value } : x)),
                    )
                  }
                />
                <TextField
                  label={t('personnel.leaveInterim')}
                  disabled={!canEdit}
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
                  disabled={!canEdit}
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
                  disabled={!canEdit}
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
                  disabled={!canEdit}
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
                  disabled={!canEdit}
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
                  disabled={!canEdit}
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
                  disabled={!canEdit}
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
                  disabled={!canEdit}
                  value={lv.address_abroad ?? ''}
                  onChange={(e) =>
                    setLeaves((prev) =>
                      prev.map((x) =>
                        x.id === lv.id ? { ...x, address_abroad: e.target.value } : x,
                      ),
                    )
                  }
                />
                {canEdit && (
                  <div className="flex items-end justify-end gap-1.5 sm:col-span-3">
                    <Button variant="secondary" onClick={() => void saveLeave(lv)}>
                      {t('personnel.saveLeave')}
                    </Button>
                    <Button variant="danger" onClick={() => void softDeleteLeave(lv.id)}>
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
            {canEdit && (
              <Button variant="primary" onClick={() => void addSick()}>
                {t('personnel.addSick')}
              </Button>
            )}
            <p className="text-[11px] text-ink-muted">{t('personnel.ymFromDatesHint')}</p>
            {sickLeaves.length === 0 && (
              <div className="space-y-1">
                <p className="text-xs text-admin-400">{t('personnel.noSick')}</p>
                <p className="text-[11px] text-ink-muted">{t('personnel.noSickHint')}</p>
              </div>
            )}
            {sickLeaves.map((s) => (
              <div key={s.id} className="grid gap-1.5 border border-desk bg-desk-raised p-2 sm:grid-cols-3">
                <TextField
                  label={t('personnel.absenceFrom')}
                  type="date"
                  disabled={!canEdit}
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
                  disabled={!canEdit}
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
                  disabled={!canEdit}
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
                  disabled={!canEdit}
                  value={s.nature ?? ''}
                  onChange={(e) =>
                    setSickLeaves((prev) =>
                      prev.map((x) => (x.id === s.id ? { ...x, nature: e.target.value } : x)),
                    )
                  }
                />
                <TextField
                  label={t('personnel.sickCode')}
                  disabled={!canEdit}
                  value={s.code ?? ''}
                  onChange={(e) =>
                    setSickLeaves((prev) =>
                      prev.map((x) => (x.id === s.id ? { ...x, code: e.target.value } : x)),
                    )
                  }
                />
                <TextField
                  label={t('personnel.sickDetails')}
                  disabled={!canEdit}
                  value={s.details ?? ''}
                  onChange={(e) =>
                    setSickLeaves((prev) =>
                      prev.map((x) => (x.id === s.id ? { ...x, details: e.target.value } : x)),
                    )
                  }
                />
                {canEdit && (
                  <div className="flex items-end justify-end gap-1.5 sm:col-span-3">
                    <Button variant="secondary" onClick={() => void saveSick(s)}>
                      {t('personnel.saveSick')}
                    </Button>
                    <Button variant="danger" onClick={() => void softDeleteSick(s.id)}>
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
        open={!!confirmDep}
        title={t('personnel.deleteDep')}
        message={t('personnel.deleteDepConfirm')}
        danger
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmDep(null)}
        onConfirm={() => confirmDep && void softDeleteDep(confirmDep)}
      />
      <Dialog
        open={archiveOpen}
        title={t('personnel.archive')}
        onClose={() => setArchiveOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setArchiveOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={!archiveSepDate}
              onClick={() => void confirmArchiveDetail()}
            >
              {t('personnel.archive')}
            </Button>
          </>
        }
      >
        <p className="mb-2 text-[11px] text-ink-muted">{t('personnel.archiveHelp')}</p>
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
