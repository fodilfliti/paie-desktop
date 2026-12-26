/**
 * Shared personnel print runner — MenuBar, detail toolbar, Reports catalog.
 */
import {
  allocateAttestationNumber,
  buildAttestationDocument,
  buildCongeDocument,
  buildExperienceDocument,
  buildFicheEmployeDocument,
  buildListByRefDocument,
  buildListTitContDocument,
  buildListeAbsenceDocument,
  buildListeMaladieDocument,
  buildListeRetraiteDocument,
  canPrintExperience,
  canPrintWorkAttestation,
  displayOfficeServiceLabel,
  isParadoxRosterServiceLabel,
  formatLeaveCertNo,
  matchesWorkerScope,
  isPlaceholderGradeName,
  matchesWorkforceFilter,
  normalizeCareerState,
  type ListByRefKind,
  type WorkerScope,
  type WorkforceFilter,
} from '@paie/shared';
import { queryAll, runSql } from '../../db/client';
import type { DocumentLocale } from '../../types/printTemplate';
import { loadOrgHeader } from '../print/loadOrgHeader';
import {
  openAttestationPrint,
  openCongePrint,
  openExperiencePrint,
  openFicheEmployePrint,
  openListByRefPrint,
  openListTitContPrint,
  openListeAbsencePrint,
  openListeMaladiePrint,
  openListeRetraitePrint,
  savePrintLocale,
} from '../print/openDecomptePrint';
import type { PersonnelReportKind } from './personnelReports';
import { CAREER_ON_POSTE_SQL } from './posteSuperieur';

export interface PersonnelReportOptions {
  year: number;
  month?: number;
  workerId: string;
  serviceId?: string;
  gradeId?: string;
  psId?: string;
  locale: DocumentLocale;
  workerScope?: WorkerScope;
  /** Default active for current-workforce lists. */
  workforceFilter?: WorkforceFilter;
}

export interface PersonnelReportResult {
  ok: boolean;
  messageKey: string;
  messageParams?: Record<string, string | number>;
  tone: 'ok' | 'error';
}

export interface PersonnelWorkerOption {
  id: string;
  label: string;
  status_code?: string | null;
}

interface EmpRow {
  id: string;
  matricule: string | null;
  last_name_ar: string | null;
  first_name_ar: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
  birth_date: string | null;
  birth_place: string | null;
  address: string | null;
  phone: string | null;
  nin: string | null;
  cnas_number: string | null;
  hire_date: string | null;
  employment_type: string | null;
  filiere_code: string | null;
  status_code: string | null;
  career_state: string | null;
  separation_date: string | null;
  marital_status: string | null;
  children_count: number | null;
  attestation_no: number | null;
  attestation_year: number | null;
  service_ar: string | null;
  service_fr: string | null;
  grade_ar: string | null;
  grade_fr: string | null;
  category_no: number | null;
  echelon: number | null;
  base_index: number | null;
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
  cert_no: number | null;
  cert_year: number | null;
}

function ok(messageKey: string, messageParams?: Record<string, string | number>): PersonnelReportResult {
  return { ok: true, messageKey, messageParams, tone: 'ok' };
}

function fail(messageKey: string, messageParams?: Record<string, string | number>): PersonnelReportResult {
  return { ok: false, messageKey, messageParams, tone: 'error' };
}

function formatDisplayDate(raw: string | null | undefined): string {
  if (!raw) return '';
  const s = String(raw).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  return s;
}

function fullName(e: EmpRow, locale: DocumentLocale): string {
  if (locale === 'fr') {
    const fr = `${e.last_name_fr ?? ''} ${e.first_name_fr ?? ''}`.trim();
    if (fr) return fr;
  }
  return `${e.last_name_ar ?? ''} ${e.first_name_ar ?? ''}`.trim();
}

function gradeOf(e: EmpRow, locale: DocumentLocale): string {
  return locale === 'fr'
    ? e.grade_fr || e.grade_ar || ''
    : e.grade_ar || e.grade_fr || '';
}

function officeServiceLabel(
  ar: string | null | undefined,
  fr: string | null | undefined,
  locale: DocumentLocale,
): string {
  const raw = locale === 'fr' ? fr || ar || '' : ar || fr || '';
  return displayOfficeServiceLabel(raw);
}

function serviceOf(e: EmpRow, locale: DocumentLocale): string {
  return officeServiceLabel(e.service_ar, e.service_fr, locale);
}

const EMP_SELECT = `
  SELECT e.id, e.matricule, e.last_name_ar, e.first_name_ar, e.last_name_fr, e.first_name_fr,
         e.birth_date, e.birth_place, e.address, e.phone, e.nin, e.cnas_number, e.hire_date,
         e.employment_type, e.filiere_code, e.status_code, e.career_state, e.separation_date,
         e.marital_status, e.children_count, e.attestation_no, e.attestation_year,
         s.name_ar AS service_ar, s.name_fr AS service_fr,
         g.name_ar AS grade_ar, g.name_fr AS grade_fr,
         c.category_no, c.echelon, c.base_index
  FROM employees e
  LEFT JOIN ref_service s ON s.id = e.service_id AND s.is_deleted = 0
  LEFT JOIN employee_career c ON c.id = (
    SELECT c2.id FROM employee_career c2
    WHERE c2.employee_id = e.id AND c2.is_deleted = 0
    ORDER BY c2.effective_from DESC LIMIT 1
  )
  LEFT JOIN ref_grade g ON g.id = c.grade_id AND g.is_deleted = 0
  WHERE e.is_deleted = 0
`;

export async function listPersonnelWorkers(
  locale: DocumentLocale = 'ar',
): Promise<PersonnelWorkerOption[]> {
  const rows = await queryAll<EmpRow>(
    `${EMP_SELECT} ORDER BY e.last_name_ar, e.first_name_ar`,
  );
  return rows.map((e) => {
    const name = fullName(e, locale) || e.matricule || e.id;
    const mat = e.matricule ? ` · ${e.matricule}` : '';
    return { id: e.id, label: `${name}${mat}`, status_code: e.status_code };
  });
}

async function loadEmployee(id: string): Promise<EmpRow | null> {
  const rows = await queryAll<EmpRow>(`${EMP_SELECT} AND e.id = ?`, [id]);
  return rows[0] ?? null;
}

async function loadEmployeesForList(
  kind: 'titulaire' | 'contractuel',
  workforceFilter: WorkforceFilter = 'active',
): Promise<EmpRow[]> {
  const scope: WorkerScope = kind;
  const rows = await queryAll<EmpRow>(
    `${EMP_SELECT} ORDER BY e.last_name_ar, e.first_name_ar`,
  );
  return rows.filter(
    (e) =>
      matchesWorkforceFilter(e.status_code, workforceFilter) &&
      matchesWorkerScope(
        { employment_type: e.employment_type, filiere_code: e.filiere_code },
        scope,
      ),
  );
}

async function allocateSharedAttestation(emp: EmpRow, year: number) {
  const maxRows = await queryAll<{ m: number | null }>(
    `SELECT MAX(attestation_no) AS m FROM employees
     WHERE is_deleted=0 AND attestation_year=? AND id<>?`,
    [year, emp.id],
  );
  const alloc = allocateAttestationNumber(
    {
      attestation_no: emp.attestation_no,
      attestation_year: emp.attestation_year,
    },
    year,
    maxRows[0]?.m ?? null,
  );
  if (alloc.allocated) {
    await runSql(
      `UPDATE employees SET attestation_no=?, attestation_year=?, updated_at=? WHERE id=?`,
      [alloc.no, alloc.year, new Date().toISOString(), emp.id],
    );
  }
  return alloc;
}

async function runAttestation(
  options: PersonnelReportOptions,
): Promise<PersonnelReportResult> {
  if (!options.workerId) return fail('personnel.reportNeedWorker');
  const emp = await loadEmployee(options.workerId);
  if (!emp) return fail('personnel.reportWorkerMissing');
  if (!canPrintWorkAttestation(emp.career_state)) {
    return fail('personnel.reportUseExperience');
  }

  const year = options.year || new Date().getFullYear();
  const alloc = await allocateSharedAttestation(emp, year);
  const locale = options.locale;
  const org = await loadOrgHeader();

  const doc = buildAttestationDocument({
    input: {
      fullName: fullName(emp, locale),
      birthDate: formatDisplayDate(emp.birth_date),
      birthPlace: emp.birth_place ?? '',
      gradeLabel: gradeOf(emp, locale),
      hireDate: formatDisplayDate(emp.hire_date),
      attestationNo: alloc.displayNo,
      attestationYear: alloc.year,
    },
    org,
    locale,
  });

  savePrintLocale(locale);
  if (!(await openAttestationPrint(doc, locale))) {
    return fail('personnel.printBlocked');
  }
  return ok('personnel.reportPrinted', { count: 1 });
}

async function runExperience(
  options: PersonnelReportOptions,
): Promise<PersonnelReportResult> {
  if (!options.workerId) return fail('personnel.reportNeedWorker');
  const emp = await loadEmployee(options.workerId);
  if (!emp) return fail('personnel.reportWorkerMissing');
  if (!canPrintExperience(emp.career_state)) {
    return fail('personnel.reportStillActive');
  }
  if (!emp.separation_date) return fail('personnel.reportNeedSeparationDate');

  const year = options.year || new Date().getFullYear();
  const alloc = await allocateSharedAttestation(emp, year);
  const locale = options.locale;
  const org = await loadOrgHeader();

  const doc = buildExperienceDocument({
    input: {
      fullName: fullName(emp, locale),
      birthDate: formatDisplayDate(emp.birth_date),
      birthPlace: emp.birth_place ?? '',
      gradeLabel: gradeOf(emp, locale),
      hireDate: formatDisplayDate(emp.hire_date),
      endDate: formatDisplayDate(emp.separation_date),
      attestationNo: alloc.displayNo,
      attestationYear: alloc.year,
    },
    org,
  });

  savePrintLocale(locale);
  if (!(await openExperiencePrint(doc, locale))) {
    return fail('personnel.printBlocked');
  }
  return ok('personnel.reportPrinted', { count: 1 });
}

async function runList(
  kind: 'titulaire' | 'contractuel',
  options: PersonnelReportOptions,
): Promise<PersonnelReportResult> {
  const rows = await loadEmployeesForList(kind, options.workforceFilter ?? 'active');
  if (rows.length === 0) return fail('personnel.reportEmptyWorkers');

  const locale = options.locale;
  const org = await loadOrgHeader();
  const doc = buildListTitContDocument({
    kind,
    org,
    rows: rows.map((e) => ({
      matricule: e.matricule ?? '',
      lastName:
        locale === 'fr'
          ? e.last_name_fr || e.last_name_ar || ''
          : e.last_name_ar || e.last_name_fr || '',
      firstName:
        locale === 'fr'
          ? e.first_name_fr || e.first_name_ar || ''
          : e.first_name_ar || e.first_name_fr || '',
      gradeLabel: gradeOf(e, locale),
      serviceLabel: serviceOf(e, locale),
      hireDate: formatDisplayDate(e.hire_date),
    })),
  });
  if (!doc) return fail('personnel.reportEmptyWorkers');

  savePrintLocale(locale);
  if (!(await openListTitContPrint(doc, locale))) {
    return fail('personnel.printBlocked');
  }
  return ok('personnel.reportPrinted', { count: doc.headcount });
}

async function runFiche(
  options: PersonnelReportOptions,
): Promise<PersonnelReportResult> {
  if (!options.workerId) return fail('personnel.reportNeedWorker');
  const emp = await loadEmployee(options.workerId);
  if (!emp) return fail('personnel.reportWorkerMissing');

  const locale = options.locale;
  const org = await loadOrgHeader();
  const doc = buildFicheEmployeDocument({
    org,
    input: {
      matricule: emp.matricule ?? '',
      lastNameAr: emp.last_name_ar ?? '',
      firstNameAr: emp.first_name_ar ?? '',
      lastNameFr: emp.last_name_fr ?? '',
      firstNameFr: emp.first_name_fr ?? '',
      nin: emp.nin ?? '',
      birthDate: formatDisplayDate(emp.birth_date),
      birthPlace: emp.birth_place ?? '',
      address: emp.address ?? '',
      phone: emp.phone ?? '',
      cnas: emp.cnas_number ?? '',
      hireDate: formatDisplayDate(emp.hire_date),
      employmentType: emp.employment_type ?? '',
      statusCode: emp.status_code ?? '',
      filiere: emp.filiere_code ?? '',
      serviceLabel: serviceOf(emp, locale),
      gradeLabel: gradeOf(emp, locale),
      categoryNo: emp.category_no != null ? String(emp.category_no) : '',
      echelon: emp.echelon != null ? String(emp.echelon) : '',
      baseIndex: emp.base_index != null ? String(emp.base_index) : '',
      maritalStatus: emp.marital_status ?? '',
      childrenCount:
        emp.children_count != null ? String(emp.children_count) : '0',
    },
  });

  savePrintLocale(locale);
  if (!(await openFicheEmployePrint(doc, locale))) {
    return fail('personnel.printBlocked');
  }
  return ok('personnel.reportPrinted', { count: 1 });
}

async function runListeAbsence(
  options: PersonnelReportOptions,
): Promise<PersonnelReportResult> {
  const year = options.year || new Date().getFullYear();
  const month = options.month || new Date().getMonth() + 1;
  const locale = options.locale;

  const rows = await queryAll<{
    last_name_ar: string | null;
    first_name_ar: string | null;
    last_name_fr: string | null;
    first_name_fr: string | null;
    service_ar: string | null;
    service_fr: string | null;
    date_from: string | null;
    date_to: string | null;
    days: number | null;
  }>(
    `SELECT e.last_name_ar, e.first_name_ar, e.last_name_fr, e.first_name_fr,
            s.name_ar AS service_ar, s.name_fr AS service_fr,
            a.date_from, a.date_to, a.days
     FROM employee_absences a
     JOIN employees e ON e.id = a.employee_id AND e.is_deleted = 0
     LEFT JOIN ref_service s ON s.id = e.service_id AND s.is_deleted = 0
     WHERE a.is_deleted = 0 AND a.year = ? AND a.month = ?
     ORDER BY e.last_name_ar, e.first_name_ar, a.date_from`,
    [year, month],
  );
  if (rows.length === 0) return fail('personnel.reportEmptyAbsence');

  const org = await loadOrgHeader();
  const doc = buildListeAbsenceDocument({
    year,
    month,
    locale,
    org,
    rows: rows.map((r) => ({
      fullName:
        locale === 'fr'
          ? `${r.last_name_fr ?? ''} ${r.first_name_fr ?? ''}`.trim() ||
            `${r.last_name_ar ?? ''} ${r.first_name_ar ?? ''}`.trim()
          : `${r.last_name_ar ?? ''} ${r.first_name_ar ?? ''}`.trim(),
      serviceLabel: officeServiceLabel(r.service_ar, r.service_fr, locale),
      dateFrom: formatDisplayDate(r.date_from),
      dateTo: formatDisplayDate(r.date_to),
      days: Number(r.days ?? 0),
    })),
  });
  if (!doc) return fail('personnel.reportEmptyAbsence');

  savePrintLocale(locale);
  if (!(await openListeAbsencePrint(doc, locale))) {
    return fail('personnel.printBlocked');
  }
  return ok('personnel.reportPrinted', { count: doc.headcount });
}

async function runConge(
  options: PersonnelReportOptions,
): Promise<PersonnelReportResult> {
  if (!options.workerId) return fail('personnel.reportNeedWorker');
  const emp = await loadEmployee(options.workerId);
  if (!emp) return fail('personnel.reportWorkerMissing');

  const year = options.year || new Date().getFullYear();
  const leaves = await queryAll<LeaveRow>(
    `SELECT id, leave_type, nature, interim, date_from, date_to,
            days_taken, days_remaining, total_days, debt_years, address_abroad,
            leave_year, cert_no, cert_year
     FROM employee_leaves
     WHERE employee_id=? AND is_deleted=0
       AND (leave_year=? OR leave_year IS NULL)
     ORDER BY date_from DESC LIMIT 1`,
    [emp.id, year],
  );
  const leave = leaves[0];
  if (!leave) return fail('personnel.reportNoLeave');

  let certNo = leave.cert_no;
  let certYear = leave.cert_year;
  if (certNo == null || certYear !== year) {
    const maxRows = await queryAll<{ m: number | null }>(
      `SELECT MAX(cert_no) AS m FROM employee_leaves
       WHERE is_deleted=0 AND cert_year=? AND id<>?`,
      [year, leave.id],
    );
    const next = (maxRows[0]?.m != null && maxRows[0].m > 0 ? maxRows[0].m : 0) + 1;
    certNo = next;
    certYear = year;
    await runSql(
      `UPDATE employee_leaves SET cert_no=?, cert_year=?, updated_at=? WHERE id=?`,
      [certNo, certYear, new Date().toISOString(), leave.id],
    );
  }

  const locale = options.locale;
  const org = await loadOrgHeader();
  const doc = buildCongeDocument({
    org,
    input: {
      fullName: fullName(emp, locale),
      gradeLabel: gradeOf(emp, locale),
      serviceLabel: serviceOf(emp, locale),
      leaveType: leave.leave_type ?? '',
      nature: leave.nature ?? '',
      interim: leave.interim ?? '',
      dateFrom: formatDisplayDate(leave.date_from),
      dateTo: formatDisplayDate(leave.date_to),
      daysTaken: Number(leave.days_taken ?? 0),
      daysRemaining: Number(leave.days_remaining ?? 0),
      totalDays: Number(leave.total_days ?? 0),
      debtYears: Number(leave.debt_years ?? 0),
      addressAbroad: leave.address_abroad ?? '',
      certNo: formatLeaveCertNo(certNo!),
      certYear: certYear!,
    },
  });

  savePrintLocale(locale);
  if (!(await openCongePrint(doc, locale))) {
    return fail('personnel.printBlocked');
  }
  return ok('personnel.reportPrinted', { count: 1 });
}

export async function listPersonnelRefOptions(
  kind: 'service' | 'grade' | 'ps',
  locale: DocumentLocale = 'ar',
): Promise<{ id: string; label: string }[]> {
  if (kind === 'service') {
    const rows = await queryAll<{ id: string; name_ar: string; name_fr: string | null }>(
      `SELECT id, name_ar, name_fr FROM ref_service WHERE is_deleted=0 ORDER BY name_ar`,
    );
    return rows
      .filter((r) => !isParadoxRosterServiceLabel(r.name_ar))
      .map((r) => ({
        id: r.id,
        label: locale === 'fr' ? r.name_fr || r.name_ar : r.name_ar,
      }));
  }
  if (kind === 'grade') {
    const rows = await queryAll<{ id: string; name_ar: string; name_fr: string | null }>(
      `SELECT id, name_ar, name_fr FROM ref_grade WHERE is_deleted=0 ORDER BY name_ar`,
    );
    return rows.filter((r) => !isPlaceholderGradeName(r.name_ar)).map((r) => ({
      id: r.id,
      label: locale === 'fr' ? r.name_fr || r.name_ar : r.name_ar,
    }));
  }
  const rows = await queryAll<{ id: string; name_ar: string; points: number | null }>(
    `SELECT id, name_ar, points FROM ref_poste_superieur WHERE is_deleted=0 ORDER BY points DESC, name_ar`,
  );
  return rows.map((r) => ({
    id: r.id,
    label: r.points != null ? `${r.name_ar} (${r.points})` : r.name_ar,
  }));
}

async function runListeMaladie(
  options: PersonnelReportOptions,
): Promise<PersonnelReportResult> {
  const year = options.year || new Date().getFullYear();
  const month = options.month || new Date().getMonth() + 1;
  const locale = options.locale;
  const rows = await queryAll<{
    last_name_ar: string | null;
    first_name_ar: string | null;
    last_name_fr: string | null;
    first_name_fr: string | null;
    service_ar: string | null;
    service_fr: string | null;
    date_from: string | null;
    date_to: string | null;
  }>(
    `SELECT e.last_name_ar, e.first_name_ar, e.last_name_fr, e.first_name_fr,
            s.name_ar AS service_ar, s.name_fr AS service_fr,
            m.date_from, m.date_to
     FROM employee_sick_leaves m
     JOIN employees e ON e.id = m.employee_id AND e.is_deleted = 0
     LEFT JOIN ref_service s ON s.id = e.service_id AND s.is_deleted = 0
     WHERE m.is_deleted = 0 AND m.year = ? AND m.month = ?
     ORDER BY e.last_name_ar, e.first_name_ar, m.date_from`,
    [year, month],
  );
  if (rows.length === 0) return fail('personnel.reportEmptyMaladie');
  const org = await loadOrgHeader();
  const doc = buildListeMaladieDocument({
    year,
    month,
    org,
    rows: rows.map((r) => ({
      lastName:
        locale === 'fr'
          ? r.last_name_fr || r.last_name_ar || ''
          : r.last_name_ar || r.last_name_fr || '',
      firstName:
        locale === 'fr'
          ? r.first_name_fr || r.first_name_ar || ''
          : r.first_name_ar || r.first_name_fr || '',
      serviceLabel: officeServiceLabel(r.service_ar, r.service_fr, locale),
      dateFrom: formatDisplayDate(r.date_from),
      dateTo: formatDisplayDate(r.date_to),
    })),
  });
  if (!doc) return fail('personnel.reportEmptyMaladie');
  savePrintLocale(locale);
  if (!(await openListeMaladiePrint(doc, locale))) return fail('personnel.printBlocked');
  return ok('personnel.reportPrinted', { count: doc.headcount });
}

async function runListeRetraite(
  options: PersonnelReportOptions,
): Promise<PersonnelReportResult> {
  const locale = options.locale;
  const rows = await queryAll<EmpRow>(
    `${EMP_SELECT} ORDER BY e.last_name_ar, e.first_name_ar`,
  );
  const retired = rows.filter((e) => normalizeCareerState(e.career_state) === 'retraité');
  if (retired.length === 0) return fail('personnel.reportEmptyRetraite');
  const org = await loadOrgHeader();
  const doc = buildListeRetraiteDocument({
    org,
    rows: retired.map((e) => ({
      lastName:
        locale === 'fr'
          ? e.last_name_fr || e.last_name_ar || ''
          : e.last_name_ar || e.last_name_fr || '',
      firstName:
        locale === 'fr'
          ? e.first_name_fr || e.first_name_ar || ''
          : e.first_name_ar || e.first_name_fr || '',
      serviceLabel: serviceOf(e, locale),
      hireDate: formatDisplayDate(e.hire_date),
      retirementDate: formatDisplayDate(e.separation_date),
    })),
  });
  if (!doc) return fail('personnel.reportEmptyRetraite');
  savePrintLocale(locale);
  if (!(await openListeRetraitePrint(doc, locale))) return fail('personnel.printBlocked');
  return ok('personnel.reportPrinted', { count: doc.headcount });
}

async function runListByRef(
  kind: ListByRefKind,
  options: PersonnelReportOptions,
): Promise<PersonnelReportResult> {
  const locale = options.locale;
  const org = await loadOrgHeader();
  let filterLabel = '—';
  let rows: EmpRow[] = [];

  if (kind === 'service') {
    if (!options.serviceId) return fail('personnel.reportNeedRef');
    const svc = await queryAll<{ name_ar: string; name_fr: string | null }>(
      `SELECT name_ar, name_fr FROM ref_service WHERE id=? AND is_deleted=0`,
      [options.serviceId],
    );
    filterLabel =
      locale === 'fr'
        ? svc[0]?.name_fr || svc[0]?.name_ar || options.serviceId
        : svc[0]?.name_ar || options.serviceId;
    rows = await queryAll<EmpRow>(
      `${EMP_SELECT} AND e.service_id=? ORDER BY e.last_name_ar, e.first_name_ar`,
      [options.serviceId],
    );
  } else if (kind === 'grade') {
    if (!options.gradeId) return fail('personnel.reportNeedRef');
    const g = await queryAll<{ name_ar: string; name_fr: string | null }>(
      `SELECT name_ar, name_fr FROM ref_grade WHERE id=? AND is_deleted=0`,
      [options.gradeId],
    );
    filterLabel =
      locale === 'fr'
        ? g[0]?.name_fr || g[0]?.name_ar || options.gradeId
        : g[0]?.name_ar || options.gradeId;
    rows = await queryAll<EmpRow>(
      `${EMP_SELECT} AND c.grade_id=? ORDER BY e.last_name_ar, e.first_name_ar`,
      [options.gradeId],
    );
  } else {
    if (!options.psId) return fail('personnel.reportNeedRef');
    const ps = await queryAll<{ name_ar: string; points: number | null }>(
      `SELECT name_ar, points FROM ref_poste_superieur WHERE id=?`,
      [options.psId],
    );
    const points = ps[0]?.points;
    filterLabel = ps[0]
      ? points != null
        ? `${ps[0].name_ar} (${points})`
        : ps[0].name_ar
      : options.psId;
    if (points == null) return fail('personnel.reportEmptyPsPoints');
    rows = await queryAll<EmpRow>(
      `${EMP_SELECT} AND ${CAREER_ON_POSTE_SQL} ORDER BY e.last_name_ar, e.first_name_ar`,
      [options.psId, points],
    );
  }

  const wf = options.workforceFilter ?? 'active';
  rows = rows.filter((e) => matchesWorkforceFilter(e.status_code, wf));
  if (rows.length === 0) return fail('personnel.reportEmptyRefList');
  const doc = buildListByRefDocument({
    kind,
    filterLabel,
    org,
    rows: rows.map((e) => ({
      lastName:
        locale === 'fr'
          ? e.last_name_fr || e.last_name_ar || ''
          : e.last_name_ar || e.last_name_fr || '',
      firstName:
        locale === 'fr'
          ? e.first_name_fr || e.first_name_ar || ''
          : e.first_name_ar || e.first_name_fr || '',
      serviceLabel: serviceOf(e, locale),
      hireDate: formatDisplayDate(e.hire_date),
    })),
  });
  if (!doc) return fail('personnel.reportEmptyRefList');
  savePrintLocale(locale);
  if (!(await openListByRefPrint(doc, locale))) return fail('personnel.printBlocked');
  return ok('personnel.reportPrinted', { count: doc.headcount });
}

export async function runPersonnelReport(
  kind: PersonnelReportKind,
  options: PersonnelReportOptions,
): Promise<PersonnelReportResult> {
  switch (kind) {
    case 'print-attestation':
      return runAttestation(options);
    case 'print-experience':
      return runExperience(options);
    case 'print-list-tit':
      return runList('titulaire', options);
    case 'print-list-cont':
      return runList('contractuel', options);
    case 'print-fiche-employe':
      return runFiche(options);
    case 'print-list-absence':
      return runListeAbsence(options);
    case 'print-conge':
      return runConge(options);
    case 'print-liste-maladie':
      return runListeMaladie(options);
    case 'print-liste-retraite':
      return runListeRetraite(options);
    case 'print-list-service':
      return runListByRef('service', options);
    case 'print-list-grade':
      return runListByRef('grade', options);
    case 'print-list-ps':
      return runListByRef('ps', options);
    default:
      return fail('personnel.reportUnknown');
  }
}
