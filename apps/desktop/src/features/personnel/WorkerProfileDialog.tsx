import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  contractPctFromIep,
  contractYearsFromIep,
  isContractEchelon,
  isWorkforceActive,
  normalizeMaritalStatus,
} from '@paie/shared';
import { Button, Dialog, Icons } from '../../components/ui';
import { queryAll } from '../../db/client';
import { toPlainFieldValue } from '../../crypto/fieldCrypto';
import { effectiveEmpType, empTypeLabel, filiereLabel, pickArFr } from '../../lib/labels';
import type { AttendanceDialogWorker } from './WorkerAttendanceDialog';
import { CAREER_POSTE_NAME_SQL } from './posteSuperieur';

interface FullEmployeeRow {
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
  status_code: string | null;
  filiere_code: string | null;
  career_state: string | null;
  separation_date: string | null;
  exit_code: string | null;
  phone: string | null;
  address: string | null;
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
  service_name_ar: string | null;
  service_name_fr: string | null;
  bank_code: string | null;
  bank_abr_ar: string | null;
  bank_abr_fr: string | null;
  pm_code: string | null;
  pm_name_ar: string | null;
  pm_name_fr: string | null;
}

interface ProfileCareerRow {
  id: string;
  grade_name_ar: string | null;
  grade_name_fr: string | null;
  poste_name_ar: string | null;
  section: string | null;
  category_no: number | null;
  echelon: number | null;
  base_index: number | null;
  echelon_index: number | null;
  poste_superieur_index: number | null;
  effective_from: string | null;
  effective_to: string | null;
}

interface ProfileDepRow {
  id: string;
  full_name: string | null;
  birth_date: string | null;
  gender: string | null;
  in_school: number | null;
  relation_type: string | null;
  is_unemployed: number | null;
}

function v(val: string | number | null | undefined): string {
  if (val == null) return '—';
  const s = String(val).trim();
  return s || '—';
}

function fmtDate(val: string | null | undefined): string {
  if (!val) return '—';
  return val.replace(/\//g, '-').slice(0, 10) || '—';
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-sm border border-desk bg-desk-raised p-2.5">
      <h3 className="mb-2 border-b border-desk pb-1 text-[14px] font-semibold text-navy">{title}</h3>
      {children}
    </section>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[12px] text-admin-500">{label}</span>
      <span className="text-[14px] font-medium text-ink">{value}</span>
    </div>
  );
}

export function WorkerProfileDialog({
  open,
  worker,
  onClose,
}: {
  open: boolean;
  worker: AttendanceDialogWorker | null;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [row, setRow] = useState<FullEmployeeRow | null>(null);
  const [bankAccount, setBankAccount] = useState<string>('—');
  const [careers, setCareers] = useState<ProfileCareerRow[]>([]);
  const [deps, setDeps] = useState<ProfileDepRow[]>([]);

  useEffect(() => {
    if (!open || !worker?.id) return;
    let cancelled = false;
    setRow(null);
    void (async () => {
      const [empRows, careerRows, depRows] = await Promise.all([
        queryAll<FullEmployeeRow>(
          `SELECT e.id, e.matricule, e.last_name_ar, e.first_name_ar, e.last_name_fr, e.first_name_fr,
                  e.gender, e.father_name, e.mother_name, e.f_v_chahid,
                  e.employment_type, e.status_code, e.filiere_code, e.career_state,
                  e.separation_date, e.exit_code, e.phone, e.address, e.bank_account_enc,
                  e.marital_status, e.spouse_unemployed, e.children_count, e.children_over_10,
                  e.hire_date, e.nomination_date, e.nin, e.cnas_number,
                  e.mutuelle_number, e.mutuelle_code, e.budget_code, e.fonction_code,
                  e.cat_sec_origine, e.aln_oc_fln,
                  s.name_ar AS service_name_ar, s.name_fr AS service_name_fr,
                  b.code AS bank_code, b.abr_ar AS bank_abr_ar, b.abr_fr AS bank_abr_fr,
                  pm.code AS pm_code, pm.name_ar AS pm_name_ar, pm.name_fr AS pm_name_fr
           FROM employees e
           LEFT JOIN ref_service s ON s.id = e.service_id AND s.is_deleted=0
           LEFT JOIN ref_bank b ON b.id = e.bank_id AND b.is_deleted=0
           LEFT JOIN ref_payment_method pm ON pm.id = e.payment_method_id AND pm.is_deleted=0
           WHERE e.id=? AND e.is_deleted=0`,
          [worker.id],
        ),
        queryAll<ProfileCareerRow>(
          `SELECT c.id, g.name_ar AS grade_name_ar, g.name_fr AS grade_name_fr,
                  ${CAREER_POSTE_NAME_SQL} AS poste_name_ar,
                  c.section, c.category_no, c.echelon, c.base_index, c.echelon_index,
                  c.poste_superieur_index, c.effective_from, c.effective_to
           FROM employee_career c
           LEFT JOIN ref_grade g ON g.id = c.grade_id AND g.is_deleted=0
           WHERE c.employee_id=? AND c.is_deleted=0
           ORDER BY c.effective_from DESC, c.created_at DESC`,
          [worker.id],
        ),
        queryAll<ProfileDepRow>(
          `SELECT id, full_name, birth_date, gender, in_school, relation_type, is_unemployed
           FROM employee_dependents
           WHERE employee_id=? AND is_deleted=0
           ORDER BY CASE relation_type WHEN 'spouse' THEN 0 ELSE 1 END, birth_date, full_name`,
          [worker.id],
        ),
      ]);
      const emp = empRows[0] ?? null;
      const plainAcct = emp ? await toPlainFieldValue(emp.bank_account_enc) : null;
      if (cancelled) return;
      setRow(emp);
      setBankAccount(plainAcct?.trim() || '—');
      setCareers(careerRows);
      setDeps(depRows);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, worker?.id]);

  const workerName = worker
    ? `${worker.last_name_ar ?? ''} ${worker.first_name_ar ?? ''} (${worker.matricule ?? ''})`.trim()
    : '';

  function genderLabel(g: string | null | undefined): string {
    if (g === 'M') return t('personnel.genderMale');
    if (g === 'F') return t('personnel.genderFemale');
    return '—';
  }

  function maritalLabel(m: string | null | undefined): string {
    const n = normalizeMaritalStatus(m);
    if (n === 'أعزب') return t('personnel.maritalSingle');
    if (n === 'متزوج') return t('personnel.maritalMarried');
    if (n === 'مطلق') return t('personnel.maritalDivorced');
    if (n === 'أرمل') return t('personnel.maritalWidowed');
    return '—';
  }

  function careerStateLabel(s: string | null | undefined): string {
    const st = s || 'employé';
    if (st === 'employé') return t('personnel.careerEmploye');
    if (st === 'retraité') return t('personnel.careerRetraite');
    if (st === 'transféré') return t('personnel.careerTransfere');
    if (st === 'mise_dispo') return t('personnel.careerMiseDispo');
    if (st === 'détaché') return t('personnel.careerDetache');
    if (st === 'démissioné') return t('personnel.careerDemissione');
    return st;
  }

  const bankLabel = row
    ? [row.bank_code, pickArFr(lang, row.bank_abr_ar, row.bank_abr_fr)]
        .filter((x) => x && x !== '—')
        .join(' — ') || '—'
    : '—';

  const channelLabel = row?.pm_code
    ? `${row.pm_code}${
        pickArFr(lang, row.pm_name_ar, row.pm_name_fr) !== '—'
          ? ` — ${pickArFr(lang, row.pm_name_ar, row.pm_name_fr)}`
          : ''
      }`
    : t('personnel.paymentChannelNone');

  return (
    <Dialog
      open={open && !!worker}
      wide
      title={`${t('personnel.viewFile')} — ${workerName}`}
      onClose={onClose}
      footer={
        <Button icon={Icons.cancel} variant="secondary" onClick={onClose}>
          {t('common.close')}
        </Button>
      }
    >
      {!row ? (
        <p className="text-ink-muted">{t('common.loading')}</p>
      ) : (
        <div className="max-h-[70vh] space-y-2.5 overflow-auto pe-1">
          <Section title={t('personnel.sectionPayImpact')}>
            {(() => {
              const cur = careers.find((c) => !c.effective_to) ?? careers[0] ?? null;
              const ps = cur?.poste_superieur_index ?? 0;
              return (
                <div className="grid gap-x-4 gap-y-2 sm:grid-cols-4">
                  <Field
                    label={t('personnel.careerGrade')}
                    value={cur ? pickArFr(lang, cur.grade_name_ar, cur.grade_name_fr) : '—'}
                  />
                  <Field
                    label={t('personnel.careerPoste')}
                    value={ps > 0 ? cur?.poste_name_ar || String(ps) : '—'}
                  />
                  <Field label={t('personnel.careerCategory')} value={v(cur?.category_no)} />
                  <Field
                    label={t('personnel.careerEchelon')}
                    value={
                      isContractEchelon(cur?.echelon)
                        ? t('personnel.careerEchelonContract')
                        : v(cur?.echelon)
                    }
                  />
                  <Field label={t('personnel.careerSection')} value={v(cur?.section)} />
                  <Field label={t('personnel.careerBaseIndex')} value={v(cur?.base_index)} />
                  {isContractEchelon(cur?.echelon) ? (
                    <Field
                      label={t('personnel.careerContractYears')}
                      value={`${contractYearsFromIep(cur?.echelon_index)} (${contractPctFromIep(
                        cur?.echelon_index,
                      ).toLocaleString(lang, { maximumFractionDigits: 2 })}%)`}
                    />
                  ) : (
                    <Field label={t('personnel.careerEchelonIndex')} value={v(cur?.echelon_index)} />
                  )}
                  <Field label={t('personnel.careerPsIndex')} value={ps > 0 ? String(ps) : '—'} />
                  <Field
                    label={t('personnel.careerTotalIndex')}
                    value={
                      cur
                        ? isContractEchelon(cur.echelon)
                          ? '—'
                          : String((cur.base_index ?? 0) + (cur.echelon_index ?? 0) + ps)
                        : '—'
                    }
                  />
                  <Field label={t('personnel.careerFrom')} value={fmtDate(cur?.effective_from)} />
                  <Field
                    label={t('personnel.employmentType')}
                    value={empTypeLabel(effectiveEmpType(row.employment_type, row.filiere_code), lang)}
                  />
                  <Field label={t('personnel.filiere')} value={filiereLabel(row.filiere_code, lang)} />
                  <Field
                    label={t('personnel.workforceFilter')}
                    value={isWorkforceActive(row.status_code) ? t('personnel.active') : t('personnel.archived')}
                  />
                  <Field label={t('personnel.paymentChannel')} value={channelLabel} />
                  <Field label={t('personnel.maritalStatus')} value={maritalLabel(row.marital_status)} />
                  <Field
                    label={t('personnel.spouseUnemployed')}
                    value={row.spouse_unemployed ? t('common.yes') : t('common.no')}
                  />
                  <Field label={t('personnel.childrenCount')} value={String(row.children_count ?? 0)} />
                  <Field label={t('personnel.childrenOver10')} value={String(row.children_over_10 ?? 0)} />
                </div>
              );
            })()}
          </Section>

          <Section title={t('personnel.tabCareer')}>
            {careers.length === 0 ? (
              <p className="text-xs text-admin-400">{t('personnel.noCareer')}</p>
            ) : (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-desk bg-desk-chrome text-start text-admin-500">
                    <th className="px-2 py-1 text-start">{t('personnel.careerGrade')}</th>
                    <th className="px-2 py-1 text-start">{t('personnel.careerPoste')}</th>
                    <th className="px-2 py-1 text-start">{t('personnel.careerCategory')}</th>
                    <th className="px-2 py-1 text-start">{t('personnel.careerEchelon')}</th>
                    <th className="px-2 py-1 text-start">{t('personnel.careerSection')}</th>
                    <th className="px-2 py-1 text-start">{t('personnel.careerTotalIndex')}</th>
                    <th className="px-2 py-1 text-start">{t('personnel.careerFrom')}</th>
                    <th className="px-2 py-1 text-start">{t('personnel.careerTo')}</th>
                  </tr>
                </thead>
                <tbody>
                  {careers.map((c) => {
                    const ps = c.poste_superieur_index ?? 0;
                    const isContract = isContractEchelon(c.echelon);
                    const total = isContract
                      ? '—'
                      : (c.base_index ?? 0) + (c.echelon_index ?? 0) + ps;
                    const echDisplay = isContract
                      ? `${contractYearsFromIep(c.echelon_index)} (${contractPctFromIep(
                          c.echelon_index,
                        ).toLocaleString(lang, { maximumFractionDigits: 2 })}%)`
                      : v(c.echelon);
                    return (
                      <tr key={c.id} className="border-b border-desk/60">
                        <td className="px-2 py-1 font-medium">
                          {pickArFr(lang, c.grade_name_ar, c.grade_name_fr)}
                        </td>
                        <td className="px-2 py-1">{ps > 0 ? c.poste_name_ar || ps : '—'}</td>
                        <td className="px-2 py-1 tabular-nums">{v(c.category_no)}</td>
                        <td className="px-2 py-1 tabular-nums">{echDisplay}</td>
                        <td className="px-2 py-1">{v(c.section)}</td>
                        <td className="px-2 py-1 font-semibold tabular-nums text-navy">{total}</td>
                        <td className="px-2 py-1 tabular-nums">{fmtDate(c.effective_from)}</td>
                        <td className="px-2 py-1 tabular-nums">{fmtDate(c.effective_to)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Section>

          <Section title={t('personnel.sectionNames')}>
            <div className="grid gap-x-4 gap-y-2 sm:grid-cols-3">
              <Field label={t('personnel.matricule')} value={v(row.matricule)} />
              <Field label={t('personnel.lastNameAr')} value={v(row.last_name_ar)} />
              <Field label={t('personnel.firstNameAr')} value={v(row.first_name_ar)} />
              <Field label={t('personnel.lastNameFr')} value={v(row.last_name_fr)} />
              <Field label={t('personnel.firstNameFr')} value={v(row.first_name_fr)} />
              <Field label={t('personnel.gender')} value={genderLabel(row.gender)} />
              <Field label={t('personnel.fatherName')} value={v(row.father_name)} />
              <Field label={t('personnel.motherName')} value={v(row.mother_name)} />
              <Field label={t('personnel.fvChahid')} value={v(row.f_v_chahid)} />
            </div>
          </Section>

          <Section title={t('personnel.sectionStatus')}>
            <div className="grid gap-x-4 gap-y-2 sm:grid-cols-3">
              <Field
                label={t('personnel.service')}
                value={pickArFr(lang, row.service_name_ar, row.service_name_fr)}
              />
              <Field label={t('personnel.careerState')} value={careerStateLabel(row.career_state)} />
              <Field label={t('personnel.separationDate')} value={fmtDate(row.separation_date)} />
              {row.exit_code && <Field label={t('personnel.exitCode')} value={v(row.exit_code)} />}
            </div>
          </Section>

          <Section title={t('personnel.sectionContact')}>
            <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
              <Field label={t('personnel.phone')} value={v(row.phone)} />
              <Field label={t('personnel.address')} value={v(row.address)} />
            </div>
          </Section>

          <Section title={t('personnel.sectionPayment')}>
            <div className="grid gap-x-4 gap-y-2 sm:grid-cols-3">
              <Field label={t('personnel.paymentBank')} value={bankLabel} />
              <Field label={t('personnel.bankAccount')} value={bankAccount} />
            </div>
          </Section>

          {deps.length > 0 && (
          <Section title={t('personnel.sectionFamily')}>
            {(
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-desk bg-desk-chrome text-start text-admin-500">
                    <th className="px-2 py-1 text-start">{t('personnel.depName')}</th>
                    <th className="px-2 py-1 text-start">{t('personnel.depBirth')}</th>
                    <th className="px-2 py-1 text-start">{t('personnel.depGender')}</th>
                    <th className="px-2 py-1 text-start">—</th>
                  </tr>
                </thead>
                <tbody>
                  {deps.map((d) => (
                    <tr key={d.id} className="border-b border-desk/60">
                      <td className="px-2 py-1 font-medium">
                        {v(d.full_name)}{' '}
                        <span className="text-admin-500">
                          (
                          {d.relation_type === 'spouse'
                            ? t('personnel.sectionSpouse')
                            : t('personnel.sectionChildren')}
                          )
                        </span>
                      </td>
                      <td className="px-2 py-1 tabular-nums">{fmtDate(d.birth_date)}</td>
                      <td className="px-2 py-1">{genderLabel(d.gender)}</td>
                      <td className="px-2 py-1">
                        {d.relation_type === 'spouse'
                          ? d.is_unemployed
                            ? t('personnel.spouseUnemployed')
                            : '—'
                          : d.in_school
                            ? t('personnel.depInSchool')
                            : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>
          )}

          <Section title={t('personnel.sectionDatesSocial')}>
            <div className="grid gap-x-4 gap-y-2 sm:grid-cols-3">
              <Field label={t('personnel.hireDate')} value={fmtDate(row.hire_date)} />
              <Field label={t('personnel.nominationDate')} value={fmtDate(row.nomination_date)} />
              <Field label={t('personnel.nin')} value={v(row.nin)} />
              <Field label={t('personnel.cnas')} value={v(row.cnas_number)} />
              <Field label={t('personnel.mutuelleNumber')} value={v(row.mutuelle_number)} />
              <Field label={t('personnel.mutuelleCode')} value={v(row.mutuelle_code)} />
            </div>
          </Section>

          <Section title={t('personnel.sectionAdminCodes')}>
            <div className="grid gap-x-4 gap-y-2 sm:grid-cols-4">
              <Field label={t('personnel.budgetCode')} value={v(row.budget_code)} />
              <Field label={t('personnel.fonctionCode')} value={v(row.fonction_code)} />
              <Field label={t('personnel.catSecOrigine')} value={v(row.cat_sec_origine)} />
              <Field label={t('personnel.alnOcFln')} value={v(row.aln_oc_fln)} />
            </div>
          </Section>

        </div>
      )}
    </Dialog>
  );
}
