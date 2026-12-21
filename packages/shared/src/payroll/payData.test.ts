import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import {
  diffPayFields,
  liveCareerJoinSql,
  payFieldSql,
  payrollSnapshotJoinSql,
  readPayFields,
  snapshotFromLiveSql,
} from './payData.ts';

describe('diffPayFields', () => {
  it('reports only changed fields', () => {
    const confirmed = { category_no: 8, echelon: 5, children_count: 2, marital_status: 'married' };
    const live = { category_no: 8, echelon: 6, children_count: 2, marital_status: 'married' };
    const diff = diffPayFields(confirmed, live);
    assert.equal(diff.length, 1);
    assert.equal(diff[0]!.key, 'echelon');
    assert.equal(diff[0]!.before, 5);
    assert.equal(diff[0]!.after, 6);
  });

  it('treats null / 0 / empty as equal for counts and flags, not for career indices', () => {
    assert.equal(diffPayFields({ children_count: null }, { children_count: 0 }).length, 0);
    assert.equal(diffPayFields({ is_handicapped: 0 }, { is_handicapped: null }).length, 0);
    assert.equal(diffPayFields({ marital_status: null }, { marital_status: '' }).length, 0);
    assert.equal(diffPayFields({ poste_superieur_index: null }, { poste_superieur_index: 0 }).length, 1);
  });

  it('compares numbers and numeric strings equally', () => {
    assert.equal(diffPayFields({ echelon: '5' }, { echelon: 5 }).length, 0);
  });

  it('ignores re-spelling of the same value (Paradox codes vs form values)', () => {
    assert.equal(diffPayFields({ marital_status: 'M' }, { marital_status: 'متزوج' }).length, 0);
    assert.equal(diffPayFields({ marital_status: 'C' }, { marital_status: 'أعزب' }).length, 0);
    assert.equal(diffPayFields({ employment_type: 'Titulaire' }, { employment_type: 'titulaire' }).length, 0);
    assert.equal(diffPayFields({ employment_type: 'مرسم' }, { employment_type: 'titulaire' }).length, 0);
    assert.equal(diffPayFields({ filiere_code: 'Technique' }, { filiere_code: 'technique' }).length, 0);
    assert.equal(diffPayFields({ marital_status: 'M' }, { marital_status: 'مطلق' }).length, 1);
    assert.equal(diffPayFields({ employment_type: 'titulaire' }, { employment_type: 'contractuel' }).length, 1);
  });

  it('readPayFields fills missing fields with null', () => {
    const v = readPayFields({ category_no: 3 });
    assert.equal(v.category_no, 3);
    assert.equal(v.echelon, null);
  });
});

describe('payroll reads the confirmed snapshot (SQL)', () => {
  it('uses snapshot while live differs, live when no snapshot, new values after confirm', async () => {
    const require = createRequire(import.meta.url);
    let initSqlJs: (() => Promise<{ Database: new () => any }>) | undefined;
    try {
      initSqlJs = require('sql.js');
    } catch {
      return; // sql.js not resolvable in this environment — skip
    }
    const SQL = await initSqlJs!();
    const db = new SQL.Database();
    db.run(`
      CREATE TABLE employees (id TEXT PRIMARY KEY, is_deleted INT DEFAULT 0,
        children_count INT, children_over_10 INT, spouse_unemployed INT, marital_status TEXT,
        is_handicapped INT, filiere_code TEXT, employment_type TEXT, payment_method_id TEXT,
        bank_account_enc TEXT);
      CREATE TABLE employee_career (id TEXT PRIMARY KEY, employee_id TEXT, is_deleted INT DEFAULT 0,
        grade_id TEXT, category_no INT, echelon INT, base_index INT, echelon_index INT,
        poste_superieur_index INT, effective_to TEXT, updated_at TEXT);
      CREATE TABLE employee_payroll_snapshot (id TEXT PRIMARY KEY, employee_id TEXT UNIQUE,
        grade_id TEXT, category_no INT, echelon INT, base_index INT, echelon_index INT,
        poste_superieur_index INT, children_count INT, children_over_10 INT, spouse_unemployed INT,
        marital_status TEXT, is_handicapped INT, filiere_code TEXT, employment_type TEXT,
        payment_method_id TEXT, bank_account_enc TEXT, confirmed_by TEXT, confirmed_at TEXT,
        created_at TEXT, updated_at TEXT, is_deleted INT DEFAULT 0, is_synced INT DEFAULT 0);
      INSERT INTO employees (id, children_count, marital_status) VALUES ('w1', 1, 'married'), ('w2', 0, 'single');
      INSERT INTO employee_career (id, employee_id, category_no, echelon, updated_at)
        VALUES ('c1', 'w1', 8, 5, 't'), ('c2', 'w2', 10, 1, 't');
    `);

    const q = (id: string) =>
      db.exec(
        `SELECT ${payFieldSql('echelon')} AS echelon, ${payFieldSql('children_count')} AS kids
         FROM employees e ${liveCareerJoinSql('e', 'c')} ${payrollSnapshotJoinSql('e', 'snap')}
         WHERE e.id='${id}'`,
      )[0]!.values[0] as number[];

    // w1: first confirm from live → snapshot = live
    db.run(snapshotFromLiveSql("e.id='w1'", 'overwrite'), ['t', 'now', 'now', 'now']);
    assert.deepEqual(q('w1'), [5, 1]);

    // RH edits live (échelon 6, 2 kids) — payroll still sees the confirmed values
    db.run(`UPDATE employee_career SET echelon=6 WHERE id='c1'`);
    db.run(`UPDATE employees SET children_count=2 WHERE id='w1'`);
    assert.deepEqual(q('w1'), [5, 1]);

    // w2 has no snapshot → live data is used (new hire is not blocked)
    db.run(`UPDATE employee_career SET echelon=2 WHERE id='c2'`);
    assert.deepEqual(q('w2'), [2, 0]);

    // 'missing' mode never overwrites an existing snapshot
    db.run(snapshotFromLiveSql("e.id='w1'", 'missing'), ['t', 'now', 'now', 'now']);
    assert.deepEqual(q('w1'), [5, 1]);

    // comptable confirms → payroll now sees the new values
    db.run(snapshotFromLiveSql("e.id='w1'", 'overwrite'), ['boss', 'now', 'now', 'now']);
    assert.deepEqual(q('w1'), [6, 2]);
  });
});
