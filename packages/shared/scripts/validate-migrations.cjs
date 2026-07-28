const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

(async () => {
  const root = path.resolve(__dirname, '../../..');
  const SQL = await initSqlJs({
    locateFile: () => path.join(root, 'node_modules/sql.js/dist/sql-wasm.wasm'),
  });
  const db = new SQL.Database();

  function splitStatements(sql) {
    const withoutLineComments = sql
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

    const stmts = [];
    let current = '';
    let inSingle = false;
    for (let i = 0; i < withoutLineComments.length; i++) {
      const ch = withoutLineComments[i];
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
        } else {
          inSingle = false;
        }
        continue;
      }
      if (ch === ';' && !inSingle) {
        const trimmed = current.trim();
        if (trimmed.length > 0) stmts.push(trimmed);
        current = '';
        continue;
      }
      current += ch;
    }
    const tail = current.trim();
    if (tail.length > 0) stmts.push(tail);
    return stmts;
  }

  const migDir = path.join(__dirname, '../db/migrations');
  const files = [
    '001_init_schema.sql',
    '002_seed_statutory_payment.sql',
    '003_seed_from_paie_new.sql',
    '004_legacy_import_meta.sql',
    '005_seed_anonymized_sample.sql',
  ];
  for (const f of files) {
    const sql = fs.readFileSync(path.join(migDir, f), 'utf8');
    for (const stmt of splitStatements(sql)) {
      try {
        db.run(stmt);
      } catch (e) {
        console.error('FAIL', f, stmt.slice(0, 160), e.message);
        process.exit(1);
      }
    }
    console.log('OK', f);
  }

  const q = (sql) => db.exec(sql)[0].values[0][0];
  console.log({
    cats: q('SELECT COUNT(*) FROM ref_category_scale'),
    grades: q('SELECT COUNT(*) FROM ref_grade'),
    banks: q('SELECT COUNT(*) FROM ref_bank'),
    workers: q('SELECT COUNT(*) FROM employees'),
    payslips: q('SELECT COUNT(*) FROM payslips'),
    appLogins: q('SELECT COUNT(*) FROM users'),
  });
})();
