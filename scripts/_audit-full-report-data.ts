/**
 * Read-only data gather for full dossier/payroll audit report.
 * Writes JSON to _analysis/audit-dossier-2026-11.json
 *
 *   npx tsx scripts/_audit-full-report-data.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import {
  buildCnasDocuments,
  buildCosDocuments,
  buildCosGlobalDocuments,
  buildDeclarationG50Document,
  buildPaieListDocuments,
  buildPayslipCalcFromArchiveLines,
  buildTresorAvisDocumentsForSlice,
  buildTresorCnas14100Document,
  buildTresorHawalaTableDocument,
  buildTresorIcharDocument,
  buildTresorMandatRecap,
  brutComptable,
  calculateCnas,
  calculateIrg,
  calculatePayslipReference,
  calculatePrimePoste,
  CONTRACTUEL_IEP_POINT_VALUE_DA,
  DEFAULT_ORG_HEADER,
  DEFAULT_TRESOR_META,
  filterSlipsForTresorSlice,
  floorToTen,
  isMarriedForAllowances,
  isSingleForAllowances,
  resolvePayIndices,
  TRESOR_SLICE_ORDER,
  tresorMetaForWorkerKind,
  tresorSliceId,
  type CategoryScaleRow,
  type Filiere,
  type PayslipCalcResult,
} from '../packages/shared/src/index.ts';
import { looksLikeTechniqueFiliere } from '../packages/shared/src/legacy/mapParadoxEmployee.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exportDir = path.join(ROOT, '.data', 'paradox-export');
const outPath = path.join(ROOT, '..', '_analysis', 'audit-dossier-2026-11.json');
const dbPath = path.join(process.env.APPDATA!, 'dz.wilaya.ojordesk', 'ojordesk.db');

function pad(m: string) {
  return m.replace(/\D/g, '').padStart(6, '0');
}
function money(v: unknown): number {
  if (v == null || v === '') return 0;
  const n = Number(String(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}
function decode(enc: unknown): number | null {
  if (enc == null || enc === '') return null;
  const s = String(enc);
  if (s.startsWith('dev:')) return Number(Buffer.from(s.slice(4), 'base64').toString('utf8'));
  if (s.startsWith('v1.')) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
function round2(n: number) {
  return Math.round(n * 100) / 100;
}
function near(a: number, b: number, eps = 0.05) {
  return Math.abs(round2(a) - round2(b)) < eps;
}

function loadPaper(mm: string) {
  const map = new Map<string, Record<string, unknown>>();
  for (const f of ['elements_paie.jsonl', 'historique_paie.jsonl']) {
    const p = path.join(exportDir, f);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      const o = JSON.parse(line) as Record<string, unknown>;
      if (String(o.MOIS_ANNEE) !== mm) continue;
      map.set(pad(String(o.MATRICULE ?? '')), o);
    }
  }
  return map;
}

function filiereOf(code: string | null, grade: string | null): Filiere {
  if (code === 'contractuel') return 'contractuel';
  if (code === 'technique' || looksLikeTechniqueFiliere(grade)) return 'technique';
  return 'administratif';
}

type FieldStat = { match: number; mismatch: number; gaps: Array<Record<string, unknown>> };

function bump(stat: FieldStat, mat: string, paper: number, got: number, extra?: Record<string, unknown>) {
  if (near(paper, got)) stat.match += 1;
  else {
    stat.mismatch += 1;
    if (stat.gaps.length < 15) {
      stat.gaps.push({ mat, paper, got, gap: round2(paper - got), ...extra });
    }
  }
}

function main() {
  const year = 2026;
  const month = 11;
  const paper = loadPaper('112026');
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const run = db
    .prepare(`SELECT id FROM payroll_runs WHERE year=? AND month=? AND is_deleted=0 LIMIT 1`)
    .get(year, month) as { id: string };

  const rows = db
    .prepare(
      `SELECT p.id AS slip_id, p.net_enc, p.oeuvre_social_da, p.mutuelle_da,
              p.other_deduction_da, p.absence_days,
              e.matricule, e.status_code, e.filiere_code, e.marital_status,
              e.children_count, e.children_over_10, e.spouse_unemployed, e.is_handicapped,
              e.last_name_ar, e.first_name_ar, e.bank_account_enc,
              c.category_no, c.echelon, c.base_index, c.echelon_index, c.poste_superieur_index,
              g.name_ar AS grade_ar,
              pm.code AS payment_method_code, pm.name_ar AS payment_name_ar, pm.name_fr AS payment_name_fr,
              s.base_index AS scale_base, s.e1,s.e2,s.e3,s.e4,s.e5,s.e6,s.e7,s.e8,s.e9,s.e10,s.e11,s.e12
       FROM payslips p
       JOIN employees e ON e.id=p.employee_id AND e.is_deleted=0
       LEFT JOIN employee_career c ON c.id=(
         SELECT c2.id FROM employee_career c2 WHERE c2.employee_id=e.id AND c2.is_deleted=0
         AND c2.effective_to IS NULL ORDER BY c2.updated_at DESC LIMIT 1)
       LEFT JOIN ref_grade g ON g.id=c.grade_id
       LEFT JOIN ref_payment_method pm ON pm.id=e.payment_method_id AND pm.is_deleted=0
       LEFT JOIN ref_category_scale s ON s.category_no=c.category_no AND s.is_deleted=0
       WHERE p.run_id=? AND p.is_deleted=0`,
    )
    .all(run.id) as Record<string, unknown>[];

  const fields = [
    'BASE',
    'IEP',
    'ICR',
    'TP',
    'NUISANCE',
    'SUJESTION',
    'AUTRES_INDEMNITES',
    'SP',
    'AF',
    'SU',
    'MAJORATION',
    'BRUT',
    'BASE_IMPOSABLE',
    'SS',
    'IRG',
    'MUTUELLE',
    'RETENUES_OS',
    'RETENUES',
    'NET',
  ] as const;

  const fieldStats: Record<string, FieldStat> = {};
  for (const f of fields) fieldStats[f] = { match: 0, mismatch: 0, gaps: [] };

  const engineVsPaper: FieldStat = { match: 0, mismatch: 0, gaps: [] };
  const engineFieldStats: Record<string, FieldStat> = {
    BASE: { match: 0, mismatch: 0, gaps: [] },
    IEP: { match: 0, mismatch: 0, gaps: [] },
    SS: { match: 0, mismatch: 0, gaps: [] },
    IRG: { match: 0, mismatch: 0, gaps: [] },
    NET: { match: 0, mismatch: 0, gaps: [] },
    IFC: { match: 0, mismatch: 0, gaps: [] },
  };

  type Built = {
    matricule: string;
    status: string;
    calc: PayslipCalcResult;
    paymentMethodCode: string | null;
    isContractuel: boolean;
    fullName: string;
    oeuvreSocial: number;
    account: string;
    indexNo: number | null;
    degree: number | null;
    maritalStatus: string | null;
    childrenCount: number;
    bankLabel_ar: string | null;
    bankLabel_fr: string | null;
    mutuelle: number;
    autres: number;
    paper: Record<string, unknown> | null;
  };
  const built: Built[] = [];

  let archiveUsed = 0;
  let noArchive = 0;
  const missingOld: string[] = [];
  const missingNew: string[] = [];

  for (const row of rows) {
    const mat = pad(String(row.matricule ?? ''));
    const p = paper.get(mat) ?? null;
    const lineRows = db
      .prepare(`SELECT code, amount_enc FROM payslip_lines WHERE payslip_id=? AND is_deleted=0`)
      .all(row.slip_id) as { code: string; amount_enc: string | null }[];
    const lines = lineRows.map((l) => ({
      code: l.code,
      amount: decode(l.amount_enc) ?? 0,
    }));
    const by = new Map(lines.map((l) => [l.code, l.amount]));

    const archived = buildPayslipCalcFromArchiveLines(lines, {
      mutuelle: Number(row.mutuelle_da ?? 0),
      oeuvreSocial: Number(row.oeuvre_social_da ?? 0),
      autresPrelevements: Number(row.other_deduction_da ?? 0),
      absenceDays: Number(row.absence_days ?? 0),
    });
    if (!archived) {
      noArchive += 1;
      continue;
    }
    archiveUsed += 1;

    // Layer A: paper vs imported lines / archive calc
    if (p) {
      const mapPaperToGot: Record<string, number> = {
        BASE: by.get('BASE') ?? archived.sb,
        IEP: by.get('IEP') ?? archived.iep,
        ICR: by.get('ICR') ?? 0,
        TP: by.get('TP') ?? 0,
        NUISANCE: by.get('NUISANCE') ?? archived.indemnities.nuisance,
        SUJESTION: by.get('SUJESTION') ?? archived.indemnities.ifc,
        AUTRES_INDEMNITES: by.get('AUTRES_IND') ?? archived.indemnities.ifs,
        SP: by.get('SP') ?? 0,
        AF: by.get('AF') ?? archived.af,
        SU: by.get('SU') ?? archived.salaireUnique,
        MAJORATION: by.get('MAJORATION') ?? archived.majoration,
        BRUT: by.get('GROSS') ?? brutComptable(archived),
        BASE_IMPOSABLE: by.get('TAXABLE') ?? archived.baseImposable,
        SS: by.get('CNAS') ?? archived.ss,
        IRG: by.get('IRG') ?? archived.irg,
        MUTUELLE: Number(row.mutuelle_da ?? 0),
        RETENUES_OS: Number(row.oeuvre_social_da ?? 0),
        RETENUES: Number(row.other_deduction_da ?? 0),
        NET: archived.net,
      };
      for (const f of fields) {
        bump(fieldStats[f]!, mat, money(p[f]), mapPaperToGot[f]!, { status: row.status_code });
      }

      // Live engine vs paper (same career) — classify missing old/new
      const filiere = filiereOf(row.filiere_code as string, row.grade_ar as string);
      if (row.category_no != null && row.scale_base != null && String(row.status_code) !== '0') {
        const scale: CategoryScaleRow = {
          category_no: Number(row.category_no),
          base_index: Number(row.scale_base),
          e1: row.e1 as number,
          e2: row.e2 as number,
          e3: row.e3 as number,
          e4: row.e4 as number,
          e5: row.e5 as number,
          e6: row.e6 as number,
          e7: row.e7 as number,
          e8: row.e8 as number,
          e9: row.e9 as number,
          e10: row.e10 as number,
          e11: row.e11 as number,
          e12: row.e12 as number,
        };
        const idx = resolvePayIndices(
          {
            category_no: row.category_no as number,
            echelon: row.echelon as number,
            base_index: row.base_index as number,
            echelon_index: row.echelon_index as number,
          },
          scale,
        );
        const eng = calculatePayslipReference({
          pointCategorie: idx.pointCategorie,
          pointEchelon: idx.pointEchelon,
          categoryNo: Number(row.category_no),
          filiere,
          gradeLabel: String(row.grade_ar ?? ''),
          married: isMarriedForAllowances(row.marital_status as string),
          single: isSingleForAllowances(row.marital_status as string),
          spouseUnemployed: !!row.spouse_unemployed,
          childrenCount: Number(row.children_count ?? 0),
          childrenOver10: Number(row.children_over_10 ?? 0),
          isHandicapped: !!row.is_handicapped,
          primePoste: calculatePrimePoste(row.poste_superieur_index as number | null),
          mutuelle: Number(row.mutuelle_da ?? 0),
          oeuvreSocial: Number(row.oeuvre_social_da ?? 0),
          autresPrelevements: Number(row.other_deduction_da ?? 0),
          absenceDays: Number(row.absence_days ?? 0),
          rendementMensuel: money(p.SP),
          valeurPointIep:
            filiere === 'contractuel' ? CONTRACTUEL_IEP_POINT_VALUE_DA : undefined,
        });
        bump(engineFieldStats.BASE!, mat, money(p.BASE), eng.sb);
        bump(engineFieldStats.IEP!, mat, money(p.IEP), eng.iep);
        bump(engineFieldStats.SS!, mat, money(p.SS), eng.ss);
        bump(engineFieldStats.IRG!, mat, money(p.IRG), eng.irg);
        bump(engineFieldStats.NET!, mat, money(p.NET), eng.net);
        bump(engineFieldStats.IFC!, mat, money(p.SUJESTION), eng.indemnities.ifc);

        const gapNet = round2(money(p.NET) - eng.net);
        if (Math.abs(gapNet) >= 0.05) {
          engineVsPaper.mismatch += 1;
          const paperInd = money(p.INDICE);
          const reasons: string[] = [];
          if (money(p.TP) > 0 && eng.indemnities.ira === 0 && eng.indemnities.isaa > 0) {
            reasons.push('filiere_admin_but_paper_TP');
          }
          if (!near(money(p.BASE), eng.sb) && money(p.BASE) > 0 && eng.sb > 0) {
            reasons.push('prorata_or_index_drift');
            if (paperInd > 0 && Math.abs(paperInd - idx.pointCategorie) > 1) {
              reasons.push('indice_career_vs_paper');
              missingNew.push(`${mat}: paper INDICE=${paperInd} career=${idx.pointCategorie}`);
            } else if (money(p.BASE) < eng.sb * 0.95) {
              missingOld.push(`${mat}: paper BASE prorata ${money(p.BASE)} vs full ${eng.sb}`);
            }
          }
          if (money(p.ICR) > 0 && eng.primePoste === 0) reasons.push('ICR_missing_in_engine_poste');
          if (engineVsPaper.gaps.length < 20) {
            engineVsPaper.gaps.push({
              mat,
              paperNet: money(p.NET),
              engNet: eng.net,
              gap: gapNet,
              reasons,
              paperBase: money(p.BASE),
              engSb: eng.sb,
              tp: money(p.TP),
              icr: money(p.ICR),
            });
          }
        } else {
          engineVsPaper.match += 1;
        }
      }
    }

    const isCont =
      row.filiere_code === 'contractuel' ||
      String(row.filiere_code ?? '').includes('متعاق');
    built.push({
      matricule: mat,
      status: String(row.status_code ?? ''),
      calc: archived,
      paymentMethodCode: (row.payment_method_code as string) ?? null,
      isContractuel: isCont,
      fullName: `${row.last_name_ar ?? ''} ${row.first_name_ar ?? ''}`.trim() || mat,
      oeuvreSocial: Number(row.oeuvre_social_da ?? 0),
      account: String(row.bank_account_enc ?? ''),
      indexNo: row.base_index as number | null,
      degree: row.echelon_index as number | null,
      maritalStatus: row.marital_status as string | null,
      childrenCount: Number(row.children_count ?? 0),
      bankLabel_ar: (row.payment_name_ar as string) ?? null,
      bankLabel_fr: (row.payment_name_fr as string) ?? null,
      mutuelle: Number(row.mutuelle_da ?? 0),
      autres: Number(row.other_deduction_da ?? 0),
      paper: p,
    });
  }

  // Layer B — dossier chapters
  const meta = DEFAULT_TRESOR_META;
  const org = DEFAULT_ORG_HEADER;
  const chapters: Array<Record<string, unknown>> = [];
  const hawalaSlices: Parameters<typeof buildTresorHawalaTableDocument>[0]['slices'] = [];
  let sliceIdx = 0;

  for (const slice of TRESOR_SLICE_ORDER) {
    const filtered = filterSlipsForTresorSlice(built, slice);
    if (filtered.length === 0) continue;
    const mandatNo = String(69 + sliceIdx).padStart(3, '0');
    sliceIdx += 1;
    hawalaSlices.push({
      workerKind: slice.workerKind,
      channel: slice.channel,
      mandatNo,
      slips: filtered.map((s) => ({
        calc: s.calc,
        paymentMethodCode: s.paymentMethodCode,
        paymentMethodLabel: s.bankLabel_ar || s.paymentMethodCode,
        isContractuel: s.isContractuel,
      })),
    });

    const sum = (fn: (s: (typeof filtered)[0]) => number) =>
      round2(filtered.reduce((a, s) => a + fn(s), 0));
    const sumNet = sum((s) => s.calc.net);
    const sumSs = sum((s) => s.calc.ss);
    const sumIrg = sum((s) => s.calc.irg);
    const sumOs = sum((s) => s.oeuvreSocial);
    const sumAf = sum((s) => s.calc.af);
    const sumSu = sum((s) => s.calc.salaireUnique);
    const sumMaj = sum((s) => s.calc.majoration);
    const sumBase = sum((s) => s.calc.baseImposable);
    const sumGross = sum((s) => brutComptable(s.calc));
    const issues: string[] = [];

    const wkMeta = tresorMetaForWorkerKind(meta, slice.workerKind);
    const r1 = buildPaieListDocuments({
      slips: filtered.map((s) => ({
        calc: s.calc,
        fullName: s.fullName,
        account: s.account,
        indexNo: s.indexNo,
        degree: s.degree,
        maritalStatus: s.maritalStatus,
        childrenCount: s.childrenCount,
        paymentMethodCode: s.paymentMethodCode,
        bankLabel_ar: s.bankLabel_ar,
        bankLabel_fr: s.bankLabel_fr,
        isContractuel: s.isContractuel,
        oeuvreSocial: s.oeuvreSocial,
      })),
      year,
      month,
      org,
      ordonnateurCode: meta.ordonnateur_code,
      pack: {
        mandatNo,
        mandatDate: '2026-11-30',
        treasurer_ar: meta.treasurer_ar,
        treasurer_fr: meta.treasurer_fr,
        programCodes: '',
        subject_ar: 'x',
        subject_fr: 'x',
        paymentMode_ar: 'x',
        paymentMode_fr: 'x',
        articleSalary: wkMeta.article_salary,
        articleIndemnity: wkMeta.article_indemnity,
        articleFamily: meta.article_family,
        articleCos: meta.article_cos,
        articleOther: meta.article_other,
        accountSs: meta.account_ss,
        accountMonthlyPrior: meta.account_monthly_prior,
        accountMonthlyCurrent: meta.account_monthly_current,
        accountIrg: meta.account_irg,
        program_portfolio: meta.program_portfolio,
        program: meta.program,
        sub_program: meta.sub_program,
        activity: meta.activity,
        sub_activity: meta.sub_activity,
        compte_tresor: meta.compte_tresor,
        rit: meta.rit,
        nif: meta.nif,
      },
    });
    const r1Emp = r1.filter((d) => d.variant === 'employee');
    const r1Net = round2(r1Emp.reduce((a, d) => a + d.totals.net, 0));
    const r1Ss = round2(r1Emp.reduce((a, d) => a + d.totals.ss, 0));
    const r1Irg = round2(r1Emp.reduce((a, d) => a + d.totals.irg, 0));
    const r1Os = round2(r1Emp.reduce((a, d) => a + d.totals.oeuvreSocial, 0));
    const r1Af = round2(r1Emp.reduce((a, d) => a + d.totals.af, 0));
    const r1Gross = round2(r1Emp.reduce((a, d) => a + d.totals.gross, 0));
    const r1EmpSs = round2(r1Emp.reduce((a, d) => a + d.totals.employerSs, 0));
    if (!near(r1Net, sumNet)) issues.push(`R1.net ${r1Net}!=${sumNet}`);
    if (!near(r1Ss, sumSs)) issues.push(`R1.ss ${r1Ss}!=${sumSs}`);
    if (!near(r1Irg, sumIrg)) issues.push(`R1.irg ${r1Irg}!=${sumIrg}`);
    // OS on R1 may come from calc.oeuvreSocial which archive injects from adj
    if (!near(r1Os, sumOs) && !near(r1Os, sum((s) => s.calc.oeuvreSocial))) {
      issues.push(`R1.os ${r1Os}!=adjOs ${sumOs}`);
    }
    if (!near(r1Af, sumAf)) issues.push(`R1.af ${r1Af}!=${sumAf}`);
    if (!near(r1Gross, sumGross)) issues.push(`R1.gross ${r1Gross}!=${sumGross}`);
    const expectedR1EmpSs = round2(sumGross * 0.25);
    if (!near(r1EmpSs, expectedR1EmpSs)) {
      issues.push(`R1.employerSs ${r1EmpSs}!=gross*0.25 ${expectedR1EmpSs}`);
    }

    const r2 = buildTresorMandatRecap({
      slips: filtered.map((s) => ({
        calc: s.calc,
        paymentMethodCode: s.paymentMethodCode,
        paymentMethodLabel: s.bankLabel_ar || s.paymentMethodCode,
        isContractuel: s.isContractuel,
        oeuvreSocial: s.oeuvreSocial,
        mutuelle: s.mutuelle,
        autres: s.autres,
      })),
      org,
      meta: wkMeta,
      pack: {
        year,
        month,
        mandatNo,
        mandatDate: '2026-11-30',
        paymentMode: slice.channel,
        subject_ar: 'x',
        subject_fr: 'x',
      },
    });
    if (!near(r2?.net ?? 0, sumNet)) issues.push(`R2.net ${(r2?.net ?? 0)}!=${sumNet}`);
    if (!near(r2?.ssEmployee ?? 0, sumSs)) issues.push(`R2.ss ${(r2?.ssEmployee ?? 0)}!=${sumSs}`);
    if (!near(r2?.irg ?? 0, sumIrg)) issues.push(`R2.irg ${(r2?.irg ?? 0)}!=${sumIrg}`);
    const r2Os = round2((r2 as { oeuvreSocial?: number } | null)?.oeuvreSocial ?? 0);
    if (sumOs > 0 && !near(r2Os, sumOs)) issues.push(`R2.os ${r2Os}!=${sumOs}`);
    const r2Patronal = round2((r2 as { ssEmployer?: number } | null)?.ssEmployer ?? 0);
    const expectedR2Patronal = round2(sumBase * 0.25);
    if (!near(r2Patronal, expectedR2Patronal)) {
      issues.push(`R2.ssEmployer ${r2Patronal}!=base*0.25 ${expectedR2Patronal}`);
    }

    const r3Cnas = buildCnasDocuments({
      slips: filtered.map((s) => ({
        calc: s.calc,
        paymentMethodCode: s.paymentMethodCode,
        isContractuel: s.isContractuel,
        fullName: s.fullName,
        indexNo: s.indexNo,
      })),
      year,
      month,
      org,
      ordonnateurCode: meta.ordonnateur_code,
      mandatNo,
      mandatDate: '2026-11-30',
      subject_ar: 'x',
      subject_fr: 'x',
      meta,
    });
    const r3Ss = round2(r3Cnas.reduce((a, d) => a + d.ss, 0));
    const r3Patronal = round2(r3Cnas.reduce((a, d) => a + d.patronal, 0));
    if (!near(r3Ss, sumSs)) issues.push(`R3.cnas.ss ${r3Ss}!=${sumSs}`);
    if (!near(r3Patronal, expectedR2Patronal)) {
      issues.push(`R3.cnas.patronal ${r3Patronal}!=base*0.25 ${expectedR2Patronal}`);
    }

    const r3Cos = buildCosDocuments({
      slips: filtered.map((s) => ({
        matricule: s.matricule,
        fullName: s.fullName,
        oeuvreSocial: s.oeuvreSocial,
        paymentMethodCode: s.paymentMethodCode,
        isContractuel: s.isContractuel,
      })),
      year,
      month,
      org,
      ordonnateurCode: meta.ordonnateur_code,
      mandatNo,
      mandatDate: '2026-11-30',
      subject_ar: 'x',
      subject_fr: 'x',
    });
    const r3Os = round2(
      r3Cos.reduce(
        (a, d) => a + ((d as { rows?: Array<{ amount: number }> }).rows ?? []).reduce((b, r) => b + r.amount, 0),
        0,
      ),
    );
    const osOnly = sum((s) => (s.oeuvreSocial > 0 ? s.oeuvreSocial : 0));
    if (osOnly > 0 && !near(r3Os, osOnly)) issues.push(`R3.cos ${r3Os}!=${osOnly}`);

    const r3CosG = buildCosGlobalDocuments({
      slips: filtered.map((s) => ({
        matricule: s.matricule,
        fullName: s.fullName,
        oeuvreSocial: s.oeuvreSocial,
        baseImposable: s.calc.baseImposable,
        paymentMethodCode: s.paymentMethodCode,
        isContractuel: s.isContractuel,
      })),
      year,
      month,
      org,
      ordonnateurCode: meta.ordonnateur_code,
      mandatNo,
      mandatDate: '2026-11-30',
      subject_ar: 'x',
      subject_fr: 'x',
      meta,
    });
    const cosNine = round2(
      r3CosG.reduce((a, d) => a + ((d as { ninePct?: number }).ninePct ?? 0), 0),
    );
    const expectedNine = round2(sumBase * 0.09);

    const r4 = buildTresorAvisDocumentsForSlice({
      slips: filtered.map((s) => ({
        fullName: s.fullName,
        account: s.account,
        net: s.calc.net,
        paymentMethodCode: s.paymentMethodCode,
        isContractuel: s.isContractuel,
      })),
      year,
      month,
      org,
      meta,
      mandatNo,
      mandatDate: '2026-11-30',
      subject_ar: 'x',
      subject_fr: 'x',
      paymentMode_ar: 'x',
      paymentMode_fr: 'x',
      employeesLabel_ar: 'x',
      employeesLabel_fr: 'x',
      bankLabel_ar: 'x',
      bankLabel_fr: 'x',
      channel: slice.channel,
      workerKind: slice.workerKind,
    });
    const r4Net = round2(
      (r4 ?? []).reduce((a, d) => a + d.rows.reduce((b, r) => b + r.amount, 0), 0),
    );
    const positiveNet = sum((s) => (s.calc.net > 0 ? s.calc.net : 0));
    if (!near(r4Net, positiveNet)) issues.push(`R4.net ${r4Net}!=positiveNets ${positiveNet}`);

    const r5 = buildTresorIcharDocument({
      slips: filtered.map((s) => ({ oeuvreSocial: s.oeuvreSocial })),
      year,
      month,
      org,
      meta,
      mandatNo,
      mandatDate: '2026-11-30',
      subject_ar: 'x',
      subject_fr: 'x',
      paymentMode_ar: 'x',
      paymentMode_fr: 'x',
      employeesLabel_ar: 'x',
      employeesLabel_fr: 'x',
      bankLabel_ar: 'x',
      bankLabel_fr: 'x',
    });
    const r5Os = round2((r5 as { netAmount?: number } | null)?.netAmount ?? 0);
    if (osOnly > 0 && !near(r5Os, osOnly)) issues.push(`R5.os ${r5Os}!=${osOnly}`);

    const g50 = buildDeclarationG50Document({
      year,
      month,
      org,
      ordonnateurCode: meta.ordonnateur_code,
      headcount: filtered.length,
      totalBase: sumBase,
      totalIrg: sumIrg,
      totalSs: sumSs,
      nif: meta.nif,
      quittanceNo: mandatNo,
      paymentMode: slice.channel,
      workerType: slice.workerKind,
    });

    chapters.push({
      slice: tresorSliceId(slice),
      headcount: filtered.length,
      ok: issues.length === 0,
      issues,
      sums: { sumNet, sumSs, sumIrg, sumOs, sumAf, sumSu, sumMaj, sumBase, sumGross },
      r1: { r1Net, r1Ss, r1Irg, r1Os, r1Af, r1Gross, r1EmpSs, expectedR1EmpSs },
      r2: { net: r2?.net, ss: r2?.ssEmployee, irg: r2?.irg, os: r2Os, patronal: r2Patronal },
      r3: { ss: r3Ss, patronal: r3Patronal, cosOs: r3Os, cosNinePct: cosNine, expectedNine },
      r4: { r4Net, positiveNet },
      r5: { r5Os, osOnly },
      g50: {
        totalIrg: (g50 as { totalIrg?: number } | null)?.totalIrg ?? sumIrg,
        totalBase: (g50 as { totalBase?: number } | null)?.totalBase ?? sumBase,
      },
      articles: {
        salary: wkMeta.article_salary,
        indemnity: wkMeta.article_indemnity,
        cos: meta.article_cos,
        family: meta.article_family,
        other: meta.article_other,
        ss: meta.article_ss,
      },
    });
  }

  const allSlips14100 = built.map((s) => ({
    calc: s.calc,
    paymentMethodCode: s.paymentMethodCode,
    paymentMethodLabel: s.bankLabel_ar,
    isContractuel: s.isContractuel,
  }));
  const sumAllBase = round2(built.reduce((a, s) => a + s.calc.baseImposable, 0));
  const doc14100 = buildTresorCnas14100Document({
    slips: allSlips14100,
    year,
    month,
    mandatNo: '075',
    mandatDate: '2026-11-30',
    org,
    meta,
  });
  const got14100 = round2((doc14100 as { ssEmployer?: number } | null)?.ssEmployer ?? 0);

  let hawala: Record<string, unknown> | null = null;
  try {
    const hw = buildTresorHawalaTableDocument({
      year,
      month,
      org,
      meta,
      slices: hawalaSlices,
    });
    hawala = {
      built: !!hw,
      note: '13100 maps to majoration on hawala; OS on R2 — semantic split',
      article_cos: meta.article_cos,
    };
  } catch (e) {
    hawala = { built: false, error: String(e) };
  }

  // Layer C — statute spot checks on sample
  const statuteSamples = [];
  for (const base of [25000, 40000, 61197, 80000]) {
    const ss = calculateCnas(base);
    const irg = calculateIrg(floorToTen(base - ss), 'normal');
    statuteSamples.push({
      baseImposable: base,
      ss9pct: ss,
      imposableFloor10: floorToTen(base - ss),
      irg2022: irg,
    });
  }

  // Paradox SS vs 9% of BASE_IMPOSABLE for Nov (active)
  let ss9ok = 0;
  let ss9bad = 0;
  const ss9gaps: Array<Record<string, unknown>> = [];
  for (const b of built) {
    if (b.status === '0' || !b.paper) continue;
    const tax = money(b.paper.BASE_IMPOSABLE) || money(b.paper.BRUT);
    if (tax <= 0) continue;
    const expect = round2(tax * 0.09);
    const got = money(b.paper.SS);
    if (near(expect, got, 0.1)) ss9ok += 1;
    else {
      ss9bad += 1;
      if (ss9gaps.length < 10) ss9gaps.push({ mat: b.matricule, tax, expect, got, gap: round2(got - expect) });
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    scope: { year, month, paperMonth: '112026', slips: built.length, archiveUsed, noArchive },
    layerA_archiveVsPaper: Object.fromEntries(
      Object.entries(fieldStats).map(([k, v]) => [
        k,
        { match: v.match, mismatch: v.mismatch, sampleGaps: v.gaps },
      ]),
    ),
    layerA_engineVsPaperActive: {
      net: engineVsPaper,
      fields: Object.fromEntries(
        Object.entries(engineFieldStats).map(([k, v]) => [
          k,
          { match: v.match, mismatch: v.mismatch, sampleGaps: v.gaps.slice(0, 8) },
        ]),
      ),
      missingOldSample: missingOld.slice(0, 15),
      missingNewSample: missingNew.slice(0, 15),
    },
    layerB_dossierChapters: chapters,
    layerB_group7: {
      article_ss: meta.article_ss,
      cnas14100: got14100,
      expected25pct: round2(sumAllBase * 0.25),
      ok: near(got14100, sumAllBase * 0.25),
      hawala,
    },
    layerC_statuteSpot: {
      cnasEmployeeRate: 0.09,
      cnasEmployerRate: 0.25,
      irgSamples: statuteSamples,
      paperSsVs9pctOfTaxable: { ok: ss9ok, bad: ss9bad, sampleGaps: ss9gaps },
    },
    designNotes: {
      r1EmployerSsBase: 'gross (baseImposable+AF+SU+maj) × 0.25',
      r2R3Cnas14100EmployerSsBase: 'baseImposable × 0.25',
      article13100: 'R2 ← oeuvre sociale; hawala table ← majoration (semantic split)',
      article14100: 'CNAS employeur hawala only',
      article15110: 'AF / family',
      article15130: 'other / salaire unique on hawala',
    },
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
  console.log('Wrote', outPath);
  console.log(
    JSON.stringify(
      {
        archiveFieldMismatches: Object.fromEntries(
          Object.entries(fieldStats).map(([k, v]) => [k, v.mismatch]),
        ),
        chaptersOk: chapters.every((c) => c.ok),
        chapterFails: chapters.filter((c) => !c.ok).map((c) => ({ slice: c.slice, issues: c.issues })),
        engineNetMismatch: engineVsPaper.mismatch,
        ss9: { ss9ok, ss9bad },
        ok14100: near(got14100, sumAllBase * 0.25),
      },
      null,
      2,
    ),
  );
  db.close();
}

main();
