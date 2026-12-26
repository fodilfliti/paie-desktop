/**
 * Move Paradox RETENUES (absence days) out of payslips.other_deduction_da.
 *
 * The old import stored RETENUES + SOLIDARITE in اقتطاع ش and left absence_days at 0.
 * RETENUES is a day count (0–30). SOLIDARITE stays in other_deduction_da.
 *
 * January 2027 is left unchanged — that month was already corrected by hand.
 *
 *   npx tsx scripts/heal-retenues-days.ts
 *
 * Close OjorDesk first. Reads the last Paradox dump in .data/paradox-export/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { dedupeParadoxPaieRows } from '../packages/shared/src/legacy/mapParadoxPayslip';
import type { ParadoxPaieRow } from '../packages/shared/src/legacy/paradoxTypes';
import { parseSettlementMoisAnnee } from '../packages/shared/src/payroll/settlementDecompte';
import { parseMoney } from '../packages/shared/src/legacy/sql';

const SKIP_YEAR = 2027;
const SKIP_MONTH = 1;

function readJsonl(file: string): ParadoxPaieRow[] {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as ParadoxPaieRow);
}

function matriculeKey(raw: unknown): string {
  return String(raw ?? '').trim();
}

const exportDir = path.join(process.cwd(), '.data', 'paradox-export');
const hist = readJsonl(path.join(exportDir, 'historique_paie.jsonl')).map((r) => ({
  ...r,
  _source: 'historique' as const,
}));
const elements = readJsonl(path.join(exportDir, 'elements_paie.jsonl')).map((r) => ({
  ...r,
  _source: 'elements' as const,
}));
if (hist.length === 0 && elements.length === 0) {
  console.error('No Paradox dump in .data/paradox-export. Run dump_paradox.py first.');
  process.exit(1);
}

const rows = dedupeParadoxPaieRows([...hist, ...elements]);
const dbPath = path.join(process.env.APPDATA ?? '', 'dz.wilaya.ojordesk', 'ojordesk.db');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupPath = `${dbPath}.bak-retenues-days-${stamp}`;
fs.copyFileSync(dbPath, backupPath);
console.log('Backup', backupPath);
const db = new DatabaseSync(dbPath);

const employees = db
  .prepare(`SELECT id, matricule FROM employees WHERE is_deleted=0`)
  .all() as { id: string; matricule: string }[];
const empByMat = new Map(employees.map((e) => [String(e.matricule).trim(), e.id]));

const findSlip = db.prepare(`
  SELECT ps.id, ps.absence_days, ps.other_deduction_da
  FROM payslips ps
  JOIN payroll_runs pr ON pr.id = ps.run_id
  WHERE ps.employee_id = ? AND pr.year = ? AND pr.month = ?
    AND ps.is_deleted = 0 AND pr.is_deleted = 0
`);
const updateSlip = db.prepare(`
  UPDATE payslips
  SET absence_days = ?, other_deduction_da = ?, updated_at = ?, is_synced = 0
  WHERE id = ?
`);

const now = new Date().toISOString();
let updated = 0;
let skippedJan = 0;
let missing = 0;
let unchanged = 0;

db.exec('BEGIN');
try {
  for (const row of rows) {
    const mat = matriculeKey(row.MATRICULE);
    const mois = parseSettlementMoisAnnee(String(row.MOIS_ANNEE ?? ''));
    if (!mat || !mois) continue;
    if (mois.year === SKIP_YEAR && mois.month === SKIP_MONTH) {
      skippedJan += 1;
      continue;
    }
    const employeeId = empByMat.get(mat);
    if (!employeeId) {
      missing += 1;
      continue;
    }
    const slip = findSlip.get(employeeId, mois.year, mois.month) as
      | { id: string; absence_days: number; other_deduction_da: number }
      | undefined;
    if (!slip) {
      missing += 1;
      continue;
    }
    const days = Math.min(30, Math.max(0, Math.round(parseMoney(row.RETENUES))));
    const solidarity = Math.max(0, parseMoney(row.SOLIDARITE));
    if (
      Number(slip.absence_days) === days &&
      Math.abs(Number(slip.other_deduction_da) - solidarity) < 0.001
    ) {
      unchanged += 1;
      continue;
    }
    updateSlip.run(days, solidarity, now, slip.id);
    updated += 1;
  }
  db.exec('COMMIT');
} catch (err) {
  db.exec('ROLLBACK');
  throw err;
}

console.log(
  JSON.stringify(
    { updated, unchanged, skippedJan, missing, rows: rows.length, db: dbPath },
    null,
    2,
  ),
);
