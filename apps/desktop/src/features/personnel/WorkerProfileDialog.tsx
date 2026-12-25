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
import { InfoCard, InfoRow, InfoRows } from './InfoRows';

interface FullEmployeeRow {
  id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
  gender: string | null;
  birth_date: string | null;
  birth_place: string | null;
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
  is_handicapped: number | null;
  regie_da: number | null;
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
  is_excluded_af: number | null;
}

function filled(val: string | number | null | undefined): boolean {
  if (val == null) return false;
  return String(val).trim() !== '';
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

function Chip({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'ok' | 'warn' | 'navy';
}) {
  const cls =
    tone === 'ok'
      ? 'border-emerald-700/25 bg-emerald-50 text-emerald-800'
      : tone === 'warn'
        ? 'border-amber-700/25 bg-amber-50 text-amber-900'
        : tone === 'navy'
          ? 'border-navy/20 bg-navy/5 text-navy'
          : 'border-desk bg-desk-chrome text-ink-secondary';
  return (
    <span className={`inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[12px] font-semibold ${cls}`}>
      {children}
    </span>
  );
}

function Kpi({ label, value, emphasize }: { label: string; value: string; emphasize?: boolean }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-sm border border-strong bg-desk-raised">
      <div className="truncate border-b border-desk bg-desk-header px-2 py-1 text-[11px] font-semibold text-ink-secondary">
        {label}
      </div>
      <div
        className={`truncate px-2 py-1.5 text-[15px] font-bold leading-tight ${
          emphasize ? 'font-mono text-navy' : 'text-ink'
        }`}
        title={value}
      >
        {value}
      </div>
    </div>
  );
}


export function WorkerProfileDialog({
  open,
  worker,
  canEdit = false,
  onClose,
  onEdit,
}: {
  open: boolean;
  worker: AttendanceDialogWorker | null;
  canEdit?: boolean;
  onClose: () => void;
  onEdit?: () => void;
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
                  e.gender, e.birth_date, e.birth_place, e.father_name, e.mother_name, e.f_v_chahid,
                  e.employment_type, e.status_code, e.filiere_code, e.career_state,
                  e.separation_date, e.exit_code, e.phone, e.address, e.bank_account_enc,
                  e.marital_status, e.spouse_unemployed, e.children_count, e.children_over_10,
                  e.hire_date, e.nomination_date, e.nin, e.cnas_number,
                  e.mutuelle_number, e.mutuelle_code, e.budget_code, e.fonction_code,
                  e.cat_sec_origine, e.aln_oc_fln, e.is_handicapped, e.regie_da,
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
          `SELECT id, full_name, birth_date, gender, in_school, relation_type, is_unemployed, is_excluded_af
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
    ? `${worker.last_name_ar ?? ''} ${worker.first_name_ar ?? ''}`.trim()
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

  const cur = careers.find((c) => !c.effective_to) ?? careers[0] ?? null;
  const ps = cur?.poste_superieur_index ?? 0;
  const isContract = isContractEchelon(cur?.echelon);
  const totalIndex =
    cur && !isContract ? String((cur.base_index ?? 0) + (cur.echelon_index ?? 0) + ps) : '—';
  const gradeLabel = cur ? pickArFr(lang, cur.grade_name_ar, cur.grade_name_fr) : '—';
  const catEch = cur
    ? `${v(cur.category_no)} / ${
        isContract ? t('personnel.careerEchelonContract') : v(cur.echelon)
      }`
    : '—';
  const echIndexLabel = isContract
    ? `${contractYearsFromIep(cur?.echelon_index)} (${contractPctFromIep(cur?.echelon_index).toLocaleString(
        lang,
        { maximumFractionDigits: 2 },
      )}%)`
    : v(cur?.echelon_index);
  const active = row ? isWorkforceActive(row.status_code) : true;
  const adminFilled = row
    ? [row.budget_code, row.fonction_code, row.cat_sec_origine, row.aln_oc_fln].some(filled)
    : false;
  const spouse = deps.find((d) => d.relation_type === 'spouse') ?? null;
  const children = deps.filter((d) => (d.relation_type ?? 'child') !== 'spouse');

  return (
    <Dialog
      open={open && !!worker}
      xl
      title={`${t('personnel.viewFile')} — ${workerName}${worker?.matricule ? ` (${worker.matricule})` : ''}`}
      onClose={onClose}
      headerActions={
        <>
          {canEdit && onEdit ? (
            <Button icon={Icons.edit} variant="primary" onClick={onEdit}>
              {t('personnel.editFile')}
            </Button>
          ) : null}
          <Button icon={Icons.cancel} variant="secondary" onClick={onClose}>
            {t('common.close')}
          </Button>
        </>
      }
    >
      {!row ? (
        <p className="text-ink-muted">{t('common.loading')}</p>
      ) : (
        <div className="-mx-3 -my-3 space-y-2.5 bg-desk-sunken p-3">
          <div className="rounded-sm border border-strong bg-desk-raised px-3 py-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-[18px] font-extrabold leading-tight text-navy">
                  {v(row.last_name_ar)} {v(row.first_name_ar)}
                </div>
                <div className="mt-0.5 truncate text-[13px] text-ink-secondary">
                  {[row.last_name_fr, row.first_name_fr].filter(filled).join(' ') || '—'}
                  <span className="mx-1.5 text-ink-muted">·</span>
                  <span className="font-mono font-bold text-navy">{v(row.matricule)}</span>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-1">
                <Chip tone={active ? 'ok' : 'warn'}>
                  {active ? t('personnel.active') : t('personnel.archived')}
                </Chip>
                <Chip tone="navy">
                  {empTypeLabel(effectiveEmpType(row.employment_type, row.filiere_code), lang)}
                </Chip>
                <Chip>{filiereLabel(row.filiere_code, lang)}</Chip>
                <Chip>{careerStateLabel(row.career_state)}</Chip>
                {row.is_handicapped ? <Chip tone="warn">{t('personnel.isHandicapped')}</Chip> : null}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-4">
            <Kpi label={t('personnel.careerGrade')} value={gradeLabel} />
            <Kpi label={`${t('personnel.careerCategory')} / ${t('personnel.careerEchelon')}`} value={catEch} emphasize />
            <Kpi label={t('personnel.careerTotalIndex')} value={totalIndex} emphasize />
            <Kpi
              label={t('personnel.careerPoste')}
              value={ps > 0 ? cur?.poste_name_ar || String(ps) : '—'}
            />
          </div>

          <div className="grid gap-2.5 lg:grid-cols-2">
            <InfoCard title={t('personnel.profileCurrentPost')}>
              <InfoRows>
                <InfoRow label={t('personnel.careerGrade')} value={gradeLabel} />
                <InfoRow
                  label={t('personnel.careerPoste')}
                  value={ps > 0 ? cur?.poste_name_ar || String(ps) : '—'}
                />
                <InfoRow label={t('personnel.careerCategory')} value={v(cur?.category_no)} mono />
                <InfoRow
                  label={t('personnel.careerEchelon')}
                  value={isContract ? t('personnel.careerEchelonContract') : v(cur?.echelon)}
                  mono
                />
                <InfoRow label={t('personnel.careerBaseIndex')} value={v(cur?.base_index)} mono />
                <InfoRow
                  label={isContract ? t('personnel.careerContractYears') : t('personnel.careerEchelonIndex')}
                  value={echIndexLabel}
                  mono
                />
                <InfoRow label={t('personnel.careerPsIndex')} value={ps > 0 ? String(ps) : '—'} mono hideEmpty={ps <= 0} />
                <InfoRow label={t('personnel.careerTotalIndex')} value={totalIndex} mono emphasize />
                <InfoRow label={t('personnel.careerSection')} value={v(cur?.section)} hideEmpty />
                <InfoRow label={t('personnel.careerFrom')} value={fmtDate(cur?.effective_from)} mono />
                <InfoRow
                  label={t('personnel.service')}
                  value={pickArFr(lang, row.service_name_ar, row.service_name_fr)}
                />
                <InfoRow label={t('personnel.hireDate')} value={fmtDate(row.hire_date)} mono />
              </InfoRows>
            </InfoCard>

            <InfoCard title={t('personnel.sectionPayment')}>
              <InfoRows>
                <InfoRow label={t('personnel.paymentChannel')} value={channelLabel} />
                <InfoRow label={t('personnel.paymentBank')} value={bankLabel} />
                <InfoRow label={t('personnel.bankAccount')} value={bankAccount} mono />
                <InfoRow
                  label={t('personnel.regieDa')}
                  value={Number(row.regie_da ?? 0) > 0 ? String(row.regie_da) : '—'}
                  mono
                  hideEmpty
                />
                <InfoRow label={t('personnel.phone')} value={v(row.phone)} mono />
                <InfoRow label={t('personnel.address')} value={v(row.address)} hideEmpty />
              </InfoRows>
            </InfoCard>

            <InfoCard title={t('personnel.sectionNames')}>
              <InfoRows>
                <InfoRow label={t('personnel.gender')} value={genderLabel(row.gender)} />
                <InfoRow label={t('personnel.createBirthDate')} value={fmtDate(row.birth_date)} mono />
                <InfoRow label={t('personnel.createBirthPlace')} value={v(row.birth_place)} hideEmpty />
                <InfoRow label={t('personnel.fatherName')} value={v(row.father_name)} hideEmpty />
                <InfoRow label={t('personnel.motherName')} value={v(row.mother_name)} hideEmpty />
                <InfoRow label={t('personnel.fvChahid')} value={v(row.f_v_chahid)} hideEmpty />
                <InfoRow label={t('personnel.nominationDate')} value={fmtDate(row.nomination_date)} mono hideEmpty />
                {!active && (
                  <>
                    <InfoRow label={t('personnel.separationDate')} value={fmtDate(row.separation_date)} mono />
                    <InfoRow label={t('personnel.exitCode')} value={v(row.exit_code)} hideEmpty />
                  </>
                )}
              </InfoRows>
            </InfoCard>

            <InfoCard title={t('personnel.sectionFamily')}>
              <InfoRows>
                <InfoRow label={t('personnel.maritalStatus')} value={maritalLabel(row.marital_status)} />
                <InfoRow
                  label={t('personnel.spouseUnemployed')}
                  value={row.spouse_unemployed ? t('common.yes') : t('common.no')}
                />
                <InfoRow label={t('personnel.childrenCount')} value={String(row.children_count ?? 0)} mono />
                <InfoRow label={t('personnel.childrenOver10')} value={String(row.children_over_10 ?? 0)} mono />
                <InfoRow
                  label={t('personnel.sectionSpouse')}
                  value={
                    spouse
                      ? `${v(spouse.full_name)}${spouse.is_unemployed ? ` · ${t('personnel.spouseUnemployed')}` : ''}`
                      : t('personnel.noSpouse')
                  }
                />
              </InfoRows>
              {children.length > 0 ? (
                <ul className="divide-y divide-desk border-t border-strong">
                  {children.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-baseline gap-x-2 px-2 py-1.5 text-[13px]">
                      <span className="font-semibold">{v(d.full_name)}</span>
                      <span className="font-mono text-ink-muted">{fmtDate(d.birth_date)}</span>
                      <span className="text-ink-secondary">{genderLabel(d.gender)}</span>
                      {d.in_school ? <span className="text-ink-secondary">{t('personnel.depInSchool')}</span> : null}
                      {d.is_excluded_af ? (
                        <span className="text-amber-800">{t('personnel.depExcludeAf')}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="border-t border-strong px-2 py-1.5 text-[12px] text-ink-muted">
                  {t('personnel.noChildren')}
                </p>
              )}
            </InfoCard>
          </div>

          <InfoCard title={t('personnel.sectionDatesSocial')}>
            <InfoRows>
              <InfoRow label={t('personnel.nin')} value={v(row.nin)} mono hideEmpty />
              <InfoRow label={t('personnel.cnas')} value={v(row.cnas_number)} mono hideEmpty />
              <InfoRow label={t('personnel.mutuelleNumber')} value={v(row.mutuelle_number)} hideEmpty />
              <InfoRow label={t('personnel.mutuelleCode')} value={v(row.mutuelle_code)} hideEmpty />
              {!filled(row.nin) &&
              !filled(row.cnas_number) &&
              !filled(row.mutuelle_number) &&
              !filled(row.mutuelle_code) ? (
                <p className="px-2 py-1.5 text-[12px] text-ink-muted">—</p>
              ) : null}
            </InfoRows>
          </InfoCard>

          <InfoCard title={t('personnel.tabCareer')}>
            {careers.length === 0 ? (
              <p className="px-2 py-1.5 text-xs text-ink-muted">{t('personnel.noCareer')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-strong bg-desk-header text-start text-ink-secondary">
                      <th className="border-e border-desk px-2 py-1.5 text-start font-semibold">{t('personnel.careerGrade')}</th>
                      <th className="border-e border-desk px-2 py-1.5 text-start font-semibold">{t('personnel.careerPoste')}</th>
                      <th className="border-e border-desk px-2 py-1.5 text-start font-semibold">{t('personnel.careerCategory')}</th>
                      <th className="border-e border-desk px-2 py-1.5 text-start font-semibold">{t('personnel.careerEchelon')}</th>
                      <th className="border-e border-desk px-2 py-1.5 text-start font-semibold">{t('personnel.careerTotalIndex')}</th>
                      <th className="border-e border-desk px-2 py-1.5 text-start font-semibold">{t('personnel.careerFrom')}</th>
                      <th className="px-2 py-1.5 text-start font-semibold">{t('personnel.careerTo')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {careers.map((c) => {
                      const rowPs = c.poste_superieur_index ?? 0;
                      const rowContract = isContractEchelon(c.echelon);
                      const total = rowContract
                        ? '—'
                        : (c.base_index ?? 0) + (c.echelon_index ?? 0) + rowPs;
                      const echDisplay = rowContract
                        ? `${contractYearsFromIep(c.echelon_index)} (${contractPctFromIep(
                            c.echelon_index,
                          ).toLocaleString(lang, { maximumFractionDigits: 2 })}%)`
                        : v(c.echelon);
                      const current = cur?.id === c.id;
                      return (
                        <tr
                          key={c.id}
                          className={`border-b border-desk ${current ? 'bg-navy/[0.08]' : 'odd:bg-desk-raised even:bg-desk-chrome'}`}
                        >
                          <td className="border-e border-desk px-2 py-1.5 font-medium">
                            {pickArFr(lang, c.grade_name_ar, c.grade_name_fr)}
                            {current ? (
                              <span className="ms-1.5 text-[11px] font-bold text-navy">
                                {t('personnel.careerStatusCurrent')}
                              </span>
                            ) : null}
                          </td>
                          <td className="border-e border-desk px-2 py-1.5">{rowPs > 0 ? c.poste_name_ar || rowPs : '—'}</td>
                          <td className="border-e border-desk px-2 py-1.5 tabular-nums">{v(c.category_no)}</td>
                          <td className="border-e border-desk px-2 py-1.5 tabular-nums">{echDisplay}</td>
                          <td className="border-e border-desk px-2 py-1.5 font-semibold tabular-nums text-navy">{total}</td>
                          <td className="border-e border-desk px-2 py-1.5 tabular-nums">{fmtDate(c.effective_from)}</td>
                          <td className="px-2 py-1.5 tabular-nums">{fmtDate(c.effective_to)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </InfoCard>

          <InfoCard title={t('personnel.sectionAdminCodes')}>
            {adminFilled ? (
              <InfoRows>
                <InfoRow label={t('personnel.budgetCode')} value={v(row.budget_code)} hideEmpty />
                <InfoRow label={t('personnel.fonctionCode')} value={v(row.fonction_code)} hideEmpty />
                <InfoRow label={t('personnel.catSecOrigine')} value={v(row.cat_sec_origine)} hideEmpty />
                <InfoRow label={t('personnel.alnOcFln')} value={v(row.aln_oc_fln)} hideEmpty />
              </InfoRows>
            ) : (
              <p className="px-2 py-1.5 text-[12px] text-ink-muted">{t('personnel.profileAdminEmpty')}</p>
            )}
          </InfoCard>
        </div>
      )}
    </Dialog>
  );
}
