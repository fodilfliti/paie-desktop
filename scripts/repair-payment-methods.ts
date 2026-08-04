/**
 * Repair live ojordesk.db: set payment_method_id + bank_id from MSSQL t_personnel.type_compte.
 * Does not touch bank_account_enc.
 *
 *   npx tsx scripts/repair-payment-methods.ts
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildBankResolvers } from '../packages/shared/src/legacy/bankResolve.ts';

function appDbPath(): string {
  const appdata = process.env.APPDATA ?? path.join(homedir(), 'AppData', 'Roaming');
  return path.join(appdata, 'dz.wilaya.ojordesk', 'ojordesk.db');
}

function fetchTypeCompte(): { code_emp: string; type_compte: string }[] {
  const tmp = path.join(
    process.env.TEMP || process.env.TMP || '.',
    `ojor-pm-repair-${Date.now()}.json`,
  );
  const scriptPath = path.join(
    process.env.TEMP || process.env.TMP || '.',
    `ojor-pm-repair-${Date.now()}.ps1`,
  );
  const ps = `
$ErrorActionPreference = 'Stop'
$tmp = '${tmp.replace(/'/g, "''")}'
$conn = New-Object System.Data.SqlClient.SqlConnection "Server=localhost;Database=personnel;Trusted_Connection=True;"
$conn.Open()
$cmd = $conn.CreateCommand()
$cmd.CommandText = @"
SELECT LTRIM(RTRIM(ISNULL(code_emp,''))) AS code_emp,
       LTRIM(RTRIM(ISNULL(type_compte,''))) AS type_compte
FROM t_personnel
WHERE code_emp IS NOT NULL AND LTRIM(RTRIM(code_emp)) <> ''
"@
$da = New-Object System.Data.SqlClient.SqlDataAdapter $cmd
$dt = New-Object System.Data.DataTable
[void]$da.Fill($dt)
$rows = @()
foreach ($r in $dt.Rows) {
  $rows += [pscustomobject]@{
    code_emp = [string]$r['code_emp']
    type_compte = [string]$r['type_compte']
  }
}
$conn.Close()
$rows | ConvertTo-Json -Depth 3 -Compress | Out-File -FilePath $tmp -Encoding utf8
`;
  fs.writeFileSync(scriptPath, ps, 'utf8');
  try {
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
      { stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 },
    );
    const raw = fs.readFileSync(tmp, 'utf8').replace(/^\uFEFF/, '').trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [parsed];
  } finally {
    try {
      fs.unlinkSync(scriptPath);
    } catch {
      /* */
    }
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* */
    }
  }
}

function main() {
  const dbPath = appDbPath();
  const db = new DatabaseSync(dbPath);
  const banks = db
    .prepare(
      `SELECT id, code, abr_fr, abr_ar, legacy_code, payment_method_id
       FROM ref_bank WHERE is_deleted=0`,
    )
    .all() as {
    id: string;
    code: string | null;
    abr_fr: string | null;
    abr_ar: string | null;
    legacy_code: string | null;
    payment_method_id: string | null;
  }[];
  const { resolveBankId, resolvePaymentMethodId } = buildBankResolvers(banks);

  const legacy = fetchTypeCompte();
  console.log(`MSSQL rows: ${legacy.length}`);

  const byMat = new Map<string, string>();
  for (const r of legacy) {
    const m = String(r.code_emp ?? '').trim();
    if (m) byMat.set(m, String(r.type_compte ?? '').trim());
  }

  const employees = db
    .prepare(
      `SELECT id, matricule, payment_method_id, bank_id
       FROM employees WHERE is_deleted=0`,
    )
    .all() as {
    id: string;
    matricule: string | null;
    payment_method_id: string | null;
    bank_id: string | null;
  }[];

  const now = new Date().toISOString();
  const update = db.prepare(
    `UPDATE employees
     SET payment_method_id = ?, bank_id = ?, updated_at = ?
     WHERE id = ?`,
  );

  let updated = 0;
  let unmatchedMat = 0;
  let unmatchedType = 0;
  const typeMiss = new Map<string, number>();
  const channelAfter = new Map<string, number>();

  const pmCodeById = new Map<string, string>();
  for (const r of db
    .prepare(`SELECT id, code FROM ref_payment_method WHERE is_deleted=0`)
    .all() as { id: string; code: string }[]) {
    pmCodeById.set(r.id, r.code);
  }

  db.exec('BEGIN');
  try {
    for (const e of employees) {
      const mat = (e.matricule ?? '').trim();
      const tc = byMat.get(mat);
      if (tc == null) {
        unmatchedMat += 1;
        continue;
      }
      if (!tc) {
        unmatchedType += 1;
        continue;
      }
      const bankId = resolveBankId(tc);
      const pmId = resolvePaymentMethodId(tc);
      if (!bankId || !pmId) {
        unmatchedType += 1;
        typeMiss.set(tc, (typeMiss.get(tc) ?? 0) + 1);
        continue;
      }
      update.run(pmId, bankId, now, e.id);
      updated += 1;
      const code = pmCodeById.get(pmId) ?? '?';
      channelAfter.set(code, (channelAfter.get(code) ?? 0) + 1);
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }

  const stillNull = (
    db
      .prepare(
        `SELECT count(*) AS n FROM employees WHERE is_deleted=0 AND payment_method_id IS NULL`,
      )
      .get() as { n: number }
  ).n;

  console.log(`Updated: ${updated}`);
  console.log(`No MSSQL matricule match: ${unmatchedMat}`);
  console.log(`Unmapped type_compte: ${unmatchedType}`);
  if (typeMiss.size) console.log('Unmapped labels:', [...typeMiss.entries()]);
  console.log(`Still NULL payment_method_id: ${stillNull}`);
  console.log('By payment method:', [...channelAfter.entries()].sort((a, b) => b[1] - a[1]));
}

main();
