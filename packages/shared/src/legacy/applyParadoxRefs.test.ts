import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { applyParadoxBundle } from './applyParadoxBundle';
import type { ParadoxBundle } from './paradoxTypes';
import { newUuidFromLegacy } from './sql';

function freshDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE ref_service (id TEXT PRIMARY KEY, name_ar TEXT, name_fr TEXT,
      created_at TEXT, updated_at TEXT, is_deleted INT DEFAULT 0, is_synced INT DEFAULT 0);
    CREATE TABLE ref_bank (id TEXT PRIMARY KEY, code TEXT, abr_ar TEXT, abr_fr TEXT,
      default_account TEXT, payment_method_id TEXT, legacy_code TEXT,
      created_at TEXT, updated_at TEXT, is_deleted INT DEFAULT 0, is_synced INT DEFAULT 0);
    CREATE TABLE ref_grade (id TEXT PRIMARY KEY, code TEXT, name_ar TEXT, name_fr TEXT,
      created_at TEXT, updated_at TEXT, is_deleted INT DEFAULT 0, is_synced INT DEFAULT 0);
  `);
  return db;
}

function bundle(): ParadoxBundle {
  return {
    personnel: [],
    enfants: [],
    paie: [],
    decomptes: [],
    services: [{ CD_SERVICE: '01', SERVICE: 'المــــرســـــمين' }],
    banks: [{ CD_BANQUE: '18', BANQUE: 'ب.ت.م' }],
  } as unknown as ParadoxBundle;
}

/** Name-only lookup, like pull.ts — a garbled stored name never matches the real one. */
function run(db: DatabaseSync) {
  const byLabel = (table: string, col: string) => (label: string | null | undefined) => {
    if (!label) return null;
    const row = db.prepare(`SELECT id FROM ${table} WHERE ${col}=? AND is_deleted=0`).get(label) as
      | { id: string }
      | undefined;
    return row?.id ?? null;
  };
  return applyParadoxBundle(bundle(), {
    exec: (sql) => {
      db.exec(sql);
    },
    loadMap: () => new Map(),
    nowIso: () => '2026-12-22T09:00:00.000Z',
    ctxExtras: {
      resolveGradeId: () => null,
      resolveServiceId: byLabel('ref_service', 'name_ar'),
      resolveBankId: byLabel('ref_bank', 'code'),
      resolvePaymentMethodId: () => null,
      encodeField: (p) => p,
    },
  });
}

describe('Paradox refs import', () => {
  it('replaces a cp850-garbled service / bank name left by an earlier import', async () => {
    const db = freshDb();
    const svcId = newUuidFromLegacy('px-svc', '01');
    const bankId = newUuidFromLegacy('px-bank', '18');
    db.exec(`INSERT INTO ref_service (id, name_ar, name_fr) VALUES ('${svcId}', 'ÃßÒ▄▄▄▄ÐË▄▄▄▄▄ÒÝõ', 'ÃßÒ▄▄▄▄ÐË▄▄▄▄▄ÒÝõ')`);
    db.exec(`INSERT INTO ref_bank (id, code, abr_ar, abr_fr, legacy_code) VALUES ('${bankId}', '18', '╚.╩.Ò', '╚.╩.Ò', '18')`);

    const stats = await run(db);
    assert.deepEqual(stats.errors, []);

    const svc = db.prepare(`SELECT name_ar, name_fr FROM ref_service WHERE id=?`).get(svcId) as Record<string, string>;
    assert.equal(svc.name_ar, 'المــــرســـــمين');
    assert.equal(svc.name_fr, 'المــــرســـــمين');
    const bank = db.prepare(`SELECT abr_ar, abr_fr FROM ref_bank WHERE id=?`).get(bankId) as Record<string, string>;
    assert.equal(bank.abr_ar, 'ب.ت.م');
    assert.equal(bank.abr_fr, 'ب.ت.م');
    assert.equal((db.prepare(`SELECT COUNT(*) AS n FROM ref_service`).get() as { n: number }).n, 1);
  });

  it('inserts services / banks on a clean database', async () => {
    const db = freshDb();
    await run(db);
    const svc = db.prepare(`SELECT name_ar FROM ref_service`).all() as { name_ar: string }[];
    assert.deepEqual(svc.map((s) => s.name_ar), ['المــــرســـــمين']);
    const bank = db.prepare(`SELECT code, abr_ar FROM ref_bank`).all() as { code: string; abr_ar: string }[];
    assert.deepEqual(bank.map((b) => ({ ...b })), [{ code: '18', abr_ar: 'ب.ت.م' }]);
  });

  it('does not import the **** placeholder grade', async () => {
    const db = freshDb();
    const withStar = bundle();
    withStar.grades = [
      { CD_GRADE: '000', GRADE: '****' },
      { CD_GRADE: '008', GRADE: 'مفتش' },
    ];
    await applyParadoxBundle(withStar, {
      exec: (sql) => {
        db.exec(sql);
      },
      loadMap: () => new Map(),
      nowIso: () => '2026-12-22T09:00:00.000Z',
      ctxExtras: {
        resolveGradeId: () => null,
        resolveServiceId: () => null,
        resolveBankId: () => null,
        resolvePaymentMethodId: () => null,
        encodeField: (p) => p,
      },
    });
    const grades = db.prepare(`SELECT code, name_ar FROM ref_grade ORDER BY code`).all() as {
      code: string;
      name_ar: string;
    }[];
    assert.deepEqual(
      grades.map((g) => ({ ...g })),
      [{ code: '008', name_ar: 'مفتش' }],
    );
  });
});
