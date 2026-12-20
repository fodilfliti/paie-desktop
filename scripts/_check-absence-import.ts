import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync(
  path.join(process.env.APPDATA!, 'dz.wilaya.ojordesk', 'ojordesk.db'),
  { readOnly: true },
);

const rows = db
  .prepare(
    `SELECT r.year, r.month, COUNT(*) AS n,
            SUM(CASE WHEN IFNULL(p.absence_days,0)>0 THEN 1 ELSE 0 END) AS with_abs,
            MAX(p.absence_days) AS max_abs
     FROM payslips p
     JOIN payroll_runs r ON r.id = p.run_id
     WHERE p.is_deleted=0 AND r.is_deleted=0 AND r.year >= 2025
     GROUP BY r.year, r.month
     ORDER BY r.year, r.month`,
  )
  .all();
console.log(rows);

const jours = db
  .prepare(
    `SELECT r.year, r.month, COUNT(*) AS c
     FROM payslip_lines pl
     JOIN payslips p ON p.id = pl.payslip_id AND p.is_deleted=0
     JOIN payroll_runs r ON r.id = p.run_id AND r.is_deleted=0
     WHERE pl.code='JOURS' AND pl.is_deleted=0 AND r.year>=2025
     GROUP BY r.year, r.month
     ORDER BY r.year, r.month`,
  )
  .all();
console.log('JOURS lines', jours);
db.close();
