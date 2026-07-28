/**
 * One-shot generator: CSV seeds → 003_seed_from_paie_new.sql
 * Run: node scripts/generate-003-from-csv.js
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '../../../..'); // wilaya/paie
const dir = path.join(root, '_analysis', 'seeds_from_paie_new');
const out = path.join(__dirname, '..', 'db', 'migrations', '003_seed_from_paie_new.sql');

function parseCsv(text) {
  const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const headers = lines[0].split(',');
  return lines.slice(1).filter(Boolean).map((line) => {
    const cols = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQ = !inQ;
        continue;
      }
      if (ch === ',' && !inQ) {
        cols.push(cur);
        cur = '';
        continue;
      }
      cur += ch;
    }
    cols.push(cur);
    const o = {};
    headers.forEach((h, i) => {
      o[h] = (cols[i] ?? '').trim();
    });
    return o;
  });
}

const esc = (s) => {
  if (s == null || s === '') return 'NULL';
  return `'${String(s).replace(/'/g, "''")}'`.replace(/`/g, "'");
};

const uuid = (prefix, n) => `'${prefix}-${String(n).padStart(12, '0')}'`;

const cats = parseCsv(fs.readFileSync(path.join(dir, 't_categorie.csv'), 'utf8'));
const catsOld = parseCsv(fs.readFileSync(path.join(dir, 't_categorie_ancienne.csv'), 'utf8'));
const grades = parseCsv(fs.readFileSync(path.join(dir, 't_grade.csv'), 'utf8'));
const banks = parseCsv(fs.readFileSync(path.join(dir, 't_banque.csv'), 'utf8'));
const posts = parseCsv(fs.readFileSync(path.join(dir, 't_poste.csv'), 'utf8'));
const services = parseCsv(fs.readFileSync(path.join(dir, 'services.csv'), 'utf8'));
const ps = parseCsv(fs.readFileSync(path.join(dir, 't_ps.csv'), 'utf8'));
const psAlt = parseCsv(fs.readFileSync(path.join(dir, 't_ps_.csv'), 'utf8'));

const filiere = (t) => {
  if ((t || '').includes('تقني')) return 'technique';
  if ((t || '').includes('إداري')) return 'administratif';
  return null;
};

const sql = [];
sql.push('-- Migration 003: reference seeds from SQL Server personnel (paie_new)');
sql.push('-- Categories, grades, banks (delta), services, posts, poste superieur');
sql.push('-- No employee/payslip PII. valeur du point confirmed = 45.');
sql.push('');
sql.push('PRAGMA foreign_keys = ON;');
sql.push('');
sql.push('CREATE TABLE IF NOT EXISTS ref_category_scale_ancienne (');
sql.push('  id TEXT PRIMARY KEY,');
sql.push('  category_no INTEGER NOT NULL UNIQUE,');
sql.push('  base_index INTEGER NOT NULL,');
sql.push('  e1 INTEGER, e2 INTEGER, e3 INTEGER, e4 INTEGER,');
sql.push('  e5 INTEGER, e6 INTEGER, e7 INTEGER, e8 INTEGER,');
sql.push('  e9 INTEGER, e10 INTEGER, e11 INTEGER, e12 INTEGER,');
sql.push('  created_at TEXT NOT NULL,');
sql.push('  updated_at TEXT NOT NULL,');
sql.push('  is_deleted INTEGER NOT NULL DEFAULT 0,');
sql.push('  is_synced INTEGER NOT NULL DEFAULT 0');
sql.push(');');
sql.push('');
sql.push('CREATE TABLE IF NOT EXISTS ref_post (');
sql.push('  id TEXT PRIMARY KEY,');
sql.push('  name_ar TEXT NOT NULL,');
sql.push('  name_fr TEXT,');
sql.push('  category_no INTEGER,');
sql.push('  filiere_code TEXT,');
sql.push('  legacy_id INTEGER,');
sql.push('  created_at TEXT NOT NULL,');
sql.push('  updated_at TEXT NOT NULL,');
sql.push('  is_deleted INTEGER NOT NULL DEFAULT 0,');
sql.push('  is_synced INTEGER NOT NULL DEFAULT 0');
sql.push(');');
sql.push('');
sql.push('CREATE TABLE IF NOT EXISTS ref_poste_superieur (');
sql.push('  id TEXT PRIMARY KEY,');
sql.push('  name_ar TEXT NOT NULL,');
sql.push('  points INTEGER NOT NULL,');
sql.push('  scale_code TEXT NOT NULL,');
sql.push('  legacy_id INTEGER,');
sql.push('  created_at TEXT NOT NULL,');
sql.push('  updated_at TEXT NOT NULL,');
sql.push('  is_deleted INTEGER NOT NULL DEFAULT 0,');
sql.push('  is_synced INTEGER NOT NULL DEFAULT 0');
sql.push(');');
sql.push('');
sql.push('CREATE INDEX IF NOT EXISTS idx_ref_post_category ON ref_post(category_no);');
sql.push('CREATE INDEX IF NOT EXISTS idx_ref_ps_scale ON ref_poste_superieur(scale_code);');
sql.push('');

sql.push(
  'INSERT OR IGNORE INTO ref_category_scale (id, category_no, base_index, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12, created_at, updated_at) VALUES',
);
sql.push(
  cats
    .map((r) => {
      const id = uuid('aaaaaaaa-aaaa-4aaa-8aaa', Number(r.categorie));
      return `(${[id, r.categorie, r.point, r.e_1, r.e_2, r.e_3, r.e_4, r.e_5, r.e_6, r.e_7, r.e_8, r.e_9, r.e_10, r.e_11, r.e_12, "datetime('now')", "datetime('now')"].join(', ')})`;
    })
    .join(',\n') + ';',
);
sql.push('');

sql.push(
  'INSERT OR IGNORE INTO ref_category_scale_ancienne (id, category_no, base_index, e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12, created_at, updated_at) VALUES',
);
sql.push(
  catsOld
    .map((r) => {
      const id = uuid('aaaaaaaa-aaaa-4aaa-9aaa', Number(r.categorie));
      return `(${[id, r.categorie, r.point, r.e_1, r.e_2, r.e_3, r.e_4, r.e_5, r.e_6, r.e_7, r.e_8, r.e_9, r.e_10, r.e_11, r.e_12, "datetime('now')", "datetime('now')"].join(', ')})`;
    })
    .join(',\n') + ';',
);
sql.push('');

sql.push('INSERT OR IGNORE INTO ref_grade (id, code, name_ar, name_fr, created_at, updated_at) VALUES');
sql.push(
  grades
    .map((r) => {
      const id = uuid('bbbbbbbb-bbbb-4bbb-8bbb', Number(r.id));
      const code = esc(`G${String(r.id).padStart(2, '0')}`);
      const fr = r.grade_fr ? esc(r.grade_fr) : 'NULL';
      return `(${[id, code, esc(r.grade_ar), fr, "datetime('now')", "datetime('now')"].join(', ')})`;
    })
    .join(',\n') + ';',
);
sql.push('');

const knownPm = new Set(['CCP', 'BEA', 'BDL', 'BNA', 'CNEP']);
const pmIds = {
  CCP: '77777777-7777-4777-8777-777777777701',
  BEA: '77777777-7777-4777-8777-777777777702',
  BDL: '77777777-7777-4777-8777-777777777703',
  BNA: '77777777-7777-4777-8777-777777777704',
  CNEP: '77777777-7777-4777-8777-777777777705',
};
const newPmMeta = {
  CPA: { ar: 'القرض الشعبي الجزائري', fr: 'CPA', n: 11 },
  BADR: { ar: 'بنك الفلاحة والتنمية الريفية', fr: 'BADR', n: 12 },
  TRUST: { ar: 'ترست بنك', fr: 'Trust Bank', n: 13 },
  SG: { ar: 'سوسيتي جنرال الجزائر', fr: 'Société Générale', n: 14 },
  AGB: { ar: 'بنك الخليج الجزائر', fr: 'AGB', n: 15 },
  TRESOR: { ar: 'الخزينة', fr: 'Trésor', n: 16 },
};

const newPmRows = [];
const bankRows = [];
for (const r of banks) {
  const code = r.abr_fr;
  const legacy = r.id;
  if (knownPm.has(code)) {
    sql.push(
      `UPDATE ref_bank SET legacy_code = '${legacy}', abr_ar = ${esc(r.abr_ar)} WHERE code = '${code}' AND (legacy_code IS NULL OR legacy_code = '');`,
    );
    continue;
  }
  const meta = newPmMeta[code] || { ar: r.abr_ar, fr: code, n: 20 + Number(legacy) };
  const pmId = `77777777-7777-4777-8777-7777777777${String(meta.n).padStart(2, '0')}`;
  const isTransfer = code === 'TRESOR' ? 0 : 1;
  newPmRows.push(
    `('${pmId}', '${code}', ${esc(meta.ar)}, ${esc(meta.fr)}, ${esc(r.abr_ar)}, ${isTransfer}, datetime('now'), datetime('now'))`,
  );
  const bankId = `88888888-8888-4888-8888-8888888888${String(meta.n).padStart(2, '0')}`;
  bankRows.push(
    `('${bankId}', '${code}', ${esc(r.abr_ar)}, ${esc(code)}, NULL, '${pmId}', '${legacy}', datetime('now'), datetime('now'))`,
  );
}
sql.push('');
if (newPmRows.length) {
  sql.push(
    'INSERT OR IGNORE INTO ref_payment_method (id, code, name_ar, name_fr, legacy_ar_abbr, is_bank_transfer, created_at, updated_at) VALUES',
  );
  sql.push(newPmRows.join(',\n') + ';');
  sql.push('');
}
if (bankRows.length) {
  sql.push(
    'INSERT OR IGNORE INTO ref_bank (id, code, abr_ar, abr_fr, default_account, payment_method_id, legacy_code, created_at, updated_at) VALUES',
  );
  sql.push(bankRows.join(',\n') + ';');
  sql.push('');
}

sql.push('INSERT OR IGNORE INTO ref_service (id, name_ar, name_fr, created_at, updated_at) VALUES');
sql.push(
  services
    .map((r) => {
      const id = uuid('cccccccc-cccc-4ccc-8ccc', Number(r.id));
      return `(${[id, esc(r.nom), esc(r.nom), "datetime('now')", "datetime('now')"].join(', ')})`;
    })
    .join(',\n') + ';',
);
sql.push('');

sql.push(
  'INSERT OR IGNORE INTO ref_post (id, name_ar, name_fr, category_no, filiere_code, legacy_id, created_at, updated_at) VALUES',
);
sql.push(
  posts
    .map((r) => {
      const id = uuid('dddddddd-dddd-4ddd-8ddd', Number(r.id));
      const f = filiere(r.type_poste);
      return `(${[id, esc(r.poste), 'NULL', r.categorie || 'NULL', f ? esc(f) : 'NULL', r.id, "datetime('now')", "datetime('now')"].join(', ')})`;
    })
    .join(',\n') + ';',
);
sql.push('');

function psRows(rows, scale, prefix) {
  return rows
    .filter((r) => r.ps && r.ps !== '---')
    .map((r) => {
      const id = uuid(prefix, Number(r.id));
      return `(${[id, esc(r.ps), Number(r.point), esc(scale), r.id, "datetime('now')", "datetime('now')"].join(', ')})`;
    });
}

sql.push(
  'INSERT OR IGNORE INTO ref_poste_superieur (id, name_ar, points, scale_code, legacy_id, created_at, updated_at) VALUES',
);
sql.push(
  [
    ...psRows(ps, 'current', 'eeeeeeee-eeee-4eee-8eee'),
    ...psRows(psAlt, 'ancienne', 'eeeeeeee-eeee-4eee-9eee'),
  ].join(',\n') + ';',
);
sql.push('');

sql.push(
  "INSERT OR IGNORE INTO app_settings (id, key, value_plain, created_at, updated_at) VALUES",
);
sql.push(
  "('99999999-9999-4999-8999-999999999910', 'seeds_paie_new_version', '003', datetime('now'), datetime('now'));",
);
sql.push('');

fs.writeFileSync(out, sql.join('\n'), 'utf8');
console.log('Wrote', out);
console.log({
  cats: cats.length,
  grades: grades.length,
  newBanks: bankRows.length,
  posts: posts.length,
  services: services.length,
});
