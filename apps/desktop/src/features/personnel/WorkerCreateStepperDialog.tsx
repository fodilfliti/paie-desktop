import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CONTRACT_ECHELON,
  CONTRACT_IEP_PER_YEAR,
  countChildrenForAf,
  countChildrenForMajoration,
  echelonPointsFromScale,
  isMaleDependentGender,
  isMarriedForAllowances,
  isSavableCareerEchelon,
  normalizeMaritalStatus,
  type CategoryScaleRow,
} from '@paie/shared';
import {
  Button,
  Checkbox,
  Dialog,
  Icons,
  isValidPhone,
  SearchableSelect,
  Select,
  StatusMsg,
  TextField,
} from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import { pickArFr } from '../../lib/labels';
import { scheduleAfterMutation } from '../sync';
import { encodeFieldValueIfChanged, toPlainFieldValue } from '../../crypto/fieldCrypto';
import { EMPTY_GRADE_OPTIONS, gradeSelectValue, loadGradeOptions, type GradeOptions } from './gradeOptions';
import { resolvePosteId } from './posteSuperieur';

interface RefOption {
  id: string;
  name_ar: string;
  name_fr: string | null;
}

interface PosteOption {
  id: string;
  name_ar: string;
  points: number;
  scale_code: string | null;
}

interface BankOption {
  id: string;
  code: string;
  abr_ar: string | null;
  abr_fr: string | null;
  payment_method_id: string | null;
  pm_code: string | null;
  pm_name_ar: string | null;
  pm_name_fr: string | null;
}

interface ScaleOption extends CategoryScaleRow {
  category_no: number;
  base_index: number;
}

interface DepDraft {
  key: string;
  full_name: string;
  birth_date: string;
  gender: string;
  in_school: boolean;
  is_excluded_af: boolean;
}

interface FormState {
  matricule: string;
  gender: string;
  lastAr: string;
  firstAr: string;
  lastFr: string;
  firstFr: string;
  birthDate: string;
  birthPlace: string;
  fatherName: string;
  motherName: string;
  fvChahid: string;
  empType: string;
  filiere: string;
  serviceId: string;
  hireDate: string;
  nominationDate: string;
  phone: string;
  address: string;
  handicapped: boolean;
  regieDa: string;
  careerState: string;
  separationDate: string;
  exitCode: string;
  gradeId: string;
  categoryNo: number | null;
  echelon: number | null;
  contractYears: string;
  section: string;
  posteId: string;
  effectiveFrom: string;
  marital: string;
  spouseUnemployed: boolean;
  spouse: DepDraft | null;
  children: DepDraft[];
  manualChildren: string;
  manualOver10: string;
  bankId: string;
  account: string;
  nin: string;
  cnas: string;
  mutuelleNumber: string;
  mutuelleCode: string;
  budgetCode: string;
  fonctionCode: string;
  catSecOrigine: string;
  alnOcFln: string;
}

const EMPTY_FORM: FormState = {
  matricule: '',
  gender: '',
  lastAr: '',
  firstAr: '',
  lastFr: '',
  firstFr: '',
  birthDate: '',
  birthPlace: '',
  fatherName: '',
  motherName: '',
  fvChahid: '',
  empType: 'titulaire',
  filiere: 'administratif',
  serviceId: '',
  hireDate: '',
  nominationDate: '',
  phone: '',
  address: '',
  handicapped: false,
  regieDa: '0',
  careerState: 'employé',
  separationDate: '',
  exitCode: '',
  gradeId: '',
  categoryNo: null,
  echelon: null,
  contractYears: '0',
  section: '',
  posteId: '',
  effectiveFrom: '',
  marital: 'أعزب',
  spouseUnemployed: false,
  spouse: null,
  children: [],
  manualChildren: '0',
  manualOver10: '0',
  bankId: '',
  account: '',
  nin: '',
  cnas: '',
  mutuelleNumber: '',
  mutuelleCode: '',
  budgetCode: '',
  fonctionCode: '',
  catSecOrigine: '',
  alnOcFln: '',
};

const STEP_KEYS = ['identity', 'status', 'career', 'spouse', 'children', 'payment'] as const;
type StepKey = (typeof STEP_KEYS)[number];
const CAREER_STEP = STEP_KEYS.indexOf('career');
const LAST_STEP = STEP_KEYS.length - 1;

const OPTIONAL_STEP: Record<StepKey, boolean> = {
  identity: false,
  status: false,
  career: false,
  spouse: false,
  children: false,
  payment: true,
};

const STEP_LABEL_KEY: Record<StepKey, string> = {
  identity: 'personnel.createStepIdentity',
  status: 'personnel.createStepStatus',
  career: 'personnel.createStepCareer',
  spouse: 'personnel.createStepSpouse',
  children: 'personnel.createStepChildren',
  payment: 'personnel.createStepPayment',
};

export interface WorkerCreateStepperDialogProps {
  open: boolean;
  /** When set, opens in Edit mode for this worker instead of creating a new one. */
  workerId?: string | null;
  existingMatricules?: readonly string[];
  /** Full-page edit in the worker window (no dialog chrome). */
  embedded?: boolean;
  canEdit?: boolean;
  onClose: () => void;
  onCreated?: (workerId: string) => void;
  onSaved?: (workerId: string) => void;
}

function suggestNextMatricule(existing: readonly string[]): string {
  const taken = new Set(existing.map((m) => m.trim().toLowerCase()).filter(Boolean));
  let maxVal = -1;
  let width = 6;
  for (const raw of existing) {
    const s = raw.trim();
    if (!/^\d+$/.test(s)) continue;
    const n = Number.parseInt(s, 10);
    if (Number.isFinite(n) && n > maxVal) {
      maxVal = n;
      width = Math.max(4, s.length);
    }
  }
  let candidate = maxVal < 0 ? 10000 : maxVal + 1;
  let formatted = String(candidate).padStart(width, '0');
  while (taken.has(formatted.toLowerCase())) {
    candidate += 1;
    formatted = String(candidate).padStart(width, '0');
  }
  return formatted;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function newDep(gender = ''): DepDraft {
  return {
    key: crypto.randomUUID(),
    full_name: '',
    birth_date: '',
    gender,
    in_school: false,
    is_excluded_af: false,
  };
}

function nonNegInt(raw: string): number {
  return Math.max(0, Math.round(Number(raw) || 0));
}

function orNull(v: string): string | null {
  const s = v.trim();
  return s ? s : null;
}

function StepSection({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="rounded-sm border border-desk bg-desk-raised p-2">
      {title ? (
        <h3 className="mb-2 border-b border-desk pb-1 text-[13px] font-semibold text-navy">{title}</h3>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function WorkerCreateStepperDialog({
  open,
  workerId,
  existingMatricules = [],
  embedded = false,
  canEdit = true,
  onClose,
  onCreated,
  onSaved,
}: WorkerCreateStepperDialogProps) {
  const isEdit = !!workerId;
  const readOnly = isEdit && !canEdit;
  const { t, i18n } = useTranslation();
  const lang = i18n.language;

  const [step, setStep] = useState(0);
  const [touched, setTouched] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editCareerId, setEditCareerId] = useState<string | null>(null);
  const [origCareer, setOrigCareer] = useState<{
    gradeId: string;
    categoryNo: number | null;
    echelon: number | null;
    posteId: string;
    effectiveFrom: string;
    section: string;
    contractYears: string;
  } | null>(null);
  const [origDepIds, setOrigDepIds] = useState<string[]>([]);
  const [origAccountEnc, setOrigAccountEnc] = useState<string | null>(null);

  const [services, setServices] = useState<RefOption[]>([]);
  const [grades, setGrades] = useState<GradeOptions>(EMPTY_GRADE_OPTIONS);
  const [postes, setPostes] = useState<PosteOption[]>([]);
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [scales, setScales] = useState<ScaleOption[]>([]);
  const [allMatricules, setAllMatricules] = useState<string[]>([]);

  function patch(p: Partial<FormState>) {
    setForm((prev) => ({ ...prev, ...p }));
    setError(null);
  }

  function patchChild(key: string, p: Partial<DepDraft>) {
    setForm((prev) => ({
      ...prev,
      children: prev.children.map((c) => (c.key === key ? { ...c, ...p } : c)),
    }));
    setError(null);
  }

  useEffect(() => {
    if (!open && !embedded) return;
    setStep(0);
    setTouched(new Set());
    setError(null);
    setBusy(false);
    setEditCareerId(null);
    setOrigCareer(null);
    setOrigDepIds([]);
    setOrigAccountEnc(null);
    if (!isEdit) {
      setForm({ ...EMPTY_FORM, matricule: suggestNextMatricule(existingMatricules) });
    }

    let cancelled = false;
    void (async () => {
      try {
        const [svcs, grds, psts, bnks, scls, mats] = await Promise.all([
          queryAll<RefOption>(
            `SELECT id, name_ar, name_fr FROM ref_service WHERE is_deleted=0 ORDER BY name_ar, name_fr`,
          ),
          loadGradeOptions(),
          queryAll<PosteOption>(
            `SELECT id, name_ar, points, scale_code FROM ref_poste_superieur WHERE is_deleted=0 AND COALESCE(is_hidden,0)=0 ORDER BY points DESC, scale_code DESC, name_ar`,
          ),
          queryAll<BankOption>(
            `SELECT b.id, b.code, b.abr_ar, b.abr_fr, b.payment_method_id,
                    pm.code AS pm_code, pm.name_ar AS pm_name_ar, pm.name_fr AS pm_name_fr
             FROM ref_bank b
             LEFT JOIN ref_payment_method pm ON pm.id = b.payment_method_id AND pm.is_deleted=0
             WHERE b.is_deleted=0 AND b.payment_method_id IS NOT NULL
             ORDER BY CASE UPPER(COALESCE(pm.code,''))
               WHEN 'CCP' THEN 0 WHEN 'TRESOR' THEN 1 WHEN 'ORDER' THEN 2
               ELSE 3 END, b.code`,
          ),
          queryAll<ScaleOption>(
            `SELECT category_no, base_index, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12
               FROM ref_category_scale WHERE is_deleted=0 ORDER BY category_no`,
          ),
          queryAll<{ matricule: string | null }>(
            isEdit
              ? `SELECT matricule FROM employees WHERE is_deleted=0 AND matricule IS NOT NULL AND id != ?`
              : `SELECT matricule FROM employees WHERE is_deleted=0 AND matricule IS NOT NULL`,
            isEdit ? [workerId] : [],
          ),
        ]);
        if (cancelled) return;
        const dbMats = mats.map((m) => (m.matricule ?? '').trim()).filter(Boolean);
        setAllMatricules(dbMats);
        setServices(svcs);
        setGrades(grds);
        setPostes(psts);
        setBanks(bnks);
        setScales(scls);

        if (isEdit && workerId) {
          const [empRows, carRows, depRows] = await Promise.all([
            queryAll<Record<string, unknown>>(
              `SELECT matricule, nin, last_name_ar, first_name_ar, last_name_fr, first_name_fr,
                      birth_date, birth_place, address, phone, cnas_number, hire_date,
                      employment_type, filiere_code, marital_status, spouse_unemployed,
                      children_count, children_over_10, gender, service_id,
                      bank_id, bank_account_enc, is_handicapped, regie_da,
                      career_state, separation_date, exit_code,
                      nomination_date, budget_code, fonction_code,
                      mutuelle_number, mutuelle_code, father_name, mother_name,
                      cat_sec_origine, aln_oc_fln, f_v_chahid
               FROM employees WHERE id=? AND is_deleted=0 LIMIT 1`,
              [workerId],
            ),
            queryAll<Record<string, unknown>>(
              `SELECT id, grade_id, category_no, echelon, section, base_index, echelon_index,
                      poste_superieur_index, poste_superieur_id, effective_from
               FROM employee_career WHERE employee_id=? AND is_deleted=0
               ORDER BY effective_from DESC, created_at DESC LIMIT 1`,
              [workerId],
            ),
            queryAll<Record<string, unknown>>(
              `SELECT id, full_name, birth_date, gender, in_school, relation_type, is_excluded_af
               FROM employee_dependents WHERE employee_id=? AND is_deleted=0 ORDER BY created_at`,
              [workerId],
            ),
          ]);
          if (cancelled) return;
          const emp = empRows[0];
          const car = carRows[0];
          const accEnc = (emp?.bank_account_enc as string | null) ?? null;
          setOrigAccountEnc(accEnc);
          const plainAcc = accEnc ? (await toPlainFieldValue(accEnc)) ?? '' : '';
          if (cancelled) return;

          setEditCareerId(car ? String(car.id) : null);
          setOrigDepIds(depRows.map((d) => String(d.id)));

          const spouseRow = depRows.find((d) => d.relation_type === 'spouse');
          const childRows = depRows.filter((d) => (d.relation_type ?? 'child') === 'child');
          const carEch = car?.echelon != null ? Number(car.echelon) : null;
          const carEchIdx = car?.echelon_index != null ? Number(car.echelon_index) : 0;
          const carPsIdx = car?.poste_superieur_index != null ? Number(car.poste_superieur_index) : null;
          const carPsId = (car?.poste_superieur_id as string | null) ?? null;
          const resolvedPoste = resolvePosteId(
            psts.map((p) => ({ id: p.id, points: p.points, scale_code: p.scale_code ?? '' })),
            carPsIdx,
            carPsId,
          );
          const str = (v: unknown) => (v == null ? '' : String(v));
          const dt = (v: unknown) => (v == null ? '' : String(v).replace(/\//g, '-').slice(0, 10));

          setForm({
            matricule: str(emp?.matricule),
            gender: str(emp?.gender),
            lastAr: str(emp?.last_name_ar),
            firstAr: str(emp?.first_name_ar),
            lastFr: str(emp?.last_name_fr),
            firstFr: str(emp?.first_name_fr),
            birthDate: dt(emp?.birth_date),
            birthPlace: str(emp?.birth_place),
            fatherName: str(emp?.father_name),
            motherName: str(emp?.mother_name),
            fvChahid: str(emp?.f_v_chahid),
            empType: str(emp?.employment_type) || 'titulaire',
            filiere: str(emp?.filiere_code) || 'administratif',
            serviceId: str(emp?.service_id),
            hireDate: dt(emp?.hire_date),
            nominationDate: dt(emp?.nomination_date),
            phone: str(emp?.phone),
            address: str(emp?.address),
            handicapped: Number(emp?.is_handicapped ?? 0) === 1,
            regieDa: str(emp?.regie_da ?? 0),
            careerState: str(emp?.career_state) || 'employé',
            separationDate: dt(emp?.separation_date),
            exitCode: str(emp?.exit_code),
            gradeId: gradeSelectValue(grds, (car?.grade_id as string | null) ?? null),
            categoryNo: car?.category_no != null ? Number(car.category_no) : null,
            echelon: carEch,
            contractYears:
              carEch === CONTRACT_ECHELON
                ? String(Math.round(carEchIdx / CONTRACT_IEP_PER_YEAR))
                : '0',
            section: str(car?.section),
            posteId: resolvedPoste.startsWith('__pts:') ? '' : resolvedPoste,
            effectiveFrom: dt(car?.effective_from),
            marital: str(emp?.marital_status) || 'أعزب',
            spouseUnemployed: Number(emp?.spouse_unemployed ?? 0) === 1,
            spouse: spouseRow
              ? {
                  key: String(spouseRow.id),
                  full_name: str(spouseRow.full_name),
                  birth_date: dt(spouseRow.birth_date),
                  gender: str(spouseRow.gender),
                  in_school: false,
                  is_excluded_af: false,
                }
              : null,
            children: childRows.map((c) => ({
              key: String(c.id),
              full_name: str(c.full_name),
              birth_date: dt(c.birth_date),
              gender: str(c.gender),
              in_school: Number(c.in_school ?? 0) === 1,
              is_excluded_af: Number(c.is_excluded_af ?? 0) === 1,
            })),
            manualChildren: str(emp?.children_count ?? 0),
            manualOver10: str(emp?.children_over_10 ?? 0),
            bankId: str(emp?.bank_id),
            account: plainAcc,
            nin: str(emp?.nin),
            cnas: str(emp?.cnas_number),
            mutuelleNumber: str(emp?.mutuelle_number),
            mutuelleCode: str(emp?.mutuelle_code),
            budgetCode: str(emp?.budget_code),
            fonctionCode: str(emp?.fonction_code),
            catSecOrigine: str(emp?.cat_sec_origine),
            alnOcFln: str(emp?.aln_oc_fln),
          });
          setOrigCareer(
            car
              ? {
                  gradeId: gradeSelectValue(grds, (car?.grade_id as string | null) ?? null),
                  categoryNo: car?.category_no != null ? Number(car.category_no) : null,
                  echelon: carEch,
                  posteId: resolvedPoste.startsWith('__pts:') ? '' : resolvedPoste,
                  effectiveFrom: dt(car?.effective_from),
                  section: str(car?.section),
                  contractYears:
                    carEch === CONTRACT_ECHELON
                      ? String(Math.round(carEchIdx / CONTRACT_IEP_PER_YEAR))
                      : '0',
                }
              : null,
          );
        } else {
          setOrigCareer(null);
          setForm((prev) => ({
            ...prev,
            matricule: suggestNextMatricule(dbMats.length > 0 ? dbMats : existingMatricules),
          }));
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, workerId, embedded]);

  const effectiveMatricules = allMatricules.length > 0 ? allMatricules : existingMatricules;
  const matTrim = form.matricule.trim();
  const isMatriculeTaken =
    matTrim.length > 0 &&
    effectiveMatricules.some((m) => m.trim().toLowerCase() === matTrim.toLowerCase());

  const married = isMarriedForAllowances(form.marital);
  const isContract = form.echelon === CONTRACT_ECHELON;
  const scale = scales.find((s) => s.category_no === form.categoryNo) ?? null;
  const baseIndex = scale?.base_index ?? null;
  const echelonIndex = isContract
    ? nonNegInt(form.contractYears) * CONTRACT_IEP_PER_YEAR
    : form.echelon != null
      ? echelonPointsFromScale(scale, form.echelon)
      : null;

  const childCounts = useMemo(() => {
    if (form.children.length === 0) {
      const n = nonNegInt(form.manualChildren);
      return { af: n, over10: Math.min(n, nonNegInt(form.manualOver10)) };
    }
    const items = form.children.map((c) => ({
      birth_date: c.birth_date || null,
      gender: c.gender || null,
      is_excluded_af: !isMaleDependentGender(c.gender) && c.is_excluded_af ? 1 : 0,
    }));
    return { af: countChildrenForAf(items), over10: countChildrenForMajoration(items) };
  }, [form.children, form.manualChildren, form.manualOver10]);

  function dateIssue(v: string): string | null {
    if (!v) return null;
    if (v > todayIso()) return t('personnel.createDateFuture');
    if (v < '1900-01-01') return t('personnel.createDateOld');
    return null;
  }

  /** Field errors per step; the first entry is the step's blocking message. */
  const stepErrors = useMemo((): Record<string, string>[] => {
    const required = t('personnel.validationRequired');
    const identity: Record<string, string> = {};
    if (!matTrim) identity.matricule = required;
    else if (isMatriculeTaken) identity.matricule = t('personnel.createMatriculeExists');
    if (!form.lastAr.trim()) identity.lastAr = required;
    if (!form.firstAr.trim()) identity.firstAr = required;
    const birthErr = dateIssue(form.birthDate);
    if (birthErr) identity.birthDate = birthErr;

    const status: Record<string, string> = {};
    if (!isValidPhone(form.phone)) status.phone = t('personnel.validationPhone');
    const hireErr = dateIssue(form.hireDate);
    if (hireErr) status.hireDate = hireErr;
    else if (form.hireDate && form.birthDate && form.hireDate < form.birthDate) {
      status.hireDate = t('personnel.createHireBeforeBirth');
    }
    if (form.nominationDate && form.hireDate && form.nominationDate < form.hireDate) {
      status.nominationDate = t('personnel.createNominationBeforeHire');
    }
    if (isEdit && form.careerState && form.careerState !== 'employé' && !form.separationDate) {
      status.separationDate = t('personnel.careerNeedSeparation');
    }

    const career: Record<string, string> = {};
    if (form.categoryNo == null) career.categoryNo = required;
    if (form.echelon == null || !isSavableCareerEchelon(form.echelon)) {
      career.echelon = required;
    }
    if (!form.effectiveFrom) career.effectiveFrom = required;

    const spouse: Record<string, string> = {};
    if (married && form.spouse) {
      if (!form.spouse.full_name.trim()) spouse.spouseName = t('personnel.createDepNameRequired');
      const e = dateIssue(form.spouse.birth_date);
      if (e) spouse.spouseBirth = e;
    }

    const children: Record<string, string> = {};
    for (const c of form.children) {
      if (!c.full_name.trim()) children[`name:${c.key}`] = t('personnel.createDepNameRequired');
      if (!c.birth_date) children[`birth:${c.key}`] = t('personnel.createChildBirthRequired');
      else {
        const e = dateIssue(c.birth_date);
        if (e) children[`birth:${c.key}`] = e;
      }
    }

    return [identity, status, career, spouse, children, {}];
  }, [form, matTrim, isMatriculeTaken, married, isEdit, t]);

  function fieldError(stepIdx: number, key: string): string | null {
    const errs = stepErrors[stepIdx] ?? {};
    if (key === 'matricule' && isMatriculeTaken) return errs.matricule ?? null;
    if (!touched.has(stepIdx)) return null;
    return errs[key] ?? null;
  }

  function firstError(stepIdx: number): string | null {
    const vals = Object.values(stepErrors[stepIdx] ?? {});
    return vals[0] ?? null;
  }

  function touch(stepIdx: number) {
    setTouched((prev) => new Set(prev).add(stepIdx));
  }

  function enterStep(target: number) {
    if (target === CAREER_STEP) {
      setForm((prev) => ({
        ...prev,
        effectiveFrom: prev.effectiveFrom || prev.hireDate || todayIso(),
        echelon:
          prev.echelon == null && prev.empType === 'contractuel' ? CONTRACT_ECHELON : prev.echelon,
      }));
    }
    setStep(target);
  }

  function goTo(target: number) {
    setError(null);
    if (isEdit || target <= step) {
      setStep(target);
      return;
    }
    for (let i = step; i < target; i += 1) {
      const msg = firstError(i);
      if (msg && (!OPTIONAL_STEP[STEP_KEYS[i]!] || i === step)) {
        touch(i);
        setStep(i);
        setError(msg);
        return;
      }
    }
    enterStep(target);
  }

  function skip() {
    setError(null);
    enterStep(Math.min(LAST_STEP, step + 1));
  }

  async function handleSubmit() {
    if (readOnly) return;
    for (let i = 0; i < STEP_KEYS.length; i += 1) {
      const msg = firstError(i);
      if (msg) {
        touch(i);
        setStep(i);
        setError(msg);
        return;
      }
    }
    setBusy(true);
    setError(null);
    const now = new Date().toISOString();
    const bank = banks.find((b) => b.id === form.bankId) ?? null;
    const accTrim = form.account.trim();
    const spouseUnemployed = married && form.spouseUnemployed ? 1 : 0;
    const poste = postes.find((p) => p.id === form.posteId) ?? null;

    if (isEdit && workerId) {
      const touchedDepIds: string[] = [];
      let savedCareerId = editCareerId;
      try {
        const accountEnc = accTrim
          ? await encodeFieldValueIfChanged(accTrim, origAccountEnc)
          : null;
        await runSql(
          `UPDATE employees SET
            matricule=?, nin=?, last_name_ar=?, first_name_ar=?, last_name_fr=?, first_name_fr=?,
            birth_date=?, birth_place=?, address=?, phone=?, cnas_number=?, hire_date=?,
            employment_type=?, filiere_code=?, marital_status=?, spouse_unemployed=?,
            children_count=?, children_over_10=?, gender=?, service_id=?,
            payment_method_id=?, bank_id=?, bank_account_enc=?, is_handicapped=?, regie_da=?,
            career_state=?, separation_date=?, exit_code=?,
            nomination_date=?, budget_code=?, fonction_code=?,
            mutuelle_number=?, mutuelle_code=?, father_name=?, mother_name=?,
            cat_sec_origine=?, aln_oc_fln=?, f_v_chahid=?, updated_at=?, is_synced=0
           WHERE id=?`,
          [
            matTrim,
            orNull(form.nin),
            form.lastAr.trim(),
            form.firstAr.trim(),
            orNull(form.lastFr),
            orNull(form.firstFr),
            orNull(form.birthDate),
            orNull(form.birthPlace),
            orNull(form.address),
            orNull(form.phone),
            orNull(form.cnas),
            orNull(form.hireDate),
            form.empType || 'titulaire',
            orNull(form.filiere),
            normalizeMaritalStatus(form.marital) || form.marital || null,
            spouseUnemployed,
            childCounts.af,
            childCounts.over10,
            orNull(form.gender),
            orNull(form.serviceId),
            bank?.payment_method_id ?? null,
            bank?.id ?? null,
            accountEnc,
            form.handicapped ? 1 : 0,
            Math.max(0, Number(form.regieDa) || 0),
            form.careerState || 'employé',
            form.careerState && form.careerState !== 'employé' ? orNull(form.separationDate) : null,
            form.careerState && form.careerState !== 'employé' ? orNull(form.exitCode) : null,
            orNull(form.nominationDate),
            orNull(form.budgetCode),
            orNull(form.fonctionCode),
            orNull(form.mutuelleNumber),
            orNull(form.mutuelleCode),
            orNull(form.fatherName),
            orNull(form.motherName),
            orNull(form.catSecOrigine),
            orNull(form.alnOcFln),
            orNull(form.fvChahid),
            now,
            workerId,
          ],
        );

        const postChanged =
          !!origCareer &&
          (form.gradeId !== origCareer.gradeId ||
            form.categoryNo !== origCareer.categoryNo ||
            form.echelon !== origCareer.echelon ||
            form.posteId !== origCareer.posteId ||
            form.effectiveFrom !== origCareer.effectiveFrom);
        const careerMetaChanged =
          !!origCareer &&
          (form.section !== origCareer.section || form.contractYears !== origCareer.contractYears);

        if (savedCareerId && postChanged) {
          await runSql(
            `UPDATE employee_career SET effective_to=?, updated_at=?, is_synced=0 WHERE id=?`,
            [form.effectiveFrom, now, savedCareerId],
          );
          scheduleAfterMutation('employee_career', savedCareerId);
          savedCareerId = crypto.randomUUID();
          await runSql(
            `INSERT INTO employee_career (
              id, employee_id, grade_id, category_no, echelon, section, base_index, echelon_index,
              poste_superieur_index, poste_superieur_id, effective_from, effective_to, created_at, updated_at,
              is_deleted, is_synced
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 0, 0)`,
            [
              savedCareerId,
              workerId,
              orNull(form.gradeId),
              form.categoryNo,
              form.echelon,
              orNull(form.section),
              baseIndex,
              echelonIndex,
              poste?.points ?? null,
              poste?.id ?? null,
              form.effectiveFrom || todayIso(),
              now,
              now,
            ],
          );
        } else if (savedCareerId && (!origCareer || careerMetaChanged)) {
          await runSql(
            `UPDATE employee_career SET
              grade_id=?, category_no=?, echelon=?, section=?, base_index=?, echelon_index=?,
              poste_superieur_index=?, poste_superieur_id=?, effective_from=?, updated_at=?, is_synced=0
             WHERE id=?`,
            [
              orNull(form.gradeId),
              form.categoryNo,
              form.echelon,
              orNull(form.section),
              baseIndex,
              echelonIndex,
              poste?.points ?? null,
              poste?.id ?? null,
              form.effectiveFrom,
              now,
              savedCareerId,
            ],
          );
        } else if (!savedCareerId) {
          savedCareerId = crypto.randomUUID();
          await runSql(
            `INSERT INTO employee_career (
              id, employee_id, grade_id, category_no, echelon, section, base_index, echelon_index,
              poste_superieur_index, poste_superieur_id, effective_from, effective_to, created_at, updated_at,
              is_deleted, is_synced
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 0, 0)`,
            [
              savedCareerId,
              workerId,
              orNull(form.gradeId),
              form.categoryNo,
              form.echelon,
              orNull(form.section),
              baseIndex,
              echelonIndex,
              poste?.points ?? null,
              poste?.id ?? null,
              form.effectiveFrom || todayIso(),
              now,
              now,
            ],
          );
        }

        const deps: { row: DepDraft; relation: 'spouse' | 'child' }[] = [];
        if (married && form.spouse) deps.push({ row: form.spouse, relation: 'spouse' });
        for (const c of form.children) deps.push({ row: c, relation: 'child' });
        const keptIds = new Set(deps.map((d) => d.row.key));
        for (const oldId of origDepIds) {
          if (!keptIds.has(oldId)) {
            await runSql(
              `UPDATE employee_dependents SET is_deleted=1, updated_at=?, is_synced=0 WHERE id=?`,
              [now, oldId],
            );
            touchedDepIds.push(oldId);
          }
        }
        const origSet = new Set(origDepIds);
        for (const { row, relation } of deps) {
          const excluded =
            relation === 'child' && !isMaleDependentGender(row.gender) && row.is_excluded_af ? 1 : 0;
          if (origSet.has(row.key)) {
            await runSql(
              `UPDATE employee_dependents SET
                full_name=?, birth_date=?, gender=?, in_school=?, relation_type=?, is_unemployed=?,
                is_excluded_af=?, updated_at=?, is_synced=0
               WHERE id=?`,
              [
                row.full_name.trim(),
                orNull(row.birth_date),
                orNull(row.gender),
                relation === 'child' && row.in_school ? 1 : 0,
                relation,
                relation === 'spouse' ? spouseUnemployed : 0,
                excluded,
                now,
                row.key,
              ],
            );
            touchedDepIds.push(row.key);
          } else {
            const depId = crypto.randomUUID();
            await runSql(
              `INSERT INTO employee_dependents (
                id, employee_id, full_name, birth_date, gender, in_school, relation_type, is_unemployed, is_excluded_af,
                created_at, updated_at, is_deleted, is_synced
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
              [
                depId,
                workerId,
                row.full_name.trim(),
                orNull(row.birth_date),
                orNull(row.gender),
                relation === 'child' && row.in_school ? 1 : 0,
                relation,
                relation === 'spouse' ? spouseUnemployed : 0,
                excluded,
                now,
                now,
              ],
            );
            touchedDepIds.push(depId);
          }
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setBusy(false);
        return;
      }
      scheduleAfterMutation('employees', workerId);
      if (savedCareerId) scheduleAfterMutation('employee_career', savedCareerId);
      for (const depId of touchedDepIds) scheduleAfterMutation('employee_dependents', depId);
      setBusy(false);
      onSaved?.(workerId);
      if (!embedded) onClose();
      return;
    }

    const id = crypto.randomUUID();
    const careerId = crypto.randomUUID();
    const depIds: string[] = [];
    try {
      const accountEnc = accTrim ? await encodeFieldValueIfChanged(accTrim, null) : null;
      await runSql(
        `INSERT INTO employees (
          id, matricule, nin, last_name_ar, first_name_ar, last_name_fr, first_name_fr,
          birth_date, birth_place, address, phone, cnas_number, hire_date,
          employment_type, filiere_code, status_code, marital_status, spouse_unemployed,
          children_count, children_over_10, gender, service_id,
          payment_method_id, bank_id, bank_account_enc, is_handicapped, regie_da,
          career_state, nomination_date, budget_code, fonction_code,
          mutuelle_number, mutuelle_code, father_name, mother_name,
          cat_sec_origine, aln_oc_fln, f_v_chahid,
          created_at, updated_at, is_deleted, is_synced
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '1', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
          'employé', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
        [
          id,
          matTrim,
          orNull(form.nin),
          form.lastAr.trim(),
          form.firstAr.trim(),
          orNull(form.lastFr),
          orNull(form.firstFr),
          orNull(form.birthDate),
          orNull(form.birthPlace),
          orNull(form.address),
          orNull(form.phone),
          orNull(form.cnas),
          orNull(form.hireDate),
          form.empType || 'titulaire',
          orNull(form.filiere),
          form.marital || null,
          spouseUnemployed,
          childCounts.af,
          childCounts.over10,
          orNull(form.gender),
          orNull(form.serviceId),
          bank?.payment_method_id ?? null,
          bank?.id ?? null,
          accountEnc,
          form.handicapped ? 1 : 0,
          Math.max(0, Number(form.regieDa) || 0),
          orNull(form.nominationDate),
          orNull(form.budgetCode),
          orNull(form.fonctionCode),
          orNull(form.mutuelleNumber),
          orNull(form.mutuelleCode),
          orNull(form.fatherName),
          orNull(form.motherName),
          orNull(form.catSecOrigine),
          orNull(form.alnOcFln),
          orNull(form.fvChahid),
          now,
          now,
        ],
      );

      await runSql(
        `INSERT INTO employee_career (
          id, employee_id, grade_id, category_no, echelon, section, base_index, echelon_index,
          poste_superieur_index, poste_superieur_id, effective_from, effective_to, created_at, updated_at,
          is_deleted, is_synced
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 0, 0)`,
        [
          careerId,
          id,
          orNull(form.gradeId),
          form.categoryNo,
          form.echelon,
          orNull(form.section),
          baseIndex,
          echelonIndex,
          poste?.points ?? null,
          poste?.id ?? null,
          form.effectiveFrom,
          now,
          now,
        ],
      );

      const deps: { row: DepDraft; relation: 'spouse' | 'child' }[] = [];
      if (married && form.spouse) deps.push({ row: form.spouse, relation: 'spouse' });
      for (const c of form.children) deps.push({ row: c, relation: 'child' });
      for (const { row, relation } of deps) {
        const depId = crypto.randomUUID();
        depIds.push(depId);
        const excluded =
          relation === 'child' && !isMaleDependentGender(row.gender) && row.is_excluded_af ? 1 : 0;
        await runSql(
          `INSERT INTO employee_dependents (
            id, employee_id, full_name, birth_date, gender, in_school, relation_type, is_unemployed, is_excluded_af,
            created_at, updated_at, is_deleted, is_synced
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
          [
            depId,
            id,
            row.full_name.trim(),
            orNull(row.birth_date),
            orNull(row.gender),
            relation === 'child' && row.in_school ? 1 : 0,
            relation,
            relation === 'spouse' ? spouseUnemployed : 0,
            excluded,
            now,
            now,
          ],
        );
      }
    } catch (e) {
      const stamp = new Date().toISOString();
      await runSql(`UPDATE employee_dependents SET is_deleted=1, updated_at=? WHERE employee_id=?`, [
        stamp,
        id,
      ]).catch(() => undefined);
      await runSql(`UPDATE employee_career SET is_deleted=1, updated_at=? WHERE id=?`, [
        stamp,
        careerId,
      ]).catch(() => undefined);
      await runSql(`UPDATE employees SET is_deleted=1, updated_at=? WHERE id=?`, [stamp, id]).catch(
        () => undefined,
      );
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
      return;
    }
    scheduleAfterMutation('employees', id);
    scheduleAfterMutation('employee_career', careerId);
    for (const depId of depIds) scheduleAfterMutation('employee_dependents', depId);
    setBusy(false);
    onCreated?.(id);
  }

  const stepKey = STEP_KEYS[step]!;
  const bankLabel = (b: BankOption) => {
    const abr = pickArFr(lang, b.abr_ar, b.abr_fr) || b.code || '';
    return b.code && abr && abr !== b.code ? `${b.code} — ${abr}` : b.code || abr || b.id;
  };
  const selectedBank = banks.find((b) => b.id === form.bankId) ?? null;

  const title = isEdit
    ? `${t('personnel.editFile')}${matTrim ? ` — ${matTrim}` : ''}`
    : t('personnel.newWorker');
  const footer = (
    <>
      {step > 0 && (
        <Button icon={Icons.back} variant="secondary" disabled={busy} onClick={() => goTo(step - 1)}>
          {t('personnel.createBack')}
        </Button>
      )}
      {!isEdit && OPTIONAL_STEP[stepKey] && step < LAST_STEP && (
        <Button variant="ghost" disabled={busy} onClick={skip}>
          {t('personnel.createSkip')}
        </Button>
      )}
      {step < LAST_STEP && (
        <Button
          icon={Icons.next}
          variant={isEdit ? 'secondary' : 'primary'}
          disabled={busy || (!isEdit && step === 0 && isMatriculeTaken)}
          onClick={() => goTo(step + 1)}
        >
          {t('personnel.createNext')}
        </Button>
      )}
      {isEdit ? (
        !readOnly && (
          <Button
            icon={Icons.save}
            variant="primary"
            disabled={busy || isMatriculeTaken}
            onClick={() => void handleSubmit()}
          >
            {t('common.save')}
          </Button>
        )
      ) : (
        step === LAST_STEP && (
          <Button
            icon={Icons.addWorker}
            variant="primary"
            disabled={busy || isMatriculeTaken}
            onClick={() => void handleSubmit()}
          >
            {t('personnel.createWorker')}
          </Button>
        )
      )}
    </>
  );
  const body = (
    <>
      <div className="mb-3 grid grid-cols-6 gap-1 border-b border-desk pb-2">
        {STEP_KEYS.map((k, i) => {
          const active = i === step;
          const done = i < step;
          const bad = touched.has(i) && !!firstError(i);
          return (
            <button
              key={k}
              type="button"
              disabled={busy}
              onClick={() => goTo(i)}
              className={`min-w-0 rounded-sm border px-1.5 py-1.5 text-center text-[12px] font-semibold leading-tight transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-navy'
                  : bad
                    ? 'border-red-300 bg-red-50 text-red-700'
                    : done
                      ? 'border-emerald-700/30 bg-emerald-50 text-emerald-800'
                      : 'border-desk bg-desk-chrome text-ink-muted'
              }`}
            >
              <span className="block truncate">
                {i + 1}. {t(STEP_LABEL_KEY[k])}
              </span>
              {OPTIONAL_STEP[k] ? (
                <span className="block truncate text-[11px] font-normal opacity-75">
                  ({t('personnel.createOptional')})
                </span>
              ) : (
                <span className="block text-[11px] font-normal opacity-0">.</span>
              )}
            </button>
          );
        })}
      </div>

      {OPTIONAL_STEP[stepKey] && (
        <p className="mb-2 text-[12px] text-ink-muted">{t('personnel.createOptionalHint')}</p>
      )}

      {stepKey === 'identity' && (
        <div className="flex flex-col gap-2">
          <StepSection>
            <TextField
              label={t('personnel.matricule')}
              required
              value={form.matricule}
              inputMode="numeric"
              error={fieldError(0, 'matricule')}
              onChange={(e) => patch({ matricule: e.target.value.replace(/\D/g, '') })}
              dir="ltr"
            />
            <Select
              label={t('personnel.gender')}
              value={form.gender}
              onChange={(e) => patch({ gender: e.target.value })}
            >
              <option value="">—</option>
              <option value="M">{t('personnel.genderMale')}</option>
              <option value="F">{t('personnel.genderFemale')}</option>
            </Select>
            <TextField
              label={t('personnel.lastNameAr')}
              required
              value={form.lastAr}
              error={fieldError(0, 'lastAr')}
              onChange={(e) => patch({ lastAr: e.target.value })}
            />
            <TextField
              label={t('personnel.firstNameAr')}
              required
              value={form.firstAr}
              error={fieldError(0, 'firstAr')}
              onChange={(e) => patch({ firstAr: e.target.value })}
            />
            <TextField
              label={t('personnel.lastNameFr')}
              value={form.lastFr}
              onChange={(e) => patch({ lastFr: e.target.value })}
              dir="ltr"
            />
            <TextField
              label={t('personnel.firstNameFr')}
              value={form.firstFr}
              onChange={(e) => patch({ firstFr: e.target.value })}
              dir="ltr"
            />
            <TextField
              label={t('personnel.createBirthDate')}
              type="date"
              max={todayIso()}
              value={form.birthDate}
              error={fieldError(0, 'birthDate')}
              onChange={(e) => patch({ birthDate: e.target.value })}
            />
            <TextField
              label={t('personnel.createBirthPlace')}
              value={form.birthPlace}
              onChange={(e) => patch({ birthPlace: e.target.value })}
            />
            <TextField
              label={t('personnel.fatherName')}
              value={form.fatherName}
              onChange={(e) => patch({ fatherName: e.target.value })}
            />
            <TextField
              label={t('personnel.motherName')}
              value={form.motherName}
              onChange={(e) => patch({ motherName: e.target.value })}
            />
            <TextField
              label={t('personnel.fvChahid')}
              value={form.fvChahid}
              onChange={(e) => patch({ fvChahid: e.target.value })}
            />
          </StepSection>
        </div>
      )}

      {stepKey === 'status' && (
        <div className="flex flex-col gap-2">
          <StepSection title={t('personnel.sectionStatus')}>
            <Select
              label={t('personnel.employmentType')}
              value={form.empType}
              onChange={(e) => patch({ empType: e.target.value })}
            >
              <option value="titulaire">{t('personnel.typeTitulaire')}</option>
              <option value="contractuel">{t('personnel.typeContractuel')}</option>
            </Select>
            <Select
              label={t('personnel.filiere')}
              value={form.filiere}
              onChange={(e) => patch({ filiere: e.target.value })}
            >
              <option value="">—</option>
              <option value="administratif">{t('personnel.filiereAdmin')}</option>
              <option value="technique">{t('personnel.filiereTech')}</option>
              <option value="contractuel">{t('personnel.filiereCont')}</option>
            </Select>
            <Select
              label={t('personnel.service')}
              value={form.serviceId}
              onChange={(e) => patch({ serviceId: e.target.value })}
            >
              <option value="">—</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {pickArFr(lang, s.name_ar, s.name_fr)}
                </option>
              ))}
            </Select>
            <TextField
              label={t('personnel.hireDate')}
              type="date"
              max={todayIso()}
              value={form.hireDate}
              error={fieldError(1, 'hireDate')}
              onChange={(e) => patch({ hireDate: e.target.value })}
            />
            <TextField
              label={t('personnel.nominationDate')}
              type="date"
              value={form.nominationDate}
              error={fieldError(1, 'nominationDate')}
              onChange={(e) => patch({ nominationDate: e.target.value })}
            />
            <TextField
              label={t('personnel.regieDa')}
              type="number"
              min={0}
              step="0.01"
              value={form.regieDa}
              onChange={(e) => patch({ regieDa: e.target.value })}
            />
            <div className="flex items-end pb-1 sm:col-span-2">
              <Checkbox
                label={t('personnel.isHandicapped')}
                checked={form.handicapped}
                onChange={(e) => patch({ handicapped: e.target.checked })}
              />
            </div>
            {isEdit && (
              <>
                <Select
                  label={t('personnel.careerState')}
                  value={form.careerState || 'employé'}
                  onChange={(e) =>
                    patch({
                      careerState: e.target.value,
                      separationDate: e.target.value === 'employé' ? '' : form.separationDate,
                      exitCode: e.target.value === 'employé' ? '' : form.exitCode,
                    })
                  }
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
                  disabled={(form.careerState || 'employé') === 'employé'}
                  value={form.separationDate}
                  error={fieldError(1, 'separationDate')}
                  onChange={(e) => patch({ separationDate: e.target.value })}
                />
                <Select
                  label={t('personnel.exitCode')}
                  disabled={(form.careerState || 'employé') === 'employé'}
                  value={form.exitCode}
                  onChange={(e) => patch({ exitCode: e.target.value })}
                >
                  <option value="">—</option>
                  <option value="Retraite">{t('personnel.exitRetraite')}</option>
                  <option value="Demission">{t('personnel.exitDemission')}</option>
                  <option value="Mort">{t('personnel.exitMort')}</option>
                  <option value="Revocation">{t('personnel.exitRevocation')}</option>
                </Select>
                <p className="sm:col-span-2 text-[12px] text-ink-muted">{t('personnel.careerStateHint')}</p>
              </>
            )}
          </StepSection>
          <StepSection title={t('personnel.sectionContact')}>
            <TextField
              label={t('personnel.phone')}
              type="tel"
              inputMode="tel"
              value={form.phone}
              error={fieldError(1, 'phone')}
              onChange={(e) => patch({ phone: e.target.value })}
              dir="ltr"
            />
            <TextField
              label={t('personnel.address')}
              value={form.address}
              onChange={(e) => patch({ address: e.target.value })}
            />
          </StepSection>
        </div>
      )}

      {stepKey === 'career' && (
        <div className="flex flex-col gap-2">
          <StepSection>
            <SearchableSelect
              label={t('personnel.careerGrade')}
              className="sm:col-span-2"
              value={form.gradeId}
              searchPlaceholder={lang === 'fr' ? 'Rechercher un grade…' : 'بحث عن الرتبة…'}
              options={grades.list.map((g) => ({
                value: g.id,
                label: pickArFr(lang, g.name_ar, g.name_fr),
                searchText: `${g.name_ar} ${g.name_fr ?? ''}`,
              }))}
              onChange={(v) => patch({ gradeId: v })}
            />
            <Select
              label={t('personnel.careerCategory')}
              required
              value={form.categoryNo ?? ''}
              error={fieldError(CAREER_STEP, 'categoryNo')}
              onChange={(e) =>
                patch({ categoryNo: e.target.value === '' ? null : Number(e.target.value) })
              }
            >
              <option value="">—</option>
              {scales.map((sc) => (
                <option key={sc.category_no} value={sc.category_no}>
                  {t('personnel.careerCategoryOption', { n: sc.category_no, pi: sc.base_index })}
                </option>
              ))}
            </Select>
            <Select
              label={t('personnel.careerEchelon')}
              required
              value={form.echelon ?? ''}
              error={fieldError(CAREER_STEP, 'echelon')}
              onChange={(e) =>
                patch({ echelon: e.target.value === '' ? null : Number(e.target.value) })
              }
            >
              <option value="">—</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
              <option value={CONTRACT_ECHELON}>{t('personnel.careerEchelonContract')}</option>
            </Select>
            {isContract && (
              <>
                <TextField
                  label={t('personnel.careerContractYears')}
                  type="number"
                  min={0}
                  step={1}
                  value={form.contractYears}
                  onChange={(e) => patch({ contractYears: e.target.value })}
                />
                <p className="self-end pb-1 text-[12px] text-ink-muted">
                  {t('personnel.createContractYearsHint')}
                </p>
              </>
            )}
            <SearchableSelect
              label={t('personnel.careerPoste')}
              value={form.posteId}
              placeholder={t('personnel.careerPosteNone')}
              searchPlaceholder={lang === 'fr' ? 'Rechercher un poste…' : 'بحث عن المنصب…'}
              options={[
                { value: '', label: t('personnel.careerPosteNone') },
                ...postes.map((p) => ({
                  value: p.id,
                  label: `${p.name_ar} (${p.points}${
                    p.scale_code === 'ancienne' ? ` — ${t('personnel.careerPosteScaleAncienne')}` : ''
                  })`,
                  searchText: `${p.name_ar} ${p.points}`,
                })),
              ]}
              onChange={(v) => patch({ posteId: v })}
            />
            <TextField
              label={t('personnel.careerSection')}
              value={form.section}
              onChange={(e) => patch({ section: e.target.value })}
            />
            <TextField
              label={t('personnel.careerFrom')}
              type="date"
              required
              value={form.effectiveFrom}
              error={fieldError(CAREER_STEP, 'effectiveFrom')}
              onChange={(e) => patch({ effectiveFrom: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <TextField
                label={t('personnel.careerBaseIndex')}
                readOnly
                disabled
                value={baseIndex ?? ''}
              />
              <TextField
                label={t('personnel.careerEchelonIndex')}
                readOnly
                disabled
                value={echelonIndex ?? ''}
              />
            </div>
          </StepSection>
        </div>
      )}

      {stepKey === 'spouse' && (
        <div className="flex flex-col gap-2">
          <StepSection>
            <Select
              label={t('personnel.maritalStatus')}
              value={form.marital}
              onChange={(e) => {
                const v = e.target.value;
                patch({
                  marital: v,
                  spouseUnemployed: isMarriedForAllowances(v) ? form.spouseUnemployed : false,
                });
              }}
            >
              <option value="أعزب">{t('personnel.maritalSingle')}</option>
              <option value="متزوج">{t('personnel.maritalMarried')}</option>
              <option value="مطلق">{t('personnel.maritalDivorced')}</option>
              <option value="أرمل">{t('personnel.maritalWidowed')}</option>
            </Select>
            <div className="flex items-end pb-1">
              <Checkbox
                label={t('personnel.spouseUnemployed')}
                disabled={!married}
                checked={married && form.spouseUnemployed}
                onChange={(e) => patch({ spouseUnemployed: e.target.checked })}
              />
            </div>
          </StepSection>
          {married ? (
            <StepSection title={t('personnel.sectionSpouse')}>
              <p className="sm:col-span-2 text-[12px] text-ink-muted">{t('personnel.createSpouseHint')}</p>
              {form.spouse ? (
                <>
                  <TextField
                    label={t('personnel.depName')}
                    required
                    value={form.spouse.full_name}
                    error={fieldError(3, 'spouseName')}
                    onChange={(e) => patch({ spouse: { ...form.spouse!, full_name: e.target.value } })}
                  />
                  <TextField
                    label={t('personnel.depBirth')}
                    type="date"
                    max={todayIso()}
                    value={form.spouse.birth_date}
                    error={fieldError(3, 'spouseBirth')}
                    onChange={(e) => patch({ spouse: { ...form.spouse!, birth_date: e.target.value } })}
                  />
                  <Select
                    label={t('personnel.depGender')}
                    value={form.spouse.gender}
                    onChange={(e) => patch({ spouse: { ...form.spouse!, gender: e.target.value } })}
                  >
                    <option value="">—</option>
                    <option value="M">{t('personnel.genderMale')}</option>
                    <option value="F">{t('personnel.genderFemale')}</option>
                  </Select>
                  <div className="flex items-end justify-end">
                    <Button icon={Icons.delete} variant="danger" onClick={() => patch({ spouse: null })}>
                      {t('common.delete')}
                    </Button>
                  </div>
                </>
              ) : (
                <div className="sm:col-span-2">
                  <Button
                    icon={Icons.add}
                    variant="secondary"
                    onClick={() =>
                      patch({
                        spouse: newDep(form.gender === 'M' ? 'F' : form.gender === 'F' ? 'M' : ''),
                      })
                    }
                  >
                    {t('personnel.createAddSpouse')}
                  </Button>
                </div>
              )}
            </StepSection>
          ) : (
            <p className="text-[12px] text-ink-muted">{t('personnel.spouseOnlyIfMarried')}</p>
          )}
        </div>
      )}

      {stepKey === 'children' && (
        <div className="flex flex-col gap-3">
          {form.children.length > 0 && (
            <div className="rounded-sm border border-emerald-700/30 bg-emerald-50 px-3 py-2 text-[13px] font-semibold text-emerald-900">
              {t('personnel.createAfComputed', { af: childCounts.af, over10: childCounts.over10 })}
            </div>
          )}

          {form.children.length === 0 ? (
            <>
              <div className="rounded-sm border border-navy/30 bg-navy/[0.04] p-3">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-bold text-navy">
                    {t('personnel.createChildrenDetailedTitle')}
                  </span>
                  <span className="rounded-sm bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    {t('personnel.createChildrenRecommended')}
                  </span>
                </div>
                <p className="mb-2.5 text-[12px] text-ink-secondary">
                  {t('personnel.createChildrenDetailedHint')}
                </p>
                <Button
                  icon={Icons.add}
                  variant="primary"
                  onClick={() => patch({ children: [...form.children, newDep()] })}
                >
                  {t('personnel.addChild')}
                </Button>
              </div>

              <div className="flex items-center gap-2 text-[11px] font-bold text-admin-400">
                <span className="h-px flex-1 bg-desk" />
                <span>{t('personnel.createChildrenOr')}</span>
                <span className="h-px flex-1 bg-desk" />
              </div>

              <div className="rounded-sm border border-desk bg-desk-chrome/60 p-3">
                <div className="mb-1 text-[12.5px] font-semibold text-ink">
                  {t('personnel.createManualCounts')}
                </div>
                <p className="mb-2 text-[12px] text-ink-muted">
                  {t('personnel.createManualCountsHint')}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <TextField
                    label={t('personnel.childrenCount')}
                    type="number"
                    min={0}
                    value={form.manualChildren}
                    onChange={(e) => {
                      const total = nonNegInt(e.target.value);
                      const over = Math.min(nonNegInt(form.manualOver10), total);
                      patch({ manualChildren: e.target.value, manualOver10: String(over) });
                    }}
                  />
                  <TextField
                    label={t('personnel.childrenOver10')}
                    type="number"
                    min={0}
                    max={nonNegInt(form.manualChildren)}
                    value={form.manualOver10}
                    onChange={(e) => {
                      const total = nonNegInt(form.manualChildren);
                      const over = Math.min(nonNegInt(e.target.value), total);
                      patch({ manualOver10: e.target.value === '' ? '' : String(over) });
                    }}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <p className="text-[12px] text-ink-muted">
                {t('personnel.createChildrenDetailedHint')}
              </p>
              {form.children.map((c, idx) => (
                <StepSection key={c.key} title={`${t('personnel.sectionChildren')} ${idx + 1}`}>
                  <TextField
                    label={t('personnel.depName')}
                    required
                    value={c.full_name}
                    error={fieldError(4, `name:${c.key}`)}
                    onChange={(e) => patchChild(c.key, { full_name: e.target.value })}
                  />
                  <TextField
                    label={t('personnel.depBirth')}
                    type="date"
                    required
                    max={todayIso()}
                    value={c.birth_date}
                    error={fieldError(4, `birth:${c.key}`)}
                    onChange={(e) => patchChild(c.key, { birth_date: e.target.value })}
                  />
                  <Select
                    label={t('personnel.depGender')}
                    value={c.gender}
                    onChange={(e) => patchChild(c.key, { gender: e.target.value })}
                  >
                    <option value="">—</option>
                    <option value="M">{t('personnel.genderMale')}</option>
                    <option value="F">{t('personnel.genderFemale')}</option>
                  </Select>
                  <div className="flex flex-wrap items-end gap-x-4 gap-y-1 pb-1">
                    <Checkbox
                      label={t('personnel.depInSchool')}
                      checked={c.in_school}
                      onChange={(e) => patchChild(c.key, { in_school: e.target.checked })}
                    />
                    {!isMaleDependentGender(c.gender) && (
                      <Checkbox
                        label={t('personnel.depExcludeAf')}
                        checked={c.is_excluded_af}
                        onChange={(e) => patchChild(c.key, { is_excluded_af: e.target.checked })}
                      />
                    )}
                  </div>
                  <div className="flex justify-end sm:col-span-2">
                    <Button
                      icon={Icons.delete}
                      variant="danger"
                      onClick={() =>
                        patch({ children: form.children.filter((x) => x.key !== c.key) })
                      }
                    >
                      {t('common.delete')}
                    </Button>
                  </div>
                </StepSection>
              ))}
              <div>
                <Button
                  icon={Icons.add}
                  variant="primary"
                  onClick={() => patch({ children: [...form.children, newDep()] })}
                >
                  {t('personnel.addChild')}
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {stepKey === 'payment' && (
        <div className="flex flex-col gap-2">
          <StepSection title={t('personnel.sectionPayment')}>
            <Select
              label={t('personnel.paymentBank')}
              value={form.bankId}
              onChange={(e) => patch({ bankId: e.target.value })}
            >
              <option value="">{t('personnel.paymentBankNone')}</option>
              {banks.map((b) => (
                <option key={b.id} value={b.id}>
                  {bankLabel(b)}
                </option>
              ))}
            </Select>
            <TextField
              label={t('personnel.bankAccount')}
              inputMode="numeric"
              autoComplete="off"
              placeholder={t('personnel.bankAccountPlaceholder')}
              value={form.account}
              onChange={(e) => patch({ account: e.target.value })}
              dir="ltr"
            />
            {selectedBank?.pm_code ? (
              <p className="sm:col-span-2 text-[12px] text-ink-muted">
                {t('personnel.paymentChannel')}: {selectedBank.pm_code}
                {pickArFr(lang, selectedBank.pm_name_ar, selectedBank.pm_name_fr)
                  ? ` — ${pickArFr(lang, selectedBank.pm_name_ar, selectedBank.pm_name_fr)}`
                  : ''}
              </p>
            ) : (
              <p className="sm:col-span-2 text-[12px] text-amber-700">{t('personnel.createNoPaymentWarn')}</p>
            )}
          </StepSection>
          <StepSection title={t('personnel.sectionDatesSocial')}>
            <TextField
              label={t('personnel.nin')}
              value={form.nin}
              onChange={(e) => patch({ nin: e.target.value })}
              dir="ltr"
            />
            <TextField
              label={t('personnel.cnas')}
              value={form.cnas}
              onChange={(e) => patch({ cnas: e.target.value })}
              dir="ltr"
            />
            <TextField
              label={t('personnel.mutuelleNumber')}
              value={form.mutuelleNumber}
              onChange={(e) => patch({ mutuelleNumber: e.target.value })}
            />
            <TextField
              label={t('personnel.mutuelleCode')}
              value={form.mutuelleCode}
              onChange={(e) => patch({ mutuelleCode: e.target.value })}
            />
          </StepSection>
          <StepSection title={t('personnel.createAdminCodes')}>
            <TextField
              label={t('personnel.budgetCode')}
              value={form.budgetCode}
              onChange={(e) => patch({ budgetCode: e.target.value })}
            />
            <TextField
              label={t('personnel.fonctionCode')}
              value={form.fonctionCode}
              onChange={(e) => patch({ fonctionCode: e.target.value })}
            />
            <TextField
              label={t('personnel.catSecOrigine')}
              value={form.catSecOrigine}
              onChange={(e) => patch({ catSecOrigine: e.target.value })}
            />
            <TextField
              label={t('personnel.alnOcFln')}
              value={form.alnOcFln}
              onChange={(e) => patch({ alnOcFln: e.target.value })}
            />
          </StepSection>
          <div className="rounded-sm border border-desk bg-desk-chrome px-2.5 py-1.5 text-[12px] text-ink-secondary">
            <strong>{t('personnel.createSummary')}: </strong>
            {matTrim} — {form.lastAr} {form.firstAr}
            {form.categoryNo != null ? ` · ${t('personnel.careerCategory')} ${form.categoryNo}` : ''}
            {form.echelon != null ? ` / ${form.echelon}` : ''}
            {' · '}
            {t('personnel.createAfComputed', { af: childCounts.af, over10: childCounts.over10 })}
          </div>
        </div>
      )}

      {error ? (
        <div className="mt-2.5">
          <StatusMsg tone="error">{error}</StatusMsg>
        </div>
      ) : null}
    </>
  );

  if (embedded) {
    if (!open) return null;
    return (
      <div className="flex h-full min-h-0 flex-col bg-desk">
        <div className="flex items-center justify-between gap-2 border-b border-desk bg-desk-header px-3 py-2">
          <h2 className="truncate text-sm font-semibold text-navy">{title}</h2>
          <Button variant="ghost" icon={Icons.cancel} onClick={onClose} aria-label={t('common.close')} />
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-3 py-3 text-xs text-ink">
          <fieldset disabled={readOnly || busy} className="min-w-0">
            {body}
          </fieldset>
        </div>
        <div className="flex justify-end gap-1.5 border-t border-desk bg-desk-chrome px-3 py-2">{footer}</div>
      </div>
    );
  }

  return (
    <Dialog open={open} lg title={title} onClose={onClose} footer={footer}>
      <fieldset disabled={readOnly || busy} className="min-w-0">
        {body}
      </fieldset>
    </Dialog>
  );
}
