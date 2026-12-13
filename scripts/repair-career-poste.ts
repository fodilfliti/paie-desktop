/**
 * Align employee_career.poste_superieur_index with current truth:
 *   latest Paradox slip ICR → round/45; else CD_FONCTION; else NULL.
 * Clears stale points from old-year ICR (e.g. 031336 had 76 from 2012).
 *
 *   npx tsx scripts/repair-career-poste.ts --dry-run
 *   npx tsx scripts/repair-career-poste.ts
 *   npx tsx scripts/repair-career-poste.ts --matricule 031336
 */
import fs from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  buildCareerPosteSyncOps,
  type PosteSyncPaieRow,
  type PosteSyncPersonnelRow,
} from '../packages/shared/src/legacy/healCareerPoste.ts';

function appDbPath(): string {
  const appdata = process.env.APPDATA ?? path.join(homedir(), 'AppData', 'Roaming');
  return path.join(appdata, 'dz.wilaya.ojordesk', 'ojordesk.db');
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return undefined;
}

function loadJsonl(filePath: string): Record<string, unknown>[] {
  if (!fs.existsSync(filePath)) return [];
  return fs
    .readFileSync(filePath, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Record<string, unknown>);
}

function pad(m: string): string {
  return m.replace(/\D/g, '').padStart(6, '0');
}

function main() {
  const dry = process.argv.includes('--dry-run');
  const onlyMat = arg('--matricule')?.trim();
  const exportDir =
    arg('--export-dir') ??
    path.join(process.cwd(), '.data', 'paradox-export');
  const dbPath = appDbPath();
  if (!fs.existsSync(dbPath)) {
    console.error('DB not found:', dbPath);
    process.exit(1);
  }

  const personnelRaw = loadJsonl(path.join(exportDir, 'personnel.jsonl'));
  const paieRaw = [
    ...loadJsonl(path.join(exportDir, 'elements_paie.jsonl')),
    ...loadJsonl(path.join(exportDir, 'historique_paie.jsonl')),
  ];
  if (!personnelRaw.length || !paieRaw.length) {
    console.error('Need paradox export at', exportDir);
    process.exit(1);
  }

  let personnel = personnelRaw as PosteSyncPersonnelRow[];
  let paie = paieRaw as PosteSyncPaieRow[];
  if (onlyMat) {
    const m = pad(onlyMat);
    personnel = personnel.filter((p) => pad(String(p.MATRICULE ?? '')) === m);
    paie = paie.filter((p) => pad(String(p.MATRICULE ?? '')) === m);
  }

  if (!dry) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(dbPath, `${dbPath}.bak-career-poste-${stamp}`);
    console.log('Backup ok');
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout = 60000');
  const idByMat = new Map<string, string>();
  const oldPts = new Map<string, number | null>();
  for (const row of db
    .prepare(
      `SELECT e.id, e.matricule, c.poste_superieur_index AS pts
       FROM employees e
       LEFT JOIN employee_career c ON c.employee_id=e.id AND c.is_deleted=0
         AND c.effective_to IS NULL
       WHERE e.is_deleted=0`,
    )
    .all() as { id: string; matricule: string; pts: number | null }[]) {
    const m = pad(row.matricule);
    idByMat.set(m, row.id);
    oldPts.set(m, row.pts);
  }

  const now = new Date().toISOString();
  const ops = buildCareerPosteSyncOps(
    personnel,
    paie,
    (mat) => idByMat.get(mat) ?? null,
    now,
  );

  let changed = 0;
  let same = 0;
  let cleared = 0;
  if (!dry) db.exec('BEGIN IMMEDIATE');
  try {
    for (const op of ops) {
      if (op.kind !== 'exec') continue;
      const m = op.sql.match(/employee_id='([^']+)'/);
      const ptsM = op.sql.match(/poste_superieur_index=(NULL|\d+)/);
      if (!m || !ptsM) continue;
      const empId = m[1]!;
      const mat =
        [...idByMat.entries()].find(([, id]) => id === empId)?.[0] ?? empId;
      const newPts = ptsM[1] === 'NULL' ? null : Number(ptsM[1]);
      const old = oldPts.get(mat) ?? null;
      if (Number(old ?? 0) === Number(newPts ?? 0)) {
        same += 1;
        continue;
      }
      console.log(
        `${mat}: poste ${old ?? 'null'} → ${newPts ?? 'null'}`,
      );
      if (newPts == null && Number(old ?? 0) > 0) cleared += 1;
      if (!dry) db.exec(op.sql);
      changed += 1;
    }
    if (!dry) db.exec('COMMIT');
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

  console.log(
    dry
      ? `Dry-run: would change ${changed} (cleared ${cleared}), unchanged ${same}`
      : `Updated ${changed} (cleared ${cleared}), unchanged ${same}`,
  );
  db.close();
}

main();
