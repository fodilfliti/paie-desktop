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

const db = new DatabaseSync(
  path.join(process.env.APPDATA!, 'dz.wilaya.ojordesk', 'ojordesk.db'),
  { readOnly: true },
);

const allPostes = db
  .prepare(
    'SELECT name_ar, points, scale_code, legacy_id FROM ref_poste_superieur WHERE is_deleted=0 ORDER BY points',
  )
  .all() as { name_ar: string; points: number; scale_code: string; legacy_id: number }[];

console.log('All ref postes:');
for (const p of allPostes) {
  console.log(`  ${p.points} pts (${p.scale_code}) legacy=${p.legacy_id} → ${p.name_ar}`);
}

const exportDir = path.join(
  'c:/Users/lemsa/Documents/wilaya/paie/paie-desktop/.data/paradox-export',
);
function loadJsonl(name: string) {
  const p = path.join(exportDir, name);
  if (!fs.existsSync(p)) return [];
  return fs
    .readFileSync(p, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Record<string, unknown>);
}

const mats = new Set(['031095', '031331', '031336']);
const slips = [
  ...loadJsonl('elements_paie.jsonl'),
  ...loadJsonl('historique_paie.jsonl'),
];

console.log('\nICR history (any month with ICR>0):');
for (const m of mats) {
  const rows = slips
    .filter((s) => pad(String(s.MATRICULE ?? '')) === m && money(s.ICR) > 0)
    .map((s) => ({
      mois: String(s.MOIS_ANNEE),
      icr: money(s.ICR),
      pts: Math.round(money(s.ICR) / 45),
      cd_f: s.CD_FONCTION,
      net: money(s.NET),
    }))
    .sort((a, b) => a.mois.localeCompare(b.mois));
  console.log(m, rows.length ? rows.slice(-5) : 'never ICR>0');
}

// nearest official poste by points
const career = db.prepare(
  `SELECT e.matricule, e.last_name_ar, e.first_name_ar, g.name_ar AS grade,
          c.poste_superieur_index
   FROM employees e
   LEFT JOIN employee_career c ON c.id=(
     SELECT c2.id FROM employee_career c2
     WHERE c2.employee_id=e.id AND c2.is_deleted=0 AND c2.effective_to IS NULL
     ORDER BY c2.updated_at DESC LIMIT 1)
   LEFT JOIN ref_grade g ON g.id=c.grade_id AND g.is_deleted=0
   WHERE e.matricule=?`,
);

console.log('\nSummary:');
for (const m of ['031095', '031331', '031336']) {
  const r = career.get(m) as Record<string, unknown>;
  const pts = Number(r.poste_superieur_index);
  const exact = allPostes.filter((p) => p.points === pts);
  const nearest = [...allPostes].sort(
    (a, b) => Math.abs(a.points - pts) - Math.abs(b.points - pts),
  )[0];
  console.log({
    matricule: m,
    name: `${r.last_name_ar} ${r.first_name_ar}`,
    grade: r.grade,
    poste_pts: pts,
    poste_name_exact: exact.map((p) => `${p.name_ar} [${p.scale_code}]`).join(' | ') || '— none in catalog —',
    nearest: nearest
      ? `${nearest.name_ar} (${nearest.points} pts, ${nearest.scale_code})`
      : null,
  });
}
db.close();
