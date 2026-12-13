#!/usr/bin/env node
/** Quick cutover verification: SQLite vs expected legacy import state */
import { DatabaseSync } from 'node:sqlite';
import { homedir } from 'node:os';
import path from 'node:path';

const dbPath =
  process.argv[2] ||
  path.join(homedir(), 'AppData', 'Roaming', 'dz.wilaya.ojordesk', 'ojordesk.db');
const db = new DatabaseSync(dbPath);

const q = (sql) => db.prepare(sql).get();
const qa = (sql) => db.prepare(sql).all();

console.log('DB:', dbPath);
console.log('employees', q('SELECT COUNT(*) AS n FROM employees WHERE is_deleted=0').n);
console.log('employee_dependents', q('SELECT COUNT(*) AS n FROM employee_dependents WHERE is_deleted=0').n);
console.log('payslips', q('SELECT COUNT(*) AS n FROM payslips WHERE is_deleted=0').n);
console.log('legacy_id_map', qa('SELECT entity_type, COUNT(*) AS n FROM legacy_id_map WHERE is_deleted=0 GROUP BY entity_type'));
console.log('payment_methods', qa(`SELECT pm.code, COUNT(*) AS n FROM employees e LEFT JOIN ref_payment_method pm ON pm.id=e.payment_method_id WHERE e.is_deleted=0 GROUP BY pm.code ORDER BY n DESC`));
console.log('ordonnateur', q("SELECT value_plain FROM app_settings WHERE key='export.ordonnateur_code' AND is_deleted=0"));
console.log('users', qa('SELECT username, is_active FROM users WHERE is_deleted=0 ORDER BY username'));
console.log('sample_employee', q("SELECT matricule, last_name_ar, first_name_ar, payment_method_id FROM employees WHERE matricule='DTN13-058' AND is_deleted=0"));
console.log(
  'org_settings',
  qa("SELECT key, value_plain FROM app_settings WHERE (key LIKE 'org.%' OR key LIKE 'export.%') AND is_deleted=0 ORDER BY key"),
);
console.log(
  'null_payment_method',
  q('SELECT COUNT(*) AS n FROM employees WHERE is_deleted=0 AND payment_method_id IS NULL'),
);
