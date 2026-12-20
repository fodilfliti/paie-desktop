import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function pad(m: string) {
  return String(m).replace(/\D/g, '').padStart(6, '0');
}
function money(v: unknown): number {
  if (v == null || v === '') return 0;
  const n = Number(String(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}
function decodeNet(enc: string | null): number {
  if (!enc) return 0;
  if (enc.startsWith('dev:')) {
    try {
      return Number(atob(enc.slice(4))) || 0;
    } catch {
      return 0;
    }
  }
  return Number(enc) || 0;
}

const db = new DatabaseSync(
  path.join(process.env.APPDATA!, 'dz.wilaya.ojordesk', 'ojordesk.db'),
  { readOnly: true },
);

const rows = db
  .prepare(
    `SELECT e.matricule, e.status_code, e.last_name_ar, e.first_name_ar,
            e.employment_type, e.filiere_code, pm.code AS pm,
            p.net_enc, p.gross_enc
     FROM payslips p
     JOIN payroll_runs r ON r.id=p.run_id
     JOIN employees e ON e.id=p.employee_id
     LEFT JOIN ref_payment_method pm ON pm.id=e.payment_method_id
     WHERE r.year=2026 AND r.month=12 AND p.is_deleted=0 AND e.is_deleted=0
       AND IFNULL(e.status_code,'1')='0'
       AND UPPER(IFNULL(pm.code,''))='CCP'
     ORDER BY e.matricule`,
  )
  .all() as Record<string, unknown>[];

console.log('Archived CCP on Dec 2026 slips:', rows.length);
for (const r of rows) {
  const cont =
    String(r.employment_type ?? '')
      .toLowerCase()
      .includes('contract') ||
    String(r.filiere_code ?? '').toLowerCase() === 'contractuel';
  console.log(
    `${r.matricule} ${r.last_name_ar} ${r.first_name_ar} | ${cont ? 'cont' : 'tit'} | net=${decodeNet(String(r.net_enc ?? ''))}`,
  );
}

// Paradox paper for same mats
const exportDir = path.join(
  'c:/Users/lemsa/Documents/wilaya/paie/paie-desktop/.data/paradox-export',
);
const paper = new Map<string, number>();
for (const f of ['elements_paie.jsonl', 'historique_paie.jsonl']) {
  const p = path.join(exportDir, f);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const o = JSON.parse(line) as Record<string, unknown>;
    if (String(o.MOIS_ANNEE) !== '122026') continue;
    paper.set(pad(String(o.MATRICULE ?? '')), money(o.NET));
  }
}
console.log('\nParadox Dec 2026 NET for those mats:');
let paid = 0;
let zero = 0;
for (const r of rows) {
  const mat = pad(String(r.matricule));
  const net = paper.get(mat) ?? null;
  if (net == null) console.log(`  ${mat} NOT in Paradox Dec`);
  else {
    console.log(`  ${mat} paper NET=${net}`);
    if (net > 0) paid += 1;
    else zero += 1;
  }
}
console.log({ paidInParadoxDec: paid, zeroOrMissing: zero });

const listPath = path.join(
  'c:/Users/lemsa/Documents/wilaya/paie/paie-desktop/scripts/paradox-import/archive-matricules-2026.txt',
);
const listed = new Set(
  fs
    .readFileSync(listPath, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map(pad),
);
console.log(
  'All on archive list?',
  rows.every((r) => listed.has(pad(String(r.matricule)))),
);

db.close();
