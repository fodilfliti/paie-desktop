import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync(
  path.join(process.env.APPDATA!, 'dz.wilaya.ojordesk', 'ojordesk.db'),
  { readOnly: true },
);

for (const m of ['031330', '031336', '031095', '031326']) {
  const r = db
    .prepare(
      `SELECT e.matricule, e.status_code, c.poste_superieur_index AS poste,
              c.base_index, c.echelon_index, c.category_no
       FROM employees e
       LEFT JOIN employee_career c ON c.employee_id=e.id AND c.is_deleted=0
         AND c.effective_to IS NULL
       WHERE e.matricule=? AND e.is_deleted=0`,
    )
    .get(m);
  console.log(r);
}

const runs = db
  .prepare(
    `SELECT r.year, r.month, r.status, COUNT(p.id) AS slips
     FROM payroll_runs r
     LEFT JOIN payslips p ON p.run_id=r.id AND p.is_deleted=0
     WHERE r.is_deleted=0 AND r.year>=2026
     GROUP BY r.year, r.month, r.status
     ORDER BY r.year, r.month`,
  )
  .all();
console.log('2026+ runs', runs.slice(-8));

const abs = db
  .prepare(
    `SELECT SUM(CASE WHEN IFNULL(absence_days,0)>0 THEN 1 ELSE 0 END) AS with_abs,
            COUNT(*) AS n
     FROM payslips WHERE is_deleted=0`,
  )
  .get();
console.log('absence_days non-zero', abs);
db.close();
