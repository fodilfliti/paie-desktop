/**
 * Recalculate a payroll month with current career + filière + adj (OS/mutuelle).
 * Keeps imported archive months intact unless you pass that year/month.
 *
 *   npx tsx scripts/recalc-month.ts --year=2026 --month=12
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  buildCalcPayslipLines,
  brutComptable,
  calculatePayslipReference,
  calculatePrimePoste,
  CONTRACTUEL_IEP_POINT_VALUE_DA,
  isMarriedForAllowances,
  isSingleForAllowances,
  liveCareerJoinSql,
  payFieldSql,
  payrollSnapshotJoinSql,
  resolvePayIndices,
  type CategoryScaleRow,
  type Filiere,
} from '../packages/shared/src/index.ts';
import { looksLikeTechniqueFiliere } from '../packages/shared/src/legacy/mapParadoxEmployee.ts';

function arg(name: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(`${name}=`));
  return hit?.slice(name.length + 1);
}

function filiereOf(code: string | null, gradeAr: string | null): Filiere {
  if (code === 'contractuel') return 'contractuel';
  if (code === 'technique' || looksLikeTechniqueFiliere(gradeAr)) return 'technique';
  return 'administratif';
}

function main() {
  const year = Number(arg('--year') ?? 2026);
  const month = Number(arg('--month') ?? 12);
  const dry = process.argv.includes('--dry-run');
  const dbPath = path.join(process.env.APPDATA!, 'dz.wilaya.ojordesk', 'ojordesk.db');
  if (!dry) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(dbPath, `${dbPath}.bak-recalc-${year}-${month}-${stamp}`);
    console.log('Backup ok');
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout = 120000');
  const now = new Date().toISOString();
  const run = db
    .prepare(
      `SELECT id, status FROM payroll_runs WHERE year=? AND month=? AND is_deleted=0 LIMIT 1`,
    )
    .get(year, month) as { id: string; status: string } | undefined;
  if (!run) {
    console.error('No run for', year, month);
    process.exit(1);
  }

  const slips = db
    .prepare(
      `SELECT p.id AS slip_id, p.employee_id, p.absence_days, p.mutuelle_da,
              p.oeuvre_social_da, p.other_deduction_da,
              e.matricule, ${payFieldSql('filiere_code')} AS filiere_code,
              ${payFieldSql('marital_status')} AS marital_status,
              ${payFieldSql('children_count')} AS children_count,
              ${payFieldSql('children_over_10')} AS children_over_10,
              ${payFieldSql('spouse_unemployed')} AS spouse_unemployed,
              ${payFieldSql('is_handicapped')} AS is_handicapped, e.status_code,
              ${payFieldSql('category_no')} AS category_no,
              ${payFieldSql('echelon')} AS echelon,
              ${payFieldSql('base_index')} AS base_index,
              ${payFieldSql('echelon_index')} AS echelon_index,
              ${payFieldSql('poste_superieur_index')} AS poste_superieur_index,
              g.name_ar AS grade_ar,
              s.base_index AS scale_base, s.e1,s.e2,s.e3,s.e4,s.e5,s.e6,s.e7,s.e8,s.e9,s.e10,s.e11,s.e12
       FROM payslips p
       JOIN employees e ON e.id=p.employee_id AND e.is_deleted=0
       ${liveCareerJoinSql('e', 'c')}
       ${payrollSnapshotJoinSql('e', 'snap')}
       LEFT JOIN ref_grade g ON g.id=${payFieldSql('grade_id')} AND g.is_deleted=0
       LEFT JOIN ref_category_scale s ON s.category_no=${payFieldSql('category_no')} AND s.is_deleted=0
       WHERE p.run_id=? AND p.is_deleted=0`,
    )
    .all(run.id) as Record<string, unknown>[];

  let n = 0;
  const samples: Array<Record<string, unknown>> = [];
  if (!dry) db.exec('BEGIN IMMEDIATE');
  try {
  for (const row of slips) {
    if (String(row.status_code) === '0') continue;
    if (row.category_no == null || row.scale_base == null) {
      console.warn('skip no career', row.matricule);
      continue;
    }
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
    const filiere = filiereOf(row.filiere_code as string, row.grade_ar as string);
    const calc = calculatePayslipReference({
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
      valeurPointIep: filiere === 'contractuel' ? CONTRACTUEL_IEP_POINT_VALUE_DA : undefined,
    });

    if (['031418', '031301', '030750', '031348'].includes(String(row.matricule))) {
      samples.push({
        mat: row.matricule,
        filiere,
        net: calc.net,
        ira: calc.indemnities.ira,
        isaa: calc.indemnities.isaa,
        os: row.oeuvre_social_da,
      });
    }

    if (!dry) {
      const slipId = String(row.slip_id);
      db.prepare(
        `UPDATE payslips SET
          base_salary_enc=?, iep_enc=?, gross_enc=?, ss_enc=?, taxable_enc=?, irg_enc=?, net_enc=?,
          updated_at=?, is_synced=0
         WHERE id=?`,
      ).run(
        String(calc.sb),
        String(calc.iep),
        String(brutComptable(calc)),
        String(calc.ss),
        String(calc.imposable),
        String(calc.irg),
        String(calc.net),
        now,
        slipId,
      );
      db.prepare(`DELETE FROM payslip_lines WHERE payslip_id=?`).run(slipId);
      const lines = buildCalcPayslipLines(calc);
      const ins = db.prepare(
        `INSERT INTO payslip_lines (
          id, payslip_id, line_kind, allowance_type_id, code, label_ar, label_fr,
          amount_enc, sort_order, created_at, updated_at, is_deleted, is_synced
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,0,0)`,
      );
      for (const line of lines) {
        if (line.amount === 0 && !['SB', 'IEP', 'CNAS', 'IRG', 'NET'].includes(line.code)) {
          continue;
        }
        const id = `rcl-${slipId}-${line.code}`.replace(/[^a-zA-Z0-9_-]/g, '_');
        ins.run(
          id,
          slipId,
          line.line_kind,
          null,
          line.code,
          line.label_ar,
          line.label_fr,
          String(line.amount),
          line.sort_order,
          now,
          now,
        );
      }
    }
    n += 1;
  }

  if (!dry) {
    db.prepare(
      `UPDATE payroll_runs SET status='calculated', updated_at=?, is_synced=0 WHERE id=?`,
    ).run(now, run.id);
    db.exec('COMMIT');
  }
  console.log({ year, month, recalculated: n, dry, samples });
  } catch (e) {
    if (!dry) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* ignore */
      }
    }
    throw e;
  }
  db.close();
}

main();
