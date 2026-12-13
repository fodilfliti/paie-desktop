/**
 * Set filière from latest Paradox slip TP + grade heuristics.
 *   - contractuel stays contractuel
 *   - TP > 0 → technique (Paradox technical indemnities)
 *   - grade تقني/أستغلال → technique (except إعلام آلي)
 *   - else administratif
 *
 *   npx tsx scripts/heal-filiere-from-paradox-tp.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { looksLikeTechniqueFiliere } from '../packages/shared/src/legacy/mapParadoxEmployee.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exportDir = path.join(ROOT, '.data', 'paradox-export');
const dbPath = path.join(process.env.APPDATA!, 'dz.wilaya.ojordesk', 'ojordesk.db');

function pad(m: string) {
  return m.replace(/\D/g, '').padStart(6, '0');
}

function money(v: unknown): number {
  if (v == null || v === '') return 0;
  const n = Number(String(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

function loadLatestTp(): Map<string, number> {
  const best = new Map<string, { mo: string; tp: number }>();
  for (const f of ['elements_paie.jsonl', 'historique_paie.jsonl']) {
    const p = path.join(exportDir, f);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      const o = JSON.parse(line) as Record<string, unknown>;
      const mat = pad(String(o.MATRICULE ?? ''));
      if (!mat || mat === '000000') continue;
      const mo = String(o.MOIS_ANNEE ?? '');
      const prev = best.get(mat);
      if (!prev || mo > prev.mo) best.set(mat, { mo, tp: money(o.TP) });
    }
  }
  return new Map([...best].map(([m, v]) => [m, v.tp]));
}

function main() {
  const dry = process.argv.includes('--dry-run');
  const tpByMat = loadLatestTp();
  if (!dry) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(dbPath, `${dbPath}.bak-filiere-tp-${stamp}`);
    console.log('Backup ok');
  }
  const db = new DatabaseSync(dbPath);
  const now = new Date().toISOString();
  const rows = db
    .prepare(
      `SELECT e.id, e.matricule, e.filiere_code, g.name_ar, g.name_fr
       FROM employees e
       LEFT JOIN employee_career c ON c.id=(
         SELECT c2.id FROM employee_career c2
         WHERE c2.employee_id=e.id AND c2.is_deleted=0 AND c2.effective_to IS NULL
         ORDER BY c2.updated_at DESC LIMIT 1)
       LEFT JOIN ref_grade g ON g.id=c.grade_id AND g.is_deleted=0
       WHERE e.is_deleted=0`,
    )
    .all() as {
    id: string;
    matricule: string;
    filiere_code: string | null;
    name_ar: string | null;
    name_fr: string | null;
  }[];

  let n = 0;
  for (const r of rows) {
    if (r.filiere_code === 'contractuel') continue;
    const tp = tpByMat.get(pad(r.matricule)) ?? 0;
    const want =
      tp > 0 || looksLikeTechniqueFiliere(r.name_ar, r.name_fr)
        ? 'technique'
        : 'administratif';
    const have = r.filiere_code === 'technique' ? 'technique' : 'administratif';
    if (want === have) continue;
    console.log(`${r.matricule}: ${have} → ${want} (tp=${tp}, ${r.name_ar})`);
    if (!dry) {
      db.prepare(
        `UPDATE employees SET filiere_code=?, updated_at=?, is_synced=0 WHERE id=?`,
      ).run(want, now, r.id);
    }
    n += 1;
  }
  console.log(dry ? `Dry-run: ${n}` : `Updated ${n}`);
  db.close();
}

main();
