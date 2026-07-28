import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  CommandBar,
  CommandSep,
  ConfirmDialog,
  DataGrid,
  isNonEmpty,
  isValidPhone,
  PageFrame,
  Select,
  SplitPane,
  StatusMsg,
  TabStrip,
  TextField,
  ToolbarField,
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
import {
  countChildrenForAf,
  countChildrenForMajoration,
  isMarriedForAllowances,
} from '@paie/shared';

export interface WorkerRow {
  id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
  employment_type: string | null;
  status_code: string | null;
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
  category_no: number | null;
  echelon: number | null;
  base_index: number | null;
  echelon_index: number | null;
  poste_superieur_index: number | null;
  effective_from: string;
  effective_to: string | null;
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

export function PersonnelListPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { go, hasRole, nav } = useAuth();
  const canEdit = hasRole('admin', 'personnel');
  const [rows, setRows] = useState<WorkerRow[]>([]);
  const [services, setServices] = useState<{ id: string; name_ar: string; name_fr: string | null }[]>(
    [],
  );
  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [serviceFilter, setServiceFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Restore list selection when returning from detail / payroll
  useEffect(() => {
    if (typeof nav.workerId === 'string' && nav.workerId) {
      setSelectedId(nav.workerId);
    }
  }, [nav.workerId]);

  async function reload() {
    const data = await queryAll<WorkerRow>(
      `SELECT id, matricule, last_name_ar, first_name_ar, last_name_fr, first_name_fr,
              employment_type, status_code, filiere_code, phone, nin, hire_date,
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
      if (statusFilter && (r.status_code || '') !== statusFilter) return false;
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
    go({ page: 'personnel-detail', workerId: id });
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
            className="!w-28"
          >
            <option value="">{t('personnel.status')}</option>
            <option value="1">{t('personnel.active')}</option>
            <option value="0">{t('personnel.inactive')}</option>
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
        </CommandBar>
      }
    >
      <SplitPane
        master={
          <DataGrid
            rows={filtered}
            selectedId={selectedId}
            framed={false}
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
                </div>
              </>
            )}
          </div>
        }
      />
    </PageFrame>
  );
}

export function PersonnelDetailPage() {
  const { t } = useTranslation();
  const { nav, go, hasRole } = useAuth();
  const canEdit = hasRole('admin', 'personnel');
  const id = nav.workerId;
  const [tab, setTab] = useState<'identity' | 'career' | 'dependents'>('identity');
  const [worker, setWorker] = useState<WorkerRow | null>(null);
  const [career, setCareer] = useState<CareerRow[]>([]);
  const [deps, setDeps] = useState<DepRow[]>([]);
  const [categories, setCategories] = useState<{ category_no: number; base_index: number }[]>([]);
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');
  const [confirmDep, setConfirmDep] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);

  function flash(text: string, tone: 'ok' | 'error' = 'ok') {
    setMsg(text);
    setMsgTone(tone);
  }

  async function reloadWorker() {
    if (!id) return;
    const rows = await queryAll<WorkerRow>(
      `SELECT id, matricule, last_name_ar, first_name_ar, last_name_fr, first_name_fr,
              employment_type, status_code, filiere_code, phone, nin, hire_date,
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
        `SELECT id, category_no, echelon, base_index, echelon_index, poste_superieur_index,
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
  }

  useEffect(() => {
    void (async () => {
      setCategories(
        await queryAll<{ category_no: number; base_index: number }>(
          `SELECT category_no, base_index FROM ref_category_scale WHERE is_deleted=0 ORDER BY category_no`,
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
        children_count=?, children_over_10=?, gender=?, updated_at=?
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
        now,
        worker.id,
      ],
    );
    flash(warnSpouse ? t('personnel.warnSpouseNotMarried') : t('personnel.saved'), warnSpouse ? 'error' : 'ok');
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
      `UPDATE employee_career SET category_no=?, echelon=?, base_index=?, echelon_index=?,
        poste_superieur_index=?, effective_from=?, effective_to=?, updated_at=? WHERE id=?`,
      [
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
    flash(t('personnel.careerSaved'));
  }

  function patchCareer(id: string, patch: Partial<CareerRow>) {
    setCareer((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function onCategoryChange(rowId: string, categoryNo: number | null) {
    const base = categories.find((c) => c.category_no === categoryNo)?.base_index ?? null;
    patchCareer(rowId, { category_no: categoryNo, base_index: base });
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
            {career.map((c) => (
              <div key={c.id} className="grid gap-1.5 border border-desk bg-desk-raised p-2 sm:grid-cols-3">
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
                      {cat.category_no} ({cat.base_index})
                    </option>
                  ))}
                </Select>
                <Select
                  label={t('personnel.careerEchelon')}
                  disabled={!canEdit}
                  value={c.echelon ?? ''}
                  onChange={(e) =>
                    patchCareer(c.id, {
                      echelon: e.target.value === '' ? null : Number(e.target.value),
                    })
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
                  disabled={!canEdit}
                  value={c.base_index ?? ''}
                  onChange={(e) =>
                    patchCareer(c.id, {
                      base_index: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                />
                <TextField
                  label={t('personnel.careerEchelonIndex')}
                  type="number"
                  min={0}
                  disabled={!canEdit}
                  value={c.echelon_index ?? ''}
                  onChange={(e) =>
                    patchCareer(c.id, {
                      echelon_index: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                />
                <TextField
                  label={t('personnel.careerPsIndex')}
                  type="number"
                  min={0}
                  disabled={!canEdit}
                  value={c.poste_superieur_index ?? ''}
                  onChange={(e) =>
                    patchCareer(c.id, {
                      poste_superieur_index: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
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
            ))}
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
    </PageFrame>
  );
}
