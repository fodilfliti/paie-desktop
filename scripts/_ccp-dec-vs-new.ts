/**
 * Why Dec CCP count ≠ new month CCP roster.
 */
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync(
  path.join(process.env.APPDATA!, 'dz.wilaya.ojordesk', 'ojordesk.db'),
  { readOnly: true },
);

function channel(code: string | null): string {
  const c = (code ?? '').toUpperCase();
  if (c === 'CCP') return 'CCP';
  if (c === 'TRESOR' || c === 'ORDER') return 'TRESOR';
  if (!c) return 'NONE';
  return 'BANKS';
}

type Row = {
  matricule: string;
  status_code: string | null;
  career_state: string | null;
  employment_type: string | null;
  payment_method_code: string | null;
  net_enc: string | null;
};

const dec = db
  .prepare(
    `SELECT e.matricule, e.status_code, e.career_state, e.employment_type,
            pm.code AS payment_method_code, p.net_enc
     FROM payslips p
     JOIN payroll_runs r ON r.id=p.run_id AND r.is_deleted=0
     JOIN employees e ON e.id=p.employee_id AND e.is_deleted=0
     LEFT JOIN ref_payment_method pm ON pm.id=e.payment_method_id AND pm.is_deleted=0
     WHERE r.year=2026 AND r.month=12 AND p.is_deleted=0
     ORDER BY e.matricule`,
  )
  .all() as Row[];

const active = db
  .prepare(
    `SELECT e.matricule, e.status_code, e.career_state, e.employment_type,
            pm.code AS payment_method_code, NULL AS net_enc
     FROM employees e
     LEFT JOIN ref_payment_method pm ON pm.id=e.payment_method_id AND pm.is_deleted=0
     WHERE e.is_deleted=0
     ORDER BY e.matricule`,
  )
  .all() as Row[];

function tally(rows: Row[]) {
  const by: Record<string, number> = {};
  for (const r of rows) {
    const ch = channel(r.payment_method_code);
    by[ch] = (by[ch] ?? 0) + 1;
  }
  return by;
}

function isActiveLike(r: Row): boolean {
  // match typical payroll filter: status_code != '0'
  return String(r.status_code ?? '1') !== '0';
}

const decCcp = dec.filter((r) => channel(r.payment_method_code) === 'CCP');
const activeCcp = active.filter(
  (r) => isActiveLike(r) && channel(r.payment_method_code) === 'CCP',
);
const activeAll = active.filter(isActiveLike);

console.log('Dec 2026 slips by channel', tally(dec), 'total', dec.length);
console.log('Dec CCP', decCcp.length);
console.log('Active employees by channel', tally(activeAll), 'total', activeAll.length);
console.log('Active CCP', activeCcp.length);

const decCcpMats = new Set(decCcp.map((r) => r.matricule));
const activeCcpMats = new Set(activeCcp.map((r) => r.matricule));

const inDecNotActive = decCcp.filter((r) => !activeCcpMats.has(r.matricule));
const inActiveNotDec = activeCcp.filter((r) => !decCcpMats.has(r.matricule));

console.log('\nIn Dec CCP but NOT active now:', inDecNotActive.length);
for (const r of inDecNotActive.slice(0, 40)) {
  console.log(
    `  ${r.matricule} status=${r.status_code} career=${r.career_state} pm=${r.payment_method_code}`,
  );
}

console.log('\nActive CCP but NOT in Dec slips:', inActiveNotDec.length);
for (const r of inActiveNotDec.slice(0, 20)) {
  console.log(
    `  ${r.matricule} status=${r.status_code} career=${r.career_state} pm=${r.payment_method_code}`,
  );
}

// Also: Dec CCP with archived status_code=0 still on slip
const decCcpArchived = decCcp.filter((r) => String(r.status_code) === '0');
console.log('\nDec CCP with status_code=0 (archived):', decCcpArchived.length);
for (const r of decCcpArchived) {
  console.log(`  ${r.matricule}`);
}

// New months that exist
const runs = db
  .prepare(
    `SELECT year, month, status,
            (SELECT COUNT(*) FROM payslips p WHERE p.run_id=r.id AND p.is_deleted=0) AS slips
     FROM payroll_runs r WHERE r.is_deleted=0
     ORDER BY year DESC, month DESC LIMIT 8`,
  )
  .all();
console.log('\nLatest runs', runs);

function isCont(r: { employment_type: string | null } & Record<string, unknown>) {
  const a = String(r.employment_type ?? '').toLowerCase();
  const b = String((r as { filiere_code?: string }).filiere_code ?? '').toLowerCase();
  return a.includes('contract') || b === 'contractuel';
}

const decFull = db
  .prepare(
    `SELECT e.matricule, e.status_code, e.employment_type, e.filiere_code,
            pm.code AS payment_method_code
     FROM payslips p
     JOIN payroll_runs r ON r.id=p.run_id
     JOIN employees e ON e.id=p.employee_id
     LEFT JOIN ref_payment_method pm ON pm.id=e.payment_method_id
     WHERE r.year=2026 AND r.month=12 AND p.is_deleted=0 AND e.is_deleted=0`,
  )
  .all() as (Row & { filiere_code: string | null })[];

const janFull = db
  .prepare(
    `SELECT e.matricule, e.status_code, e.employment_type, e.filiere_code,
            pm.code AS payment_method_code
     FROM payslips p
     JOIN payroll_runs r ON r.id=p.run_id
     JOIN employees e ON e.id=p.employee_id
     LEFT JOIN ref_payment_method pm ON pm.id=e.payment_method_id
     WHERE r.year=2027 AND r.month=1 AND p.is_deleted=0 AND e.is_deleted=0`,
  )
  .all() as (Row & { filiere_code: string | null })[];

const ccp = (r: Row) => channel(r.payment_method_code) === 'CCP';
const tit = (r: Row & { filiere_code?: string | null }) => !isCont(r);
console.log({
  decCcp: decFull.filter(ccp).length,
  decCcpTit: decFull.filter((r) => ccp(r) && tit(r)).length,
  decCcpTitActive: decFull.filter(
    (r) => ccp(r) && tit(r) && String(r.status_code) !== '0',
  ).length,
  janCcp: janFull.filter(ccp).length,
  janCcpTit: janFull.filter((r) => ccp(r) && tit(r)).length,
  janTotal: janFull.length,
});

db.close();
