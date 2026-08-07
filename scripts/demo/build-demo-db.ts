/**
 * Build a fresh local ojordesk.db with migrations + fake demo workers (no real PII).
 *
 * Used by: npm run ojor -- demo-reset confirm
 *
 * Env:
 *   OJOR_DEMO_WORKERS=12   (default)
 *   OJOR_DEMO_DB_PATH=...  (override AppData path)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
import initSqlJs from 'sql.js';
import {
  buildCalcPayslipLines,
  calculatePayslipReference,
  calculatePrimePoste,
  MIGRATIONS,
  type Filiere,
} from '../../packages/shared/src/index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const MIG_DIR = path.join(ROOT, 'packages/shared/db/migrations');

const AR_LAST = [
  'بن علي',
  'بوزيد',
  'خليفي',
  'منصوري',
  'عمراني',
  'سعيدي',
  'جرادي',
  'قاسمي',
  'تومي',
  'زروقي',
  'بلقاسم',
  'حمدي',
];
const AR_FIRST = [
  'أحمد',
  'محمد',
  'فاطمة',
  'سارة',
  'يوسف',
  'أمينة',
  'كريم',
  'نادية',
  'سمير',
  'ليلى',
  'رضا',
  'سلمى',
];
const FR_LAST = [
  'Benali',
  'Bouzid',
  'Khelifi',
  'Mansouri',
  'Amrani',
  'Saidi',
  'Djeradi',
  'Gasmi',
  'Toumi',
  'Zerouki',
  'Belkacem',
  'Hamdi',
];
const FR_FIRST = [
  'Ahmed',
  'Mohamed',
  'Fatima',
  'Sara',
  'Youssef',
  'Amina',
  'Karim',
  'Nadia',
  'Samir',
  'Leila',
  'Reda',
  'Salma',
];

function defaultLocalDbPath(): string {
  if (process.platform === 'win32') {
    const appdata = process.env.APPDATA || path.join(homedir(), 'AppData', 'Roaming');
    return path.join(appdata, 'dz.wilaya.ojordesk', 'ojordesk.db');
  }
  if (process.platform === 'darwin') {
    return path.join(homedir(), 'Library', 'Application Support', 'dz.wilaya.ojordesk', 'ojordesk.db');
  }
  return path.join(homedir(), '.local', 'share', 'dz.wilaya.ojordesk', 'ojordesk.db');
}

function splitStatements(sqlText: string): string[] {
  const withoutLineComments = sqlText
    .split('\n')
    .map((line) => {
      let inSingle = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === "'" && !inSingle) inSingle = true;
        else if (ch === "'" && inSingle) {
          if (line[i + 1] === "'") {
            i++;
            continue;
          }
          inSingle = false;
        } else if (!inSingle && ch === '-' && line[i + 1] === '-') {
          return line.slice(0, i);
        }
      }
      return line;
    })
    .join('\n');

  const stmts: string[] = [];
  let current = '';
  let inSingle = false;
  for (let i = 0; i < withoutLineComments.length; i++) {
    const ch = withoutLineComments[i]!;
    if (ch === "'" && !inSingle) {
      inSingle = true;
      current += ch;
      continue;
    }
    if (ch === "'" && inSingle) {
      current += ch;
      if (withoutLineComments[i + 1] === "'") {
        current += "'";
        i++;
      } else inSingle = false;
      continue;
    }
    if (ch === ';' && !inSingle) {
      const t = current.trim();
      if (t) stmts.push(t);
      current = '';
      continue;
    }
    current += ch;
  }
  const tail = current.trim();
  if (tail) stmts.push(tail);
  return stmts;
}

function esc(s: string): string {
  return `'${String(s).replace(/'/g, "''")}'`;
}

function pad(n: number, w: number): string {
  return String(n).padStart(w, '0');
}

type ScaleRow = {
  category_no: number;
  base_index: number;
  e1: number;
  e2: number;
  e3: number;
  e4: number;
  e5: number;
  e6: number;
  e7: number;
  e8: number;
  e9: number;
  e10: number;
  e11: number;
  e12: number;
};

function echelonPoints(scale: ScaleRow, echelon: number): number {
  const key = `e${echelon}` as keyof ScaleRow;
  return Number(scale[key] ?? 0);
}

export async function buildDemoDatabase(destPath: string, workerCount: number): Promise<{
  workers: number;
  payslips: number;
  path: string;
}> {
  const SQL = await initSqlJs({
    locateFile: () => path.join(ROOT, 'node_modules/sql.js/dist/sql-wasm.wasm'),
  });
  const db = new SQL.Database();

  const applied = new Set<number>();
  for (const m of MIGRATIONS) {
    const file = path.join(MIG_DIR, m.file);
    const sql = fs.readFileSync(file, 'utf8');
    for (const stmt of splitStatements(sql)) {
      try {
        db.run(stmt);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/duplicate column|already exists/i.test(msg)) continue;
        throw e;
      }
    }
    db.run(
      `INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, datetime('now'))`,
      [m.version, m.name],
    );
    applied.add(m.version);
  }

  // Demo deploy: standalone, no sync URL noise
  for (const [id, key, value] of [
    ['demo-set-deploy', 'deploy_mode', 'standalone'],
    ['demo-set-dir-ar', 'org.direction_ar', 'مديرية تجريبية للعرض'],
    ['demo-set-dir-fr', 'org.direction_fr', 'Direction démo (présentation)'],
  ] as const) {
    db.run(
      `INSERT INTO app_settings (id, key, value_plain, created_at, updated_at, is_deleted, is_synced)
       VALUES (?, ?, ?, datetime('now'), datetime('now'), 0, 0)
       ON CONFLICT(key) DO UPDATE SET
         value_plain=excluded.value_plain,
         updated_at=excluded.updated_at,
         is_deleted=0`,
      [id, key, value],
    );
  }

  const grades: { id: string; name_ar: string }[] = [];
  {
    const r = db.exec(`SELECT id, name_ar FROM ref_grade WHERE is_deleted=0 ORDER BY name_ar`);
    if (r[0]) for (const row of r[0].values) grades.push({ id: String(row[0]), name_ar: String(row[1]) });
  }
  const services: { id: string }[] = [];
  {
    const r = db.exec(`SELECT id FROM ref_service WHERE is_deleted=0`);
    if (r[0]) for (const row of r[0].values) services.push({ id: String(row[0]) });
  }
  const scales = new Map<number, ScaleRow>();
  {
    const r = db.exec(
      `SELECT category_no, base_index, e1,e2,e3,e4,e5,e6,e7,e8,e9,e10,e11,e12
       FROM ref_category_scale WHERE is_deleted=0`,
    );
    if (r[0]) {
      for (const row of r[0].values) {
        const cat = Number(row[0]);
        scales.set(cat, {
          category_no: cat,
          base_index: Number(row[1]),
          e1: Number(row[2]),
          e2: Number(row[3]),
          e3: Number(row[4]),
          e4: Number(row[5]),
          e5: Number(row[6]),
          e6: Number(row[7]),
          e7: Number(row[8]),
          e8: Number(row[9]),
          e9: Number(row[10]),
          e10: Number(row[11]),
          e11: Number(row[12]),
          e12: Number(row[13]),
        });
      }
    }
  }
  const postes: number[] = [];
  {
    const r = db.exec(
      `SELECT points FROM ref_poste_superieur WHERE is_deleted=0 AND scale_code='current' ORDER BY points DESC`,
    );
    if (r[0]) for (const row of r[0].values) postes.push(Number(row[0]));
  }

  const pmCcp = '77777777-7777-4777-8777-777777777701';
  const bankCcp = '88888888-8888-4888-8888-888888888801';
  const pmBea = '77777777-7777-4777-8777-777777777702';
  const bankBea = '88888888-8888-4888-8888-888888888802';

  const now = new Date().toISOString();
  const year = new Date().getFullYear();
  const month = new Date().getMonth() + 1;
  const runId = randomUUID();

  db.run(
    `INSERT INTO payroll_runs (id, year, month, status, created_at, updated_at, is_deleted, is_synced)
     VALUES (?, ?, ?, 'calculated', ?, ?, 0, 0)`,
    [runId, year, month, now, now],
  );

  const n = Math.max(3, Math.min(workerCount, AR_LAST.length));
  let payslipCount = 0;

  for (let i = 0; i < n; i++) {
    const empId = randomUUID();
    const careerId = randomUUID();
    const slipId = randomUUID();
    const matricule = `DEMO-${pad(i + 1, 3)}`;
    const filieres: Filiere[] = ['administratif', 'technique', 'contractuel'];
    const filiere = filieres[i % 3]!;
    const employmentType = filiere === 'contractuel' ? 'contractuel' : 'titulaire';
    const categoryNo = [8, 10, 11, 12, 14, 16][i % 6]!;
    const echelon = [3, 4, 5, 6, 7, 8][i % 6]!;
    const scale = scales.get(categoryNo);
    if (!scale) throw new Error(`Missing scale for category ${categoryNo}`);
    const baseIndex = scale.base_index;
    const echelonIndex = echelonPoints(scale, echelon);
    const postePts = i % 4 === 0 ? (postes[i % postes.length] ?? 0) : 0;
    const grade = grades[i % grades.length]!;
    const service = services.length ? services[i % services.length]!.id : null;
    const married = i % 3 !== 2;
    const children = i % 4;
    const childrenOver10 = children > 1 ? 1 : 0;
    const spouseUnemployed = married && i % 5 === 0 ? 1 : 0;
    const useCcp = i % 2 === 0;

    db.run(
      `INSERT INTO employees (
        id, matricule, nin, last_name_ar, first_name_ar, last_name_fr, first_name_fr,
        birth_date, birth_place, address, phone, cnas_number, hire_date, employment_type,
        filiere_code, status_code, career_state, marital_status, spouse_unemployed, children_count,
        children_over_10, gender, service_id, payment_method_id, bank_id, bank_account_enc,
        is_handicapped, created_at, updated_at, is_deleted, is_synced
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?,
        ?, '1', 'employé', ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        0, ?, ?, 0, 0
      )`,
      [
        empId,
        matricule,
        `99${pad(i + 1, 16)}`.slice(0, 18),
        AR_LAST[i]!,
        AR_FIRST[i]!,
        FR_LAST[i]!,
        FR_FIRST[i]!,
        `${1975 + (i % 20)}-0${(i % 8) + 1}-15`,
        'Wilaya démo',
        `Adresse démo ${i + 1}`,
        `0555${pad(i + 1, 6)}`,
        `CNAS${pad(i + 1, 8)}`,
        `${2008 + (i % 10)}-01-01`,
        employmentType,
        filiere,
        married ? 'متزوج' : 'أعزب',
        spouseUnemployed,
        children,
        childrenOver10,
        i % 2 === 0 ? 'M' : 'F',
        service,
        useCcp ? pmCcp : pmBea,
        useCcp ? bankCcp : bankBea,
        `0000000000${pad(i + 1, 10)}`,
        now,
        now,
      ],
    );

    db.run(
      `INSERT INTO employee_career (
        id, employee_id, grade_id, category_no, echelon, base_index, echelon_index,
        poste_superieur_index, effective_from, effective_to, created_at, updated_at, is_deleted, is_synced
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, date('now','-2 years'), NULL, ?, ?, 0, 0)`,
      [
        careerId,
        empId,
        grade.id,
        categoryNo,
        echelon,
        baseIndex,
        echelonIndex,
        postePts || null,
        now,
        now,
      ],
    );

    if (married && spouseUnemployed) {
      db.run(
        `INSERT INTO employee_dependents (
          id, employee_id, full_name, birth_date, gender, in_school, relation_type, is_unemployed,
          created_at, updated_at, is_deleted, is_synced
        ) VALUES (?, ?, ?, ?, 'F', 0, 'spouse', 1, ?, ?, 0, 0)`,
        [randomUUID(), empId, `زوج/ة ${AR_FIRST[(i + 3) % AR_FIRST.length]}`, '1985-06-01', now, now],
      );
    }
    for (let c = 0; c < children; c++) {
      const age = c === 0 && childrenOver10 ? 12 : 5 + c;
      const by = year - age;
      db.run(
        `INSERT INTO employee_dependents (
          id, employee_id, full_name, birth_date, gender, in_school, relation_type, is_unemployed,
          created_at, updated_at, is_deleted, is_synced
        ) VALUES (?, ?, ?, ?, ?, 1, 'child', 0, ?, ?, 0, 0)`,
        [
          randomUUID(),
          empId,
          `طفل ${AR_FIRST[(i + c) % AR_FIRST.length]} ${c + 1}`,
          `${by}-03-10`,
          c % 2 === 0 ? 'M' : 'F',
          now,
          now,
        ],
      );
    }

    const calc = calculatePayslipReference({
      pointCategorie: baseIndex,
      pointEchelon: echelonIndex,
      categoryNo,
      filiere,
      childrenCount: children,
      childrenOver10,
      married,
      single: !married,
      spouseUnemployed: !!spouseUnemployed && married,
      isHandicapped: false,
      gradeLabel: grade.name_ar,
      primePoste: calculatePrimePoste(postePts || null),
    });

    const enc = (n: number) => String(n);
    db.run(
      `INSERT INTO payslips (
        id, run_id, employee_id, base_salary_enc, iep_enc, gross_enc, ss_enc, taxable_enc, irg_enc, net_enc,
        absence_days, mutuelle_da, oeuvre_social_da, other_deduction_da,
        created_at, updated_at, is_deleted, is_synced
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, ?, ?, 0, 0)`,
      [
        slipId,
        runId,
        empId,
        enc(calc.sb),
        enc(calc.iep),
        enc(calc.baseImposable),
        enc(calc.ss),
        enc(calc.imposable),
        enc(calc.irg),
        enc(calc.net),
        now,
        now,
      ],
    );

    for (const line of buildCalcPayslipLines(calc)) {
      if (
        line.amount === 0 &&
        !['SB', 'IEP', 'CNAS', 'IRG', 'NET', 'GROSS'].includes(line.code)
      ) {
        continue;
      }
      db.run(
        `INSERT INTO payslip_lines (
          id, payslip_id, code, label_ar, label_fr, line_kind, amount_enc, sort_order,
          created_at, updated_at, is_deleted, is_synced
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
        [
          randomUUID(),
          slipId,
          line.code,
          line.label_ar,
          line.label_fr,
          line.line_kind,
          enc(line.amount),
          line.sort_order,
          now,
          now,
        ],
      );
    }
    payslipCount++;
  }

  const dir = path.dirname(destPath);
  fs.mkdirSync(dir, { recursive: true });
  const data = db.export();
  fs.writeFileSync(destPath, Buffer.from(data));
  db.close();

  return { workers: n, payslips: payslipCount, path: destPath };
}

async function main() {
  const count = Number(process.env.OJOR_DEMO_WORKERS || '12');
  const dest = process.env.OJOR_DEMO_DB_PATH || defaultLocalDbPath();
  console.log(`Building demo DB → ${dest}`);
  const result = await buildDemoDatabase(dest, count);
  console.log(`OK: ${result.workers} fake workers, ${result.payslips} payslips`);
  console.log('Logins: admin / CHANGE_ME_admin  (also accountant, personnel)');
  console.log('No real names or personal data — presentation only.');
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
