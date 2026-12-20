/**
 * Full Trésor dossier net audit vs Paradox archive + own payslip calc.
 * Checks R1/R2/R3/R4/R5 + 14100 totals consistency per slice.
 *
 *   npx tsx scripts/_audit-dossier-nets.ts --year=2026 --month=11
 *   npx tsx scripts/_audit-dossier-nets.ts --year=2026 --month=12
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import {
  buildCnasDocuments,
  buildCosDocuments,
  buildPaieListDocuments,
  buildPayslipCalcFromArchiveLines,
  buildTresorAvisDocumentsForSlice,
  buildTresorCnas14100Document,
  buildTresorIcharDocument,
  buildTresorMandatRecap,
  calculatePayslipReference,
  calculatePrimePoste,
  CONTRACTUEL_IEP_POINT_VALUE_DA,
  DEFAULT_TRESOR_META,
  filterSlipsForTresorSlice,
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
const dbPath = path.join(process.env.APPDATA!, 'dz.wilaya.ojordesk', 'ojordesk.db');

function arg(name: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(`${name}=`));
  return hit?.slice(name.length + 1);
}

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

function mmYYYY(year: number, month: number) {
  return `${String(month).padStart(2, '0')}${year}`;
}

function loadPaper(year: number, month: number) {
  const key = mmYYYY(year, month);
  const map = new Map<string, Record<string, unknown>>();
  for (const f of ['elements_paie.jsonl', 'historique_paie.jsonl']) {
    const p = path.join(exportDir, f);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      const o = JSON.parse(line) as Record<string, unknown>;
      if (String(o.MOIS_ANNEE) !== key) continue;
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

type Built = {
  matricule: string;
  status: string;
  calc: PayslipCalcResult;
  storedNet: number;
  paperNet: number | null;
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
  source: 'archive' | 'engine';
};

function main() {
  const year = Number(arg('--year') ?? 2026);
  const month = Number(arg('--month') ?? 11);
  const paper = loadPaper(year, month);
  const db = new DatabaseSync(dbPath, { readOnly: true });

  const run = db
    .prepare(
      `SELECT id FROM payroll_runs WHERE year=? AND month=? AND is_deleted=0 LIMIT 1`,
    )
    .get(year, month) as { id: string } | undefined;
  if (!run) {
    console.error('No run', year, month);
    process.exit(1);
  }

  const rows = db
    .prepare(
      `SELECT p.id AS slip_id, p.net_enc, p.oeuvre_social_da, p.mutuelle_da,
              p.other_deduction_da, p.absence_days, p.monthly_ded_prior_year_da,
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

  const built: Built[] = [];
  let slipVsPaper = { match: 0, mismatch: 0, gaps: [] as string[] };
  let slipVsStored = { match: 0, mismatch: 0, gaps: [] as string[] };
  let archiveUsed = 0;
  let engineUsed = 0;

  for (const row of rows) {
    const mat = pad(String(row.matricule ?? ''));
    const lineRows = db
      .prepare(
        `SELECT code, amount_enc FROM payslip_lines WHERE payslip_id=? AND is_deleted=0`,
      )
      .all(row.slip_id) as { code: string; amount_enc: string | null }[];
    const lines = lineRows
      .map((l) => ({ code: l.code, amount: decode(l.amount_enc) ?? 0 }))
      .filter((l) => l.code);

    const archived = buildPayslipCalcFromArchiveLines(lines, {
      mutuelle: Number(row.mutuelle_da ?? 0),
      oeuvreSocial: Number(row.oeuvre_social_da ?? 0),
      autresPrelevements: Number(row.other_deduction_da ?? 0),
      absenceDays: Number(row.absence_days ?? 0),
    });

    let calc: PayslipCalcResult;
    let source: 'archive' | 'engine';
    if (archived) {
      calc = archived;
      source = 'archive';
      archiveUsed += 1;
    } else {
      source = 'engine';
      engineUsed += 1;
      const filiere = filiereOf(row.filiere_code as string, row.grade_ar as string);
      if (row.category_no == null || row.scale_base == null) continue;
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
      calc = calculatePayslipReference({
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
        valeurPointIep:
          filiere === 'contractuel' ? CONTRACTUEL_IEP_POINT_VALUE_DA : undefined,
      });
    }

    const storedNet = decode(row.net_enc) ?? 0;
    const p = paper.get(mat);
    const paperNet = p ? money(p.NET) : null;

    if (paperNet != null) {
      const g = round2(paperNet - calc.net);
      if (Math.abs(g) < 0.05) slipVsPaper.match += 1;
      else {
        slipVsPaper.mismatch += 1;
        if (slipVsPaper.gaps.length < 12) {
          slipVsPaper.gaps.push(`${mat} paper=${paperNet} dossierCalc=${calc.net} gap=${g}`);
        }
      }
    }

    const gs = round2(storedNet - calc.net);
    if (Math.abs(gs) < 0.05) slipVsStored.match += 1;
    else {
      slipVsStored.mismatch += 1;
      if (slipVsStored.gaps.length < 12) {
        slipVsStored.gaps.push(`${mat} stored=${storedNet} dossierCalc=${calc.net} gap=${gs}`);
      }
    }

    const isCont =
      row.filiere_code === 'contractuel' ||
      String(row.filiere_code ?? '').includes('متعاق');
    built.push({
      matricule: mat,
      status: String(row.status_code ?? ''),
      calc,
      storedNet,
      paperNet,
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
      source,
    });
  }

  console.log(`=== DOSSIER AUDIT ${year}-${String(month).padStart(2, '0')} ===`);
  console.log({
    slips: built.length,
    archiveLinesUsed: archiveUsed,
    engineFallback: engineUsed,
    paperMonth: paper.size,
  });
  console.log('Slip calc vs Paradox NET:', slipVsPaper);
  console.log('Slip calc vs stored net_enc (own):', slipVsStored);

  const meta = DEFAULT_TRESOR_META;
  const org = {
    org_name_ar: 'TEST',
    org_name_fr: 'TEST',
    direction_ar: '',
    direction_fr: '',
    address_ar: '',
    address_fr: '',
    wilaya_ar: '',
    wilaya_fr: '',
  };

  type Chap = {
    slice: string;
    headcount: number;
    sumSlipNet: number;
    r1Net: number;
    r2Net: number;
    r4Net: number;
    r3Ss: number;
    sumSs: number;
    r3Os: number;
    sumOs: number;
    r5Os: number;
    ok: boolean;
    issues: string[];
  };
  const chapters: Chap[] = [];
  const hawalaSlices: Array<{
    workerKind: 'titulaire' | 'contractuel';
    channel: 'CCP' | 'TRESOR' | 'BANKS';
    mandatNo: string;
    slips: Built[];
  }> = [];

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
      slips: filtered,
    });

    const sumSlipNet = round2(filtered.reduce((a, s) => a + s.calc.net, 0));
    const sumSs = round2(filtered.reduce((a, s) => a + s.calc.ss, 0));
    const sumOs = round2(filtered.reduce((a, s) => a + s.oeuvreSocial, 0));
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
      })),
      year,
      month,
      org: org as never,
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
    const r1Net = round2(r1Emp.reduce((a, d) => a + (d.totals?.net ?? 0), 0));
    if (Math.abs(r1Net - sumSlipNet) > 0.05) {
      issues.push(`R1 net ${r1Net} != slipSum ${sumSlipNet}`);
    }

    const r2 = buildTresorMandatRecap({
      slips: filtered.map((s) => ({
        calc: s.calc,
        paymentMethodCode: s.paymentMethodCode,
        paymentMethodLabel: s.bankLabel_ar || s.paymentMethodCode,
        isContractuel: s.isContractuel,
        oeuvreSocial: s.oeuvreSocial,
      })),
      org: org as never,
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
    const r2Net = round2(r2?.net ?? 0);
    if (Math.abs(r2Net - sumSlipNet) > 0.05) {
      issues.push(`R2 net ${r2Net} != slipSum ${sumSlipNet}`);
    }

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
      org: org as never,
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
      (r4 ?? []).reduce(
        (a, d) => a + (d.rows ?? []).reduce((b, r) => b + (r.amount ?? 0), 0),
        0,
      ),
    );
    // Avis may paginate; sum row amounts should equal nets
    if (Math.abs(r4Net - sumSlipNet) > 0.05) {
      issues.push(`R4 avis net ${r4Net} != slipSum ${sumSlipNet}`);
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
      org: org as never,
      ordonnateurCode: meta.ordonnateur_code,
      mandatNo,
      mandatDate: '2026-11-30',
      subject_ar: 'x',
      subject_fr: 'x',
      meta,
    });
    const r3Ss = round2(r3Cnas.reduce((a, d) => a + (d.ss ?? 0), 0));
    if (Math.abs(r3Ss - sumSs) > 0.05) {
      issues.push(`R3 CNAS ss ${r3Ss} != slipSs ${sumSs}`);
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
      org: org as never,
      ordonnateurCode: meta.ordonnateur_code,
      mandatNo,
      mandatDate: '2026-11-30',
      subject_ar: 'x',
      subject_fr: 'x',
    });
    const r3Os = round2(
      r3Cos.reduce((a, d) => {
        const rows = (d as { rows?: Array<{ amount?: number }> }).rows ?? [];
        return a + rows.reduce((b, r) => b + (r.amount ?? 0), 0);
      }, 0),
    );
    const osOnly = round2(
      filtered.filter((s) => s.oeuvreSocial > 0).reduce((a, s) => a + s.oeuvreSocial, 0),
    );
    if (osOnly > 0 && Math.abs(r3Os - osOnly) > 0.05) {
      issues.push(`R3 COS os ${r3Os} != osSum ${osOnly}`);
    }

    const r5 = buildTresorIcharDocument({
      slips: filtered.map((s) => ({ oeuvreSocial: s.oeuvreSocial })),
      year,
      month,
      org: org as never,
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
    if (osOnly > 0 && Math.abs(r5Os - osOnly) > 0.05) {
      issues.push(`R5 ichar OS ${r5Os} != osSum ${osOnly}`);
    }

    chapters.push({
      slice: tresorSliceId(slice),
      headcount: filtered.length,
      sumSlipNet,
      r1Net,
      r2Net,
      r4Net,
      r3Ss,
      sumSs,
      r3Os,
      sumOs,
      r5Os,
      ok: issues.length === 0,
      issues,
    });
  }

  console.log('=== DOSSIER CHAPTERS (R1 net / R2 net / R4 avis / R3 CNAS) ===');
  for (const c of chapters) {
    console.log(
      `${c.ok ? 'OK' : 'FAIL'} ${c.slice} n=${c.headcount} slipNet=${c.sumSlipNet} R1=${c.r1Net} R2=${c.r2Net} R4=${c.r4Net}` +
        (c.issues.length ? ` | ${c.issues.join('; ')}` : ''),
    );
  }

  // Group 7 — article 14100 (CNAS employeur = 25% × Σ base)
  const allFor14100 = built.map((s) => ({
    calc: s.calc,
    paymentMethodCode: s.paymentMethodCode,
    paymentMethodLabel: s.bankLabel_ar,
    isContractuel: s.isContractuel,
  }));
  const sumBase = round2(built.reduce((a, s) => a + s.calc.baseImposable, 0));
  const cnas14100 = buildTresorCnas14100Document({
    slips: allFor14100,
    year,
    month,
    mandatNo: '075',
    mandatDate: '2026-11-30',
    org: org as never,
    meta,
  });
  const expected14100 = round2(sumBase * 0.25);
  const got14100 = round2((cnas14100 as { ssEmployer?: number } | null)?.ssEmployer ?? 0);
  const ok14100 = Math.abs(got14100 - expected14100) < 0.05;
  console.log('=== ARTICLE 14100 / 13100 / 151xx (dossier meta) ===');
  console.log({
    article_ss: meta.article_ss,
    article_cos: meta.article_cos,
    article_family: meta.article_family,
    article_other: meta.article_other,
    cnas14100: got14100,
    expected25pctBase: expected14100,
    ok14100,
    nonEmptySlices: chapters.length,
    allChaptersOk: chapters.every((c) => c.ok),
  });
  void hawalaSlices;

  const active = built.filter((b) => b.status !== '0');
  const activePaperMatch = active.filter(
    (b) => b.paperNet != null && Math.abs(b.paperNet - b.calc.net) < 0.05,
  ).length;
  const activePaperTotal = active.filter((b) => b.paperNet != null).length;
  console.log('=== ACTIVE ONLY ===', {
    active: active.length,
    vsPaperMatch: activePaperMatch,
    vsPaperTotal: activePaperTotal,
    vsStoredMatch: active.filter((b) => Math.abs(b.storedNet - b.calc.net) < 0.05).length,
  });

  db.close();
}

main();
