/**
 * Emergency developer tool: reset (or recreate) the hidden superadmin password
 * directly in the local SQLite database (`ojordesk.db`).
 *
 * Close OjorDesk before running so the DB file is not locked.
 *
 * Usage (from `paie-desktop/`):
 *   npx tsx scripts/reset-superadmin.ts
 *   npx tsx scripts/reset-superadmin.ts --user=ojor_super
 *   npx tsx scripts/reset-superadmin.ts --password=MyNewPassword123
 *   npx tsx scripts/reset-superadmin.ts --db="C:\path\to\ojordesk.db"
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const ADMIN_ROLE_ID = '11111111-1111-4111-8111-111111111101';
const SCRYPT_OPTS = { N: 16384, r: 8, p: 1 } as const;

function parseArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const hit = process.argv.slice(2).find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length).trim() : undefined;
}

function defaultDbPath(): string {
  const appData =
    process.env.APPDATA ||
    path.join(os.homedir(), 'AppData', 'Roaming');
  return path.join(appData, 'dz.wilaya.ojordesk', 'ojordesk.db');
}

/** Matches `apps/desktop/src/features/auth/password.ts`: scrypt$saltB64$hashB64 */
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(Buffer.from(password, 'utf8'), salt, 32, SCRYPT_OPTS);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

/** Generates a strong, easy-to-type password without confusing chars (0/O, 1/l/I). */
function generatePassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const group = (len: number) => {
    const bytes = crypto.randomBytes(len);
    let out = '';
    for (let i = 0; i < len; i++) out += alphabet[bytes[i]! % alphabet.length];
    return out;
  };
  return `Ojor-${group(4)}-${group(4)}-${group(4)}`;
}

function main() {
  const dbPath = parseArg('db') || defaultDbPath();
  const username =
    parseArg('user') ||
    (process.env.VITE_OJOR_HIDDEN_ADMIN_USERNAME ?? '').trim() ||
    'ojor_super';
  const customPassword = parseArg('password');

  if (customPassword !== undefined && customPassword.length < 8) {
    console.error('Error: --password must be at least 8 characters.');
    process.exit(1);
  }

  if (!fs.existsSync(dbPath)) {
    console.error(`Error: Database not found at:\n  ${dbPath}`);
    console.error('Pass --db="C:\\path\\to\\ojordesk.db" if it is in another location.');
    process.exit(1);
  }

  const password = customPassword || generatePassword();
  const hash = hashPassword(password);
  const now = new Date().toISOString();

  // Safety copy before modifying the DB
  const stamp = now.replace(/[:.]/g, '-');
  const safetyPath = dbPath.replace(/\.db$/i, `.pre-superadmin-reset-${stamp}.db`);
  fs.copyFileSync(dbPath, safetyPath);

  const db = new DatabaseSync(dbPath);
  try {
    const existing = db
      .prepare(`SELECT id FROM users WHERE username = ? LIMIT 1`)
      .get(username) as { id: string } | undefined;

    let userId: string;
    let action: string;

    if (existing) {
      userId = existing.id;
      db.prepare(
        `UPDATE users
         SET password_hash = ?, is_active = 1, is_deleted = 0, updated_at = ?, is_synced = 0
         WHERE id = ?`,
      ).run(hash, now, userId);
      action = 'updated existing superadmin';
    } else {
      userId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO users (id, username, password_hash, display_name, is_active, created_at, updated_at, is_deleted, is_synced)
         VALUES (?, ?, ?, 'Super Admin', 1, ?, ?, 0, 0)`,
      ).run(userId, username, hash, now, now);
      action = 'created superadmin';
    }

    // Ensure admin role is attached
    const hasRole = db
      .prepare(
        `SELECT id FROM user_roles WHERE user_id = ? AND role_id = ? AND is_deleted = 0 LIMIT 1`,
      )
      .get(userId, ADMIN_ROLE_ID) as { id: string } | undefined;

    if (!hasRole) {
      db.prepare(
        `INSERT OR REPLACE INTO user_roles (id, user_id, role_id, created_at, updated_at, is_deleted, is_synced)
         VALUES (?, ?, ?, ?, ?, 0, 0)`,
      ).run(crypto.randomUUID(), userId, ADMIN_ROLE_ID, now, now);
    }

    console.log('');
    console.log('======================================================');
    console.log('  OjorDesk Superadmin Password Reset — SUCCESS');
    console.log('======================================================');
    console.log(`  Action      : ${action}`);
    console.log(`  Database    : ${dbPath}`);
    console.log(`  Safety copy : ${safetyPath}`);
    console.log('------------------------------------------------------');
    console.log(`  Username    : ${username}`);
    console.log(`  Password    : ${password}`);
    console.log('======================================================');
    console.log('  Save this password in your password manager, then');
    console.log('  open OjorDesk and sign in.');
    console.log('');
  } finally {
    db.close();
  }
}

main();
