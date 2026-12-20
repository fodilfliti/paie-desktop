/**
 * Active workers: career has poste, but Nov 2026 Paradox ICR = 0
 * (Dec recalc would add poste Nov paper did not pay).
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function pad(m: string) {
  return m.replace(/\D/g, '').padStart(6, '0');
}
function money(v: unknown): number {
  if (v == null || v === '') return 0;
  const n = Number(String(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

const exportDir = path.join(
  'c:/Users/lemsa/Documents/wilaya/paie/paie-desktop/.data/paradox-export',
);
const nov = new Map<string, Record<string, unknown>>();
for (const f of ['elements_paie.jsonl', 'historique_paie.jsonl']) {
  const p = path.join(exportDir, f);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const o = JSON.parse(line) as Record<string, unknown>;
    if (String(o.MOIS_ANNEE) !== '112026') continue;
    nov.set(pad(String(o.MATRICULE ?? '')), o);
  }
}

const db = new DatabaseSync(
  path.join(process.env.APPDATA!, 'dz.wilaya.ojordesk', 'ojordesk.db'),
  { readOnly: true },
);

const rows = db
  .prepare(
    `SELECT e.matricule, e.status_code,
            e.last_name_ar, e.first_name_ar, e.last_name_fr, e.first_name_fr,
            e.filiere_code,
            c.poste_superieur_index, c.base_index, c.echelon_index, c.category_no,
            g.name_ar AS grade_ar
     FROM employees e
     LEFT JOIN employee_career c ON c.id=(
       SELECT c2.id FROM employee_career c2
       WHERE c2.employee_id=e.id AND c2.is_deleted=0 AND c2.effective_to IS NULL
       ORDER BY c2.updated_at DESC LIMIT 1)
     LEFT JOIN ref_grade g ON g.id=c.grade_id AND g.is_deleted=0
     WHERE e.is_deleted=0 AND IFNULL(e.status_code,'1') != '0'
       AND IFNULL(c.poste_superieur_index,0) > 0
     ORDER BY e.matricule`,
  )
  .all() as Record<string, unknown>[];

type Row = {
  matricule: string;
  name_ar: string;
  name_fr: string;
  grade: string;
  filiere: string;
  poste_pts: number;
  poste_da: number;
  paper_icr: number;
  paper_net: number;
  indice: number;
  daraja: number;
};

const out: Row[] = [];
for (const r of rows) {
  const mat = pad(String(r.matricule ?? ''));
  const p = nov.get(mat);
  if (!p) continue;
  const icr = money(p.ICR);
  if (icr > 0) continue; // paper also has poste — OK
  const pts = Number(r.poste_superieur_index);
  const nameAr = `${r.last_name_ar ?? ''} ${r.first_name_ar ?? ''}`.trim();
  const nameFr = `${r.last_name_fr ?? ''} ${r.first_name_fr ?? ''}`.trim();
  out.push({
    matricule: mat,
    name_ar: nameAr || '—',
    name_fr: nameFr || '—',
    grade: String(r.grade_ar ?? '—'),
    filiere: String(r.filiere_code ?? '—'),
    poste_pts: pts,
    poste_da: pts * 45,
    paper_icr: icr,
    paper_net: money(p.NET),
    indice: Number(r.base_index ?? 0),
    daraja: Number(r.echelon_index ?? 0),
  });
}

console.log(`Count: ${out.length} (active, career poste>0, Nov ICR=0)\n`);
console.log(
  'matricule | name_ar | grade | poste_pts | poste_DA | Nov_net | indice | daraja',
);
for (const r of out) {
  console.log(
    `${r.matricule} | ${r.name_ar} | ${r.grade} | ${r.poste_pts} | ${r.poste_da} | ${r.paper_net} | ${r.indice} | ${r.daraja}`,
  );
}

const mdPath = path.join(
  'c:/Users/lemsa/Documents/wilaya/paie/_analysis',
  'false-poste-nov2026.md',
);
const lines = [
  '# Workers with career poste but Nov 2026 ICR = 0',
  '',
  'Dec recalc adds poste; Nov paper did not. Not a problem for Nov archive slips.',
  '',
  `| Matricule | Name (AR) | Grade | Poste pts | Poste DA | Nov net | Indice | درجة |`,
  `|-----------|-----------|-------|----------:|---------:|--------:|-------:|------:|`,
  ...out.map(
    (r) =>
      `| ${r.matricule} | ${r.name_ar} | ${r.grade} | ${r.poste_pts} | ${r.poste_da} | ${r.paper_net} | ${r.indice} | ${r.daraja} |`,
  ),
  '',
  `Total: **${out.length}**`,
];
fs.mkdirSync(path.dirname(mdPath), { recursive: true });
fs.writeFileSync(mdPath, lines.join('\n'), 'utf8');
console.log('\nWrote', mdPath);
db.close();
