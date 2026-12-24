import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  countChildrenForAf,
  countChildrenForMajoration,
  isMaleDependentGender,
  isMarriedForAllowances,
  normalizeMaritalStatus,
} from '@paie/shared';
import {
  Button,
  Checkbox,
  Dialog,
  Icons,
  isNonEmpty,
  isValidPhone,
  Select,
  TextField,
} from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import { encodeFieldValueIfChanged, toPlainFieldValue } from '../../crypto/fieldCrypto';
import { effectiveEmpType, normalizeEmpType, pickArFr } from '../../lib/labels';
import { scheduleAfterMutation } from '../sync';
import type { AttendanceDialogWorker } from './WorkerAttendanceDialog';

export type WorkerSectionKind =
  | 'names'
  | 'status'
  | 'contact'
  | 'payment'
  | 'family'
  | 'dates'
  | 'admin';

export const WORKER_SECTION_TITLE_KEYS: Record<WorkerSectionKind, string> = {
  names: 'personnel.sectionNames',
  status: 'personnel.sectionStatus',
  contact: 'personnel.sectionContact',
  payment: 'personnel.sectionPayment',
  family: 'personnel.sectionFamily',
  dates: 'personnel.sectionDatesSocial',
  admin: 'personnel.sectionAdminCodes',
};

interface EmployeeRow {
  id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
  gender: string | null;
  father_name: string | null;
  mother_name: string | null;
  f_v_chahid: string | null;
  employment_type: string | null;
  filiere_code: string | null;
  regie_da?: number | null;
  career_state: string | null;
  separation_date: string | null;
  exit_code: string | null;
  phone: string | null;
  address: string | null;
  bank_id: string | null;
  payment_method_id: string | null;
  bank_account_enc: string | null;
  marital_status: string | null;
  spouse_unemployed: number | null;
  children_count: number | null;
  children_over_10: number | null;
  hire_date: string | null;
  nomination_date: string | null;
  nin: string | null;
  cnas_number: string | null;
  mutuelle_number: string | null;
  mutuelle_code: string | null;
  budget_code: string | null;
  fonction_code: string | null;
  cat_sec_origine: string | null;
  aln_oc_fln: string | null;
}

interface BankOption {
  id: string;
  code: string | null;
  abr_ar: string | null;
  abr_fr: string | null;
  payment_method_id: string | null;
}

interface DepDraft {
  id: string;
  full_name: string;
  birth_date: string;
  gender: string;
  in_school: number;
  relation_type: 'spouse' | 'child';
  is_unemployed: number;
  is_excluded_af: number;
  isNew: boolean;
  dirty: boolean;
}

function dateValue(v: string | null | undefined): string {
  return (v || '').replace(/\//g, '-').slice(0, 10);
}

export function WorkerSectionDialog({
  open,
  section,
  worker,
  canEdit,
  onClose,
  onSaved,
}: {
  open: boolean;
  section: WorkerSectionKind;
  worker: AttendanceDialogWorker | null;
  canEdit: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [row, setRow] = useState<EmployeeRow | null>(null);
  const [bankAccount, setBankAccount] = useState('');
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [deps, setDeps] = useState<DepDraft[]>([]);
  const [removedDeps, setRemovedDeps] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !worker?.id) return;
    let cancelled = false;
    setError(null);
    setRemovedDeps([]);
    void (async () => {
      const rows = await queryAll<EmployeeRow>(
        `SELECT id, matricule, last_name_ar, first_name_ar, last_name_fr, first_name_fr, gender,
                father_name, mother_name, f_v_chahid, employment_type, filiere_code, regie_da, career_state,
                separation_date, exit_code, phone, address, bank_id, payment_method_id, bank_account_enc,
                marital_status, spouse_unemployed, children_count, children_over_10, hire_date,
                nomination_date, nin, cnas_number, mutuelle_number, mutuelle_code, budget_code,
                fonction_code, cat_sec_origine, aln_oc_fln
         FROM employees WHERE id=? AND is_deleted=0`,
        [worker.id],
      );
      const r = rows[0] ?? null;
      if (cancelled) return;
      setRow(r);
      if (section === 'payment') {
        setBankAccount((r ? await toPlainFieldValue(r.bank_account_enc) : null) ?? '');
        const list = await queryAll<BankOption>(
          `SELECT b.id, b.code, b.abr_ar, b.abr_fr, b.payment_method_id
           FROM ref_bank b
           LEFT JOIN ref_payment_method pm ON pm.id = b.payment_method_id AND pm.is_deleted=0
           WHERE b.is_deleted=0 AND (b.payment_method_id IS NOT NULL OR b.id=?)
           ORDER BY CASE UPPER(COALESCE(pm.code,''))
             WHEN 'CCP' THEN 0 WHEN 'TRESOR' THEN 1 WHEN 'ORDER' THEN 2
             ELSE 3 END, b.code`,
          [r?.bank_id ?? ''],
        );
        if (!cancelled) setBanks(list);
      }
      if (section === 'family') {
        const list = await queryAll<{
          id: string;
          full_name: string | null;
          birth_date: string | null;
          gender: string | null;
          in_school: number | null;
          relation_type: string | null;
          is_unemployed: number | null;
          is_excluded_af: number | null;
        }>(
          `SELECT id, full_name, birth_date, gender, in_school, relation_type, is_unemployed, is_excluded_af
           FROM employee_dependents WHERE employee_id=? AND is_deleted=0
           ORDER BY CASE relation_type WHEN 'spouse' THEN 0 ELSE 1 END, birth_date, full_name`,
          [worker.id],
        );
        if (!cancelled) {
          setDeps(
            list.map((d) => ({
              id: d.id,
              full_name: d.full_name ?? '',
              birth_date: dateValue(d.birth_date),
              gender: d.gender ?? '',
              in_school: d.in_school ?? 0,
              relation_type: d.relation_type === 'spouse' ? 'spouse' : 'child',
              is_unemployed: d.is_unemployed ?? 0,
              is_excluded_af: d.is_excluded_af ?? 0,
              isNew: false,
              dirty: false,
            })),
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, worker?.id, section]);

  function patch(p: Partial<EmployeeRow>) {
    setRow((prev) => (prev ? { ...prev, ...p } : prev));
  }

  function patchDep(depId: string, p: Partial<DepDraft>) {
    setDeps((prev) => prev.map((d) => (d.id === depId ? { ...d, ...p, dirty: true } : d)));
  }

  function addDep(kind: 'spouse' | 'child') {
    setDeps((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        full_name: '',
        birth_date: '',
        gender: '',
        in_school: 0,
        relation_type: kind,
        is_unemployed: 0,
        is_excluded_af: 0,
        isNew: true,
        dirty: true,
      },
    ]);
  }

  function removeDep(dep: DepDraft) {
    setDeps((prev) => prev.filter((d) => d.id !== dep.id));
    if (!dep.isNew) setRemovedDeps((prev) => [...prev, dep.id]);
  }

  async function updateEmployee(cols: string[], values: unknown[]) {
    if (!row) return;
    const now = new Date().toISOString();
    await runSql(
      `UPDATE employees SET ${cols.map((c) => `${c}=?`).join(', ')}, updated_at=?, is_synced=0 WHERE id=?`,
      [...values, now, row.id],
    );
    scheduleAfterMutation('employees', row.id);
  }

  async function saveFamily(): Promise<boolean> {
    if (!row) return false;
    if (deps.some((d) => !isNonEmpty(d.full_name))) {
      setError(t('personnel.validationRequired'));
      return false;
    }
    const marital = normalizeMaritalStatus(row.marital_status);
    const married = isMarriedForAllowances(marital);
    if (!married && deps.some((d) => d.relation_type === 'spouse')) {
      setError(t('personnel.spouseOnlyIfMarried'));
      return false;
    }
    const now = new Date().toISOString();
    for (const depId of removedDeps) {
      await runSql(`UPDATE employee_dependents SET is_deleted=1, updated_at=? WHERE id=?`, [now, depId]);
    }
    for (const d of deps) {
      if (!d.dirty) continue;
      const values = [
        d.full_name.trim(),
        d.birth_date || null,
        d.gender || null,
        d.relation_type === 'child' ? d.in_school : 0,
        d.relation_type,
        d.relation_type === 'spouse' ? d.is_unemployed : 0,
        d.relation_type === 'child' && !isMaleDependentGender(d.gender) ? d.is_excluded_af : 0,
      ];
      if (d.isNew) {
        await runSql(
          `INSERT INTO employee_dependents (
            id, employee_id, full_name, birth_date, gender, in_school, relation_type, is_unemployed, is_excluded_af,
            created_at, updated_at, is_deleted, is_synced
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
          [d.id, row.id, ...values, now, now],
        );
      } else {
        await runSql(
          `UPDATE employee_dependents SET full_name=?, birth_date=?, gender=?, in_school=?,
            relation_type=?, is_unemployed=?, is_excluded_af=?, updated_at=? WHERE id=?`,
          [...values, now, d.id],
        );
      }
    }
    const children = deps.filter((d) => d.relation_type === 'child');
    const spouses = deps.filter((d) => d.relation_type === 'spouse');
    const spouseUnemployed = !married
      ? 0
      : spouses.length > 0
        ? spouses.some((s) => !!s.is_unemployed)
          ? 1
          : 0
        : row.spouse_unemployed
          ? 1
          : 0;
    const childrenCount =
      children.length > 0 ? countChildrenForAf(children) : Math.max(0, Number(row.children_count ?? 0));
    const childrenOver10 =
      children.length > 0
        ? countChildrenForMajoration(children)
        : Math.min(childrenCount, Math.max(0, Math.round(Number(row.children_over_10 ?? 0))));
    await updateEmployee(
      ['marital_status', 'spouse_unemployed', 'children_count', 'children_over_10'],
      [marital, spouseUnemployed, childrenCount, childrenOver10],
    );
    return true;
  }

  async function save() {
    if (!canEdit || !row || saving) return;
    setError(null);
    setSaving(true);
    try {
      if (section === 'names') {
        if (
          !isNonEmpty(row.matricule) ||
          !isNonEmpty(row.last_name_ar) ||
          !isNonEmpty(row.first_name_ar)
        ) {
          setError(t('personnel.validationRequired'));
          return;
        }
        await updateEmployee(
          [
            'matricule',
            'gender',
            'last_name_ar',
            'first_name_ar',
            'last_name_fr',
            'first_name_fr',
            'father_name',
            'mother_name',
            'f_v_chahid',
          ],
          [
            row.matricule,
            row.gender || null,
            row.last_name_ar,
            row.first_name_ar,
            row.last_name_fr,
            row.first_name_fr,
            row.father_name,
            row.mother_name,
            row.f_v_chahid,
          ],
        );
      } else if (section === 'status') {
        const career = row.career_state || 'employé';
        if (career !== 'employé' && !row.separation_date) {
          setError(t('personnel.careerNeedSeparation'));
          return;
        }
        await updateEmployee(
          ['employment_type', 'filiere_code', 'regie_da', 'career_state', 'separation_date', 'exit_code'],
          [
            row.employment_type ? normalizeEmpType(row.employment_type) || row.employment_type : null,
            row.filiere_code || null,
            Math.max(0, Number(row.regie_da ?? 0) || 0),
            career,
            career === 'employé' ? null : row.separation_date,
            career === 'employé' ? null : row.exit_code,
          ],
        );
      } else if (section === 'contact') {
        if (!isValidPhone(row.phone ?? '')) {
          setError(t('personnel.validationPhone'));
          return;
        }
        await updateEmployee(['phone', 'address'], [row.phone, row.address]);
      } else if (section === 'payment') {
        const accountTrim = bankAccount.trim();
        const enc = await encodeFieldValueIfChanged(accountTrim, row.bank_account_enc);
        await updateEmployee(
          ['bank_id', 'payment_method_id', 'bank_account_enc'],
          [row.bank_id, row.payment_method_id, enc],
        );
      } else if (section === 'dates') {
        await updateEmployee(
          ['hire_date', 'nomination_date', 'nin', 'cnas_number', 'mutuelle_number', 'mutuelle_code'],
          [
            row.hire_date || null,
            row.nomination_date || null,
            row.nin,
            row.cnas_number,
            row.mutuelle_number,
            row.mutuelle_code,
          ],
        );
      } else if (section === 'admin') {
        await updateEmployee(
          ['budget_code', 'fonction_code', 'cat_sec_origine', 'aln_oc_fln'],
          [row.budget_code, row.fonction_code, row.cat_sec_origine, row.aln_oc_fln],
        );
      } else if (section === 'family') {
        if (!(await saveFamily())) return;
      }
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  const workerName = worker
    ? `${worker.last_name_ar ?? ''} ${worker.first_name_ar ?? ''} (${worker.matricule ?? ''})`.trim()
    : '';
  const married = isMarriedForAllowances(row?.marital_status);
  const separated = (row?.career_state || 'employé') !== 'employé';

  return (
    <Dialog
      open={open && !!worker}
      wide
      title={`${t(WORKER_SECTION_TITLE_KEYS[section])} — ${workerName}`}
      onClose={onClose}
      footer={
        <>
          <Button icon={Icons.cancel} variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          {canEdit && (
            <Button icon={Icons.save} variant="primary" disabled={saving || !row} onClick={() => void save()}>
              {t('common.edit')}
            </Button>
          )}
        </>
      }
    >
      {!row ? (
        <p className="text-ink-muted">{t('common.loading')}</p>
      ) : (
        <div className="space-y-2">
          {error && (
            <div className="rounded-sm border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
              {error}
            </div>
          )}

          {section === 'names' && (
            <div className="grid gap-2 sm:grid-cols-2">
              <TextField
                label={t('personnel.matricule')}
                required
                disabled={!canEdit}
                value={row.matricule ?? ''}
                onChange={(e) => patch({ matricule: e.target.value })}
              />
              <Select
                label={t('personnel.gender')}
                disabled={!canEdit}
                value={row.gender ?? ''}
                onChange={(e) => patch({ gender: e.target.value })}
              >
                <option value="">—</option>
                <option value="M">{t('personnel.genderMale')}</option>
                <option value="F">{t('personnel.genderFemale')}</option>
              </Select>
              <TextField
                label={t('personnel.lastNameAr')}
                required
                disabled={!canEdit}
                value={row.last_name_ar ?? ''}
                onChange={(e) => patch({ last_name_ar: e.target.value })}
              />
              <TextField
                label={t('personnel.firstNameAr')}
                required
                disabled={!canEdit}
                value={row.first_name_ar ?? ''}
                onChange={(e) => patch({ first_name_ar: e.target.value })}
              />
              <TextField
                label={t('personnel.lastNameFr')}
                disabled={!canEdit}
                value={row.last_name_fr ?? ''}
                onChange={(e) => patch({ last_name_fr: e.target.value })}
              />
              <TextField
                label={t('personnel.firstNameFr')}
                disabled={!canEdit}
                value={row.first_name_fr ?? ''}
                onChange={(e) => patch({ first_name_fr: e.target.value })}
              />
              <TextField
                label={t('personnel.fatherName')}
                disabled={!canEdit}
                value={row.father_name ?? ''}
                onChange={(e) => patch({ father_name: e.target.value })}
              />
              <TextField
                label={t('personnel.motherName')}
                disabled={!canEdit}
                value={row.mother_name ?? ''}
                onChange={(e) => patch({ mother_name: e.target.value })}
              />
              <TextField
                label={t('personnel.fvChahid')}
                disabled={!canEdit}
                value={row.f_v_chahid ?? ''}
                onChange={(e) => patch({ f_v_chahid: e.target.value })}
              />
            </div>
          )}

          {section === 'status' && (
            <div className="grid gap-2 sm:grid-cols-2">
              <Select
                label={t('personnel.employmentType')}
                disabled={!canEdit}
                value={effectiveEmpType(row.employment_type, row.filiere_code) || row.employment_type || ''}
                onChange={(e) => patch({ employment_type: e.target.value })}
              >
                <option value="titulaire">{t('personnel.typeTitulaire')}</option>
                <option value="contractuel">{t('personnel.typeContractuel')}</option>
              </Select>
              <Select
                label={t('personnel.filiere')}
                disabled={!canEdit}
                value={row.filiere_code ?? ''}
                onChange={(e) => patch({ filiere_code: e.target.value })}
              >
                <option value="">—</option>
                <option value="administratif">{t('personnel.filiereAdmin')}</option>
                <option value="technique">{t('personnel.filiereTech')}</option>
                <option value="contractuel">{t('personnel.filiereCont')}</option>
              </Select>
              <TextField
                label={t('personnel.regieDa')}
                type="number"
                min={0}
                step="0.01"
                disabled={!canEdit}
                value={row.regie_da ?? 0}
                onChange={(e) =>
                  patch({ regie_da: Math.max(0, Number(e.target.value) || 0) })
                }
              />
              <Select
                label={t('personnel.careerState')}
                disabled={!canEdit}
                value={row.career_state || 'employé'}
                onChange={(e) => patch({ career_state: e.target.value })}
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
                disabled={!canEdit || !separated}
                value={dateValue(row.separation_date)}
                onChange={(e) => patch({ separation_date: e.target.value || null })}
              />
              <Select
                label={t('personnel.exitCode')}
                disabled={!canEdit || !separated}
                value={row.exit_code ?? ''}
                onChange={(e) => patch({ exit_code: e.target.value || null })}
              >
                <option value="">—</option>
                <option value="Retraite">{t('personnel.exitRetraite')}</option>
                <option value="Demission">{t('personnel.exitDemission')}</option>
                <option value="Mort">{t('personnel.exitMort')}</option>
                <option value="Revocation">{t('personnel.exitRevocation')}</option>
              </Select>
              <p className="sm:col-span-2 text-[13px] text-ink-muted">{t('personnel.careerStateHint')}</p>
            </div>
          )}

          {section === 'contact' && (
            <div className="grid gap-2 sm:grid-cols-2">
              <TextField
                label={t('personnel.phone')}
                type="tel"
                inputMode="tel"
                disabled={!canEdit}
                value={row.phone ?? ''}
                onChange={(e) => patch({ phone: e.target.value })}
              />
              <TextField
                label={t('personnel.address')}
                disabled={!canEdit}
                value={row.address ?? ''}
                onChange={(e) => patch({ address: e.target.value })}
              />
            </div>
          )}

          {section === 'payment' && (
            <div className="grid gap-2 sm:grid-cols-2">
              <Select
                label={t('personnel.paymentBank')}
                disabled={!canEdit}
                value={row.bank_id ?? ''}
                onChange={(e) => {
                  const bankId = e.target.value || null;
                  const bank = banks.find((b) => b.id === bankId);
                  patch({ bank_id: bankId, payment_method_id: bank?.payment_method_id ?? null });
                }}
              >
                <option value="">{t('personnel.paymentBankNone')}</option>
                {banks.map((b) => {
                  const abr = pickArFr(lang, b.abr_ar, b.abr_fr) || b.code || '';
                  const label =
                    b.code && abr && abr !== b.code ? `${b.code} — ${abr}` : b.code || abr || b.id;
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
              <p className="sm:col-span-2 text-[13px] text-ink-muted">{t('personnel.paymentHelp')}</p>
            </div>
          )}

          {section === 'dates' && (
            <div className="grid gap-2 sm:grid-cols-2">
              <TextField
                label={t('personnel.hireDate')}
                type="date"
                disabled={!canEdit}
                value={dateValue(row.hire_date)}
                onChange={(e) => patch({ hire_date: e.target.value })}
              />
              <TextField
                label={t('personnel.nominationDate')}
                type="date"
                disabled={!canEdit}
                value={dateValue(row.nomination_date)}
                onChange={(e) => patch({ nomination_date: e.target.value || null })}
              />
              <TextField
                label={t('personnel.nin')}
                disabled={!canEdit}
                value={row.nin ?? ''}
                onChange={(e) => patch({ nin: e.target.value })}
              />
              <TextField
                label={t('personnel.cnas')}
                disabled={!canEdit}
                value={row.cnas_number ?? ''}
                onChange={(e) => patch({ cnas_number: e.target.value })}
              />
              <TextField
                label={t('personnel.mutuelleNumber')}
                disabled={!canEdit}
                value={row.mutuelle_number ?? ''}
                onChange={(e) => patch({ mutuelle_number: e.target.value })}
              />
              <TextField
                label={t('personnel.mutuelleCode')}
                disabled={!canEdit}
                value={row.mutuelle_code ?? ''}
                onChange={(e) => patch({ mutuelle_code: e.target.value })}
              />
            </div>
          )}

          {section === 'admin' && (
            <div className="grid gap-2 sm:grid-cols-2">
              <TextField
                label={t('personnel.budgetCode')}
                disabled={!canEdit}
                value={row.budget_code ?? ''}
                onChange={(e) => patch({ budget_code: e.target.value })}
              />
              <TextField
                label={t('personnel.fonctionCode')}
                disabled={!canEdit}
                value={row.fonction_code ?? ''}
                onChange={(e) => patch({ fonction_code: e.target.value })}
              />
              <TextField
                label={t('personnel.catSecOrigine')}
                disabled={!canEdit}
                value={row.cat_sec_origine ?? ''}
                onChange={(e) => patch({ cat_sec_origine: e.target.value })}
              />
              <TextField
                label={t('personnel.alnOcFln')}
                disabled={!canEdit}
                value={row.aln_oc_fln ?? ''}
                onChange={(e) => patch({ aln_oc_fln: e.target.value })}
              />
            </div>
          )}

          {section === 'family' && (
            <div className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <Select
                  label={t('personnel.maritalStatus')}
                  disabled={!canEdit}
                  value={normalizeMaritalStatus(row.marital_status) ?? ''}
                  onChange={(e) => {
                    const v = e.target.value || null;
                    patch({
                      marital_status: v,
                      spouse_unemployed: isMarriedForAllowances(v) ? row.spouse_unemployed : 0,
                    });
                  }}
                >
                  <option value="">—</option>
                  <option value="أعزب">{t('personnel.maritalSingle')}</option>
                  <option value="متزوج">{t('personnel.maritalMarried')}</option>
                  <option value="مطلق">{t('personnel.maritalDivorced')}</option>
                  <option value="أرمل">{t('personnel.maritalWidowed')}</option>
                </Select>
                {!deps.some((d) => d.relation_type === 'spouse') && (
                  <Checkbox
                    label={t('personnel.spouseUnemployed')}
                    disabled={!canEdit || !married}
                    checked={married && !!row.spouse_unemployed}
                    onChange={(e) => patch({ spouse_unemployed: e.target.checked ? 1 : 0 })}
                  />
                )}
                {(() => {
                  const childDeps = deps.filter((d) => d.relation_type === 'child');
                  const hasChildDeps = childDeps.length > 0;
                  const afVal = hasChildDeps ? countChildrenForAf(childDeps) : (row.children_count ?? 0);
                  const over10Val = hasChildDeps
                    ? countChildrenForMajoration(childDeps)
                    : Math.min(afVal, Math.max(0, Number(row.children_over_10 ?? 0)));
                  return (
                    <>
                      <TextField
                        label={t('personnel.childrenCount')}
                        type="number"
                        min={0}
                        readOnly={hasChildDeps}
                        disabled={!canEdit || hasChildDeps}
                        value={afVal}
                        onChange={(e) => {
                          const nextCount = Math.max(0, Math.round(Number(e.target.value) || 0));
                          patch({
                            children_count: nextCount,
                            children_over_10: Math.min(nextCount, Math.max(0, Number(row.children_over_10 ?? 0))),
                          });
                        }}
                      />
                      <TextField
                        label={t('personnel.childrenOver10')}
                        type="number"
                        min={0}
                        max={afVal}
                        readOnly={hasChildDeps}
                        disabled={!canEdit || hasChildDeps}
                        value={over10Val}
                        onChange={(e) =>
                          patch({
                            children_over_10: Math.min(
                              afVal,
                              Math.max(0, Math.round(Number(e.target.value) || 0)),
                            ),
                          })
                        }
                      />
                    </>
                  );
                })()}
              </div>
              <p className="rounded-sm border border-desk bg-admin-50 px-2 py-1.5 text-[13px] text-admin-600">
                {t('personnel.familyPayHelp')}
              </p>

              <section className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[14px] font-semibold text-navy">{t('personnel.sectionSpouse')}</h3>
                  {canEdit && married && !deps.some((d) => d.relation_type === 'spouse') && (
                    <Button icon={Icons.add} variant="secondary" onClick={() => addDep('spouse')}>
                      {t('personnel.addSpouse')}
                    </Button>
                  )}
                  {!married && (
                    <span className="text-[13px] text-ink-muted">{t('personnel.spouseOnlyIfMarried')}</span>
                  )}
                </div>
                {deps
                  .filter((d) => d.relation_type === 'spouse')
                  .map((d) => (
                    <DepRowEditor
                      key={d.id}
                      dep={d}
                      canEdit={canEdit}
                      onPatch={(p) => patchDep(d.id, p)}
                      onRemove={() => removeDep(d)}
                    />
                  ))}
              </section>

              <section className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[14px] font-semibold text-navy">{t('personnel.sectionChildren')}</h3>
                  {canEdit && (
                    <Button icon={Icons.add} variant="secondary" onClick={() => addDep('child')}>
                      {t('personnel.addChild')}
                    </Button>
                  )}
                </div>
                {deps
                  .filter((d) => d.relation_type === 'child')
                  .map((d) => (
                    <DepRowEditor
                      key={d.id}
                      dep={d}
                      canEdit={canEdit}
                      onPatch={(p) => patchDep(d.id, p)}
                      onRemove={() => removeDep(d)}
                    />
                  ))}
                {!deps.some((d) => d.relation_type === 'child') && (
                  <p className="text-xs text-admin-400">{t('personnel.noChildren')}</p>
                )}
              </section>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}

function DepRowEditor({
  dep,
  canEdit,
  onPatch,
  onRemove,
}: {
  dep: DepDraft;
  canEdit: boolean;
  onPatch: (p: Partial<DepDraft>) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid items-end gap-1.5 border border-desk bg-desk-chrome/40 p-2 sm:grid-cols-[2fr_1.35fr_1fr_auto]">
      <TextField
        label={t('personnel.depName')}
        required
        disabled={!canEdit}
        value={dep.full_name}
        onChange={(e) => onPatch({ full_name: e.target.value })}
      />
      <TextField
        label={t('personnel.depBirth')}
        type="date"
        disabled={!canEdit}
        value={dep.birth_date}
        onChange={(e) => onPatch({ birth_date: e.target.value })}
      />
      <Select
        label={t('personnel.depGender')}
        disabled={!canEdit}
        value={dep.gender}
        onChange={(e) => onPatch({ gender: e.target.value })}
      >
        <option value="">—</option>
        <option value="M">{t('personnel.genderMale')}</option>
        <option value="F">{t('personnel.genderFemale')}</option>
      </Select>
      {canEdit ? (
        <Button icon={Icons.delete} variant="danger" onClick={onRemove}>
          {t('common.delete')}
        </Button>
      ) : (
        <span />
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:col-span-full">
        {dep.relation_type === 'spouse' ? (
          <Checkbox
            label={t('personnel.spouseUnemployed')}
            disabled={!canEdit}
            checked={!!dep.is_unemployed}
            onChange={(e) => onPatch({ is_unemployed: e.target.checked ? 1 : 0 })}
          />
        ) : (
          <>
            <Checkbox
              label={t('personnel.depInSchool')}
              disabled={!canEdit}
              checked={!!dep.in_school}
              onChange={(e) => onPatch({ in_school: e.target.checked ? 1 : 0 })}
            />
            {!isMaleDependentGender(dep.gender) && (
              <Checkbox
                label={t('personnel.depExcludeAf')}
                disabled={!canEdit}
                checked={!!dep.is_excluded_af}
                onChange={(e) => onPatch({ is_excluded_af: e.target.checked ? 1 : 0 })}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
