import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { echelonPointsFromScale, isMarriedForAllowances } from '@paie/shared';
import {
  Button,
  Checkbox,
  Dialog,
  Icons,
  Select,
  StatusMsg,
  TextField,
} from '../../components/ui';
import { queryAll, runSql } from '../../db/client';
import { scheduleAfterMutation } from '../sync';
import { encodeFieldValueIfChanged } from '../../crypto/fieldCrypto';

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

interface ScaleOption {
  category_no: number;
  base_index: number;
  e1: number;
  e2: number;
  e3: number;
  e4: number;
  e5: number;
  e6: number;
  e7: number;
  e8: number;
  e9: number;
  e10: number;
  e11: number;
  e12: number;
}

export interface WorkerCreateStepperDialogProps {
  open: boolean;
  existingMatricules: readonly string[];
  onClose: () => void;
  onCreated: (workerId: string) => void;
}

const STEPS = [1, 2, 3] as const;
type StepNo = (typeof STEPS)[number];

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

export function WorkerCreateStepperDialog({
  open,
  existingMatricules,
  onClose,
  onCreated,
}: WorkerCreateStepperDialogProps) {
  const { t, i18n } = useTranslation();
  const fr = i18n.language === 'fr';

  const [step, setStep] = useState<StepNo>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Identity
  const [matricule, setMatricule] = useState('');
  const [lastAr, setLastAr] = useState('');
  const [firstAr, setFirstAr] = useState('');
  const [lastFr, setLastFr] = useState('');
  const [firstFr, setFirstFr] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [empType, setEmpType] = useState('titulaire');

  // Step 2: Career
  const [serviceId, setServiceId] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [categoryNo, setCategoryNo] = useState<number>(11);
  const [echelon, setEchelon] = useState<number>(0);
  const [posteId, setPosteId] = useState('');
  const [filiere, setFiliere] = useState<'administratif' | 'technique'>('administratif');

  // Step 3: Family & Payment
  const [maritalStatus, setMaritalStatus] = useState('C');
  const [spouseWorks, setSpouseWorks] = useState(false);
  const [childrenCount, setChildrenCount] = useState(0);
  const [childrenOver10, setChildrenOver10] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('CCP');
  const [accountNumber, setAccountNumber] = useState('');

  // Reference lists
  const [services, setServices] = useState<RefOption[]>([]);
  const [grades, setGrades] = useState<RefOption[]>([]);
  const [postes, setPostes] = useState<PosteOption[]>([]);
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [scales, setScales] = useState<ScaleOption[]>([]);
  const [allMatricules, setAllMatricules] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setError(null);
    setBusy(false);
    setMatricule(suggestNextMatricule(existingMatricules));
    setLastAr('');
    setFirstAr('');
    setLastFr('');
    setFirstFr('');
    setBirthDate('');
    setEmpType('titulaire');
    setServiceId('');
    setGradeId('');
    setCategoryNo(11);
    setEchelon(0);
    setPosteId('');
    setFiliere('administratif');
    setMaritalStatus('C');
    setSpouseWorks(false);
    setChildrenCount(0);
    setChildrenOver10(0);
    setPaymentMethod('CCP');
    setAccountNumber('');

    void (async () => {
      try {
        const [svcs, grds, psts, bnks, scls, mats] = await Promise.all([
          queryAll<RefOption>(
            `SELECT id, name_ar, name_fr FROM ref_service WHERE is_deleted=0 ORDER BY name_ar, name_fr`,
          ),
          queryAll<RefOption>(
            `SELECT id, name_ar, name_fr FROM ref_grade WHERE is_deleted=0 ORDER BY name_ar`,
          ),
          queryAll<PosteOption>(
            `SELECT id, name_ar, points, scale_code FROM ref_poste_superieur WHERE is_deleted=0 ORDER BY points DESC, scale_code DESC, name_ar`,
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
            `SELECT matricule FROM employees WHERE is_deleted=0 AND matricule IS NOT NULL`,
          ),
        ]);
        const dbMats = mats.map((m) => (m.matricule ?? '').trim()).filter(Boolean);
        setAllMatricules(dbMats);
        setMatricule(suggestNextMatricule(dbMats.length > 0 ? dbMats : existingMatricules));
        setServices(svcs);
        setGrades(grds);
        setPostes(psts);
        setBanks(bnks);
        setScales(scls);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, [open]);

  const effectiveMatricules = allMatricules.length > 0 ? allMatricules : existingMatricules;
  const isMatriculeTaken =
    matricule.trim().length > 0 &&
    effectiveMatricules.some(
      (m) => m.trim().toLowerCase() === matricule.trim().toLowerCase(),
    );

  function validateStep1(): boolean {
    const mat = matricule.trim();
    const last = lastAr.trim();
    const first = firstAr.trim();
    if (!mat || !last || !first) {
      setError(t('personnel.createValidation'));
      return false;
    }
    if (isMatriculeTaken) {
      setError(t('personnel.createMatriculeExists'));
      return false;
    }
    setError(null);
    return true;
  }

  function handleNext() {
    if (step === 1 && !validateStep1()) return;
    setError(null);
    if (step === 1) setStep(2);
    else if (step === 2) setStep(3);
  }

  function handleBack() {
    setError(null);
    if (step === 3) setStep(2);
    else if (step === 2) setStep(1);
  }

  async function handleSubmit() {
    if (!validateStep1()) {
      setStep(1);
      return;
    }
    setBusy(true);
    setError(null);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const married = isMarriedForAllowances(maritalStatus);
    const safeChildren = Math.max(0, Math.floor(childrenCount));
    const safeOver10 = Math.min(safeChildren, Math.max(0, Math.floor(childrenOver10)));
    try {
      await runSql(
        `INSERT INTO employees (
          id, matricule, last_name_ar, first_name_ar, last_name_fr, first_name_fr,
          birth_date, employment_type, service_id, filiere,
          marital_status, spouse_works, children_count, children_over_10,
          status_code, career_state, created_at, updated_at, is_deleted, is_synced
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '1', 'employé', ?, ?, 0, 0)`,
        [
          id,
          matricule.trim(),
          lastAr.trim(),
          firstAr.trim(),
          lastFr.trim() || null,
          firstFr.trim() || null,
          birthDate.trim() || null,
          empType || 'titulaire',
          serviceId || null,
          filiere,
          maritalStatus,
          married && spouseWorks ? 1 : 0,
          safeChildren,
          safeOver10,
          now,
          now,
        ],
      );
      scheduleAfterMutation('employees', id);

      const scale = scales.find((s) => s.category_no === categoryNo);
      const baseIndex = scale?.base_index ?? 0;
      const echelonIndex = scale ? (echelonPointsFromScale(scale, echelon) ?? 0) : 0;
      const poste = postes.find((p) => p.id === posteId);
      const careerId = crypto.randomUUID();
      await runSql(
        `INSERT INTO employee_career (
          id, employee_id, grade_id, poste_superieur_id, category_no, echelon,
          base_index, echelon_index, poste_points, is_current,
          created_at, updated_at, is_deleted, is_synced
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 0, 0)`,
        [
          careerId,
          id,
          gradeId || null,
          posteId || null,
          categoryNo,
          echelon,
          baseIndex,
          echelonIndex,
          poste ? poste.points : null,
          now,
          now,
        ],
      );
      scheduleAfterMutation('employee_career', careerId);

      const bank = banks.find((b) => b.code.toUpperCase() === paymentMethod.toUpperCase());
      const accTrim = accountNumber.trim();
      const bankAccId = crypto.randomUUID();
      const encAcc = accTrim ? await encodeFieldValueIfChanged(accTrim, null) : null;
      await runSql(
        `INSERT INTO employee_bank_accounts (
          id, employee_id, bank_id, payment_method_code, account_number_enc,
          is_primary, created_at, updated_at, is_deleted, is_synced
        ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, 0, 0)`,
        [
          bankAccId,
          id,
          bank?.id ?? null,
          paymentMethod || 'CCP',
          encAcc,
          now,
          now,
        ],
      );
      scheduleAfterMutation('employee_bank_accounts', bankAccId);

      onCreated(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const stepLabels: Record<StepNo, string> = {
    1: fr ? '1. Identité' : '1. الهوية',
    2: fr ? '2. Carrière' : '2. المسار المهني',
    3: fr ? '3. Famille & Paiement' : '3. العائلة والدفع',
  };

  const selectedScale = scales.find((s) => s.category_no === categoryNo);
  const previewBase = selectedScale?.base_index ?? 0;
  const previewEch = selectedScale ? (echelonPointsFromScale(selectedScale, echelon) ?? 0) : 0;

  return (
    <Dialog
      open={open}
      title={t('personnel.newWorker')}
      onClose={onClose}
      footer={
        <>
          <Button icon={Icons.cancel} variant="secondary" disabled={busy} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          {step > 1 && (
            <Button icon={Icons.back} variant="secondary" disabled={busy} onClick={handleBack}>
              {fr ? 'Précédent' : 'السابق'}
            </Button>
          )}
          {step < 3 ? (
            <Button variant="primary" disabled={busy || (step === 1 && isMatriculeTaken)} onClick={handleNext}>
              {fr ? 'Suivant' : 'التالي'}
            </Button>
          ) : (
            <Button
              icon={Icons.addWorker}
              variant="primary"
              disabled={busy || isMatriculeTaken}
              onClick={() => void handleSubmit()}
            >
              {t('personnel.createWorker')}
            </Button>
          )}
        </>
      }
    >
      <div className="mb-3 flex items-center gap-1.5 border-b border-desk pb-2">
        {STEPS.map((s) => {
          const active = s === step;
          const done = s < step;
          return (
            <button
              key={s}
              type="button"
              onClick={() => {
                if (s < step) setStep(s);
                else if (s > step && validateStep1()) setStep(s);
              }}
              className={`flex-1 rounded-sm border px-2 py-1 text-center text-[12px] font-semibold transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-navy'
                  : done
                    ? 'border-emerald-700/30 bg-emerald-50 text-emerald-800'
                    : 'border-desk bg-desk-chrome text-ink-muted'
              }`}
            >
              {stepLabels[s]}
            </button>
          );
        })}
      </div>

      {step === 1 && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          <TextField
            label={t('personnel.matricule')}
            value={matricule}
            inputMode="numeric"
            error={isMatriculeTaken ? t('personnel.createMatriculeExists') : null}
            onChange={(e) => {
              setMatricule(e.target.value.replace(/\D/g, ''));
              setError(null);
            }}
            dir="ltr"
          />
          <Select
            label={t('personnel.employmentType')}
            value={empType}
            onChange={(e) => setEmpType(e.target.value)}
          >
            <option value="titulaire">{t('personnel.typeTitulaire')}</option>
            <option value="contractuel">{t('personnel.typeContractuel')}</option>
          </Select>
          <TextField
            label={t('personnel.lastNameAr')}
            value={lastAr}
            onChange={(e) => {
              setLastAr(e.target.value);
              setError(null);
            }}
          />
          <TextField
            label={t('personnel.firstNameAr')}
            value={firstAr}
            onChange={(e) => {
              setFirstAr(e.target.value);
              setError(null);
            }}
          />
          <TextField
            label={t('personnel.lastNameFr')}
            value={lastFr}
            onChange={(e) => setLastFr(e.target.value)}
            dir="ltr"
          />
          <TextField
            label={t('personnel.firstNameFr')}
            value={firstFr}
            onChange={(e) => setFirstFr(e.target.value)}
            dir="ltr"
          />
          <TextField
            label={fr ? 'Date de naissance' : 'تاريخ الميلاد'}
            type="date"
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
          />
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Select
            label={t('personnel.service')}
            value={serviceId}
            onChange={(e) => setServiceId(e.target.value)}
          >
            <option value="">—</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {fr ? s.name_fr || s.name_ar : s.name_ar}
              </option>
            ))}
          </Select>
          <Select
            label={fr ? 'Grade' : 'الرتبة'}
            value={gradeId}
            onChange={(e) => setGradeId(e.target.value)}
          >
            <option value="">—</option>
            {grades.map((g) => (
              <option key={g.id} value={g.id}>
                {fr ? g.name_fr || g.name_ar : g.name_ar}
              </option>
            ))}
          </Select>
          <Select
            label={fr ? 'Catégorie' : 'الصنف'}
            value={String(categoryNo)}
            onChange={(e) => setCategoryNo(Number(e.target.value) || 1)}
          >
            {scales.map((sc) => (
              <option key={sc.category_no} value={String(sc.category_no)}>
                {sc.category_no} ({sc.base_index})
              </option>
            ))}
          </Select>
          <Select
            label={fr ? 'Échelon' : 'الدرجة'}
            value={String(echelon)}
            onChange={(e) => setEchelon(Number(e.target.value))}
          >
            {Array.from({ length: 13 }, (_, i) => i).map((n) => (
              <option key={n} value={String(n)}>
                {n}
              </option>
            ))}
          </Select>
          <Select
            label={fr ? 'Poste supérieur' : 'المنصب العالي'}
            value={posteId}
            onChange={(e) => setPosteId(e.target.value)}
          >
            <option value="">—</option>
            {postes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name_ar} ({p.points})
              </option>
            ))}
          </Select>
          <Select
            label={t('personnel.filiere')}
            value={filiere}
            onChange={(e) => setFiliere(e.target.value as 'administratif' | 'technique')}
          >
            <option value="administratif">{t('personnel.filiereAdmin')}</option>
            <option value="technique">{t('personnel.filiereTech')}</option>
          </Select>
          <div className="sm:col-span-2 rounded-sm border border-desk bg-desk-chrome px-2.5 py-1.5 text-[12px] text-ink-secondary">
            {fr
              ? `Indice de base : ${previewBase} · Indice échelon : ${previewEch}`
              : `الرقم الاستدلالي القاعدي: ${previewBase} · رقم الدرجة: ${previewEch}`}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Select
            label={t('personnel.maritalStatus')}
            value={maritalStatus}
            onChange={(e) => setMaritalStatus(e.target.value)}
          >
            <option value="C">{t('personnel.maritalSingle')}</option>
            <option value="M">{t('personnel.maritalMarried')}</option>
            <option value="D">{t('personnel.maritalDivorced')}</option>
            <option value="V">{t('personnel.maritalWidowed')}</option>
          </Select>
          <div className="flex items-end pb-1">
            <Checkbox
              checked={spouseWorks}
              disabled={!isMarriedForAllowances(maritalStatus)}
              onChange={(e) => setSpouseWorks(e.target.checked)}
              label={fr ? 'Conjoint travaille' : 'الزوج/الزوجة يعمل'}
            />
          </div>
          <TextField
            label={t('personnel.childrenCount')}
            type="number"
            value={String(childrenCount)}
            onChange={(e) => setChildrenCount(Math.max(0, Number(e.target.value) || 0))}
          />
          <TextField
            label={t('personnel.childrenOver10')}
            type="number"
            value={String(childrenOver10)}
            onChange={(e) => setChildrenOver10(Math.max(0, Number(e.target.value) || 0))}
          />
          <Select
            label={t('personnel.paymentBank')}
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
          >
            <option value="CCP">CCP</option>
            <option value="TRESOR">{fr ? 'Trésor' : 'الخزينة العمومية'}</option>
            {banks
              .filter((b) => !['CCP', 'TRESOR'].includes((b.pm_code || b.code).toUpperCase()))
              .map((b) => (
                <option key={b.id} value={b.code}>
                  {fr ? b.abr_fr || b.pm_name_fr || b.code : b.abr_ar || b.pm_name_ar || b.code}
                </option>
              ))}
          </Select>
          <TextField
            label={t('personnel.bankAccount')}
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            dir="ltr"
          />
        </div>
      )}

      {error ? (
        <div className="mt-2.5">
          <StatusMsg tone="error">{error}</StatusMsg>
        </div>
      ) : null}
    </Dialog>
  );
}
