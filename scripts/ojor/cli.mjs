#!/usr/bin/env node
/**
 * OjorDesk root control panel — run from paie-desktop/
 *
 * Default runtime = **dev**. Builds default to **prod**.
 *
 *   npm run ojor
 *   npm run ojor -- help
 *   npm run ojor -- env set --mode lan_hub --host http://192.168.1.50:8787
 *   npm run ojor -- build --mode cloud_active --host https://sync.example.dz
 *   npm run ojor -- app --mode lan_hub --host http://192.168.1.50:8787
 *   .\ojor.cmd build --prod --mode standalone
 */
import { spawn, execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline';
import {
  copyFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const PROFILES_DIR = join(__dirname, 'profiles');
const LOCAL_CFG_PATH = join(__dirname, '.ojor-local.json');
const DESKTOP_ENV_PROD = join(ROOT, 'apps', 'desktop', '.env.production');
const SERVER_ENV_PROD = join(ROOT, 'apps', 'server', '.env.production');
const SYNC_PORT = 8787;
const isWin = process.platform === 'win32';

const DEPLOY_MODES = ['standalone', 'cloud_pending', 'cloud_active', 'lan_hub'];

function log(msg) {
  console.log(msg);
}

function err(msg) {
  console.error(msg);
}

function runNpm(args, { env = process.env, cwd = ROOT } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(isWin ? 'npm.cmd' : 'npm', args, {
      cwd,
      env: { ...env },
      stdio: 'inherit',
      shell: isWin,
    });
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (signal) reject(new Error(`killed by ${signal}`));
      else if (code !== 0) reject(new Error(`exit ${code}`));
      else resolve();
    });
  });
}

function listProfileIds() {
  if (!existsSync(PROFILES_DIR)) return [];
  return readdirSync(PROFILES_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace(/\.json$/, ''))
    .sort();
}

function loadProfile(id) {
  const path = join(PROFILES_DIR, `${id}.json`);
  if (!existsSync(path)) {
    throw new Error(
      `Unknown profile "${id}". Available: ${listProfileIds().join(', ') || '(none)'}`,
    );
  }
  const data = JSON.parse(readFileSync(path, 'utf8'));
  if (!data.env || typeof data.env !== 'object') {
    throw new Error(`Profile ${id} missing env object`);
  }
  return data;
}

function loadLocalCfg() {
  if (!existsSync(LOCAL_CFG_PATH)) return {};
  try {
    const data = JSON.parse(readFileSync(LOCAL_CFG_PATH, 'utf8'));
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

function saveLocalCfg(patch) {
  const next = { ...loadLocalCfg() };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === null) delete next[k];
    else next[k] = v;
  }
  writeFileSync(LOCAL_CFG_PATH, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  return next;
}

function clearLocalCfg() {
  if (existsSync(LOCAL_CFG_PATH)) unlinkSync(LOCAL_CFG_PATH);
}

function normalizeEnvName(raw) {
  if (!raw) return null;
  const v = String(raw).trim().toLowerCase();
  if (v === 'dev' || v === 'development') return 'dev';
  if (v === 'prod' || v === 'production') return 'prod';
  throw new Error(`Invalid --env "${raw}" (use dev|prod)`);
}

function normalizeMode(raw) {
  if (!raw) return null;
  const v = String(raw).trim().toLowerCase();
  if (!DEPLOY_MODES.includes(v)) {
    throw new Error(`Invalid --mode "${raw}". Use: ${DEPLOY_MODES.join(' | ')}`);
  }
  return v;
}

function normalizeHost(raw) {
  if (raw === undefined || raw === null) return null;
  return String(raw).trim();
}

/**
 * Resolve CLI + saved + profile overlays.
 * @param {object} flags
 * @param {{ defaultEnv?: 'dev'|'prod' }} opts — app/stack default **dev**; build default **prod**
 */
function resolveRuntime(flags, { defaultEnv = 'dev' } = {}) {
  const local = loadLocalCfg();
  const ojorEnv =
    normalizeEnvName(flags.env) ||
    normalizeEnvName(local.env) ||
    defaultEnv;

  let profile = null;
  const overlay = {};

  if (flags.profile) {
    profile = loadProfile(flags.profile);
    for (const [k, v] of Object.entries(profile.env)) {
      overlay[k] = v == null ? '' : String(v);
    }
  }

  const mode =
    normalizeMode(flags.mode) ||
    normalizeMode(local.mode) ||
    normalizeMode(overlay.VITE_OJOR_DEPLOY_MODE) ||
    null;

  // Explicit --host wins; else saved; else profile URL (if any)
  let host;
  if (flags.host !== undefined) host = normalizeHost(flags.host);
  else if (local.host !== undefined) host = normalizeHost(local.host);
  else if (overlay.VITE_OJOR_SYNC_BASE_URL !== undefined) {
    host = normalizeHost(overlay.VITE_OJOR_SYNC_BASE_URL);
  } else {
    host = null;
  }

  let encryptLocal;
  if (flags.encryptLocal !== undefined) encryptLocal = Boolean(flags.encryptLocal);
  else if (local.encryptLocal !== undefined) encryptLocal = Boolean(local.encryptLocal);
  else encryptLocal = null;

  let allowBddImport;
  if (flags.allowBddImport !== undefined) allowBddImport = Boolean(flags.allowBddImport);
  else if (local.allowBddImport !== undefined) allowBddImport = Boolean(local.allowBddImport);
  else allowBddImport = null;

  if (mode) {
    overlay.VITE_OJOR_DEPLOY_MODE = mode;
    overlay.OJOR_DEPLOY_MODE = mode;
  }
  if (host !== null) {
    overlay.VITE_OJOR_SYNC_BASE_URL = host;
    overlay.OJOR_PUBLIC_BASE_URL = host;
  }
  if (encryptLocal !== null) {
    overlay.VITE_OJOR_LOCAL_FIELD_CRYPTO = encryptLocal ? '1' : '0';
    overlay.OJOR_LOCAL_FIELD_CRYPTO = encryptLocal ? '1' : '0';
  }
  if (allowBddImport !== null) {
    overlay.VITE_OJOR_ALLOW_BDD_IMPORT = allowBddImport ? '1' : '0';
    overlay.OJOR_ALLOW_BDD_IMPORT = allowBddImport ? '1' : '0';
  }

  if (ojorEnv === 'prod') {
    overlay.NODE_ENV = 'production';
    overlay.VITE_OJOR_SHOW_ADVANCED_TOOLS = 'false';
    // Vite inlines every VITE_* into the bundle; keep the super password out of shipped builds.
    // A space (trimmed to '' in env.ts) because Windows drops empty env vars and .env.production would win.
    overlay.VITE_OJOR_HIDDEN_ADMIN_PASSWORD = ' ';
  } else {
    if (!overlay.NODE_ENV) overlay.NODE_ENV = 'development';
  }

  return { ojorEnv, mode, host, encryptLocal, allowBddImport, overlay, profile };
}

function mergeProcessEnv(overlay) {
  const env = { ...process.env };
  for (const [k, v] of Object.entries(overlay)) {
    env[k] = v == null ? '' : String(v);
  }
  return env;
}

function printResolved(runtime, { title = 'Effective config' } = {}) {
  log(title);
  log(`  env     = ${runtime.ojorEnv}`);
  log(`  mode    = ${runtime.mode || '(from .env / app_settings)'}`);
  log(`  host    = ${runtime.host === null ? '(from .env / app_settings)' : runtime.host || '(empty)'}`);
  log(
    `  encrypt = ${
      runtime.encryptLocal === null
        ? '(from .env / app_settings, default off)'
        : runtime.encryptLocal
          ? 'on (--encrypt-local)'
          : 'off'
    }`,
  );
  log(
    `  bddImport = ${
      runtime.allowBddImport === null
        ? '(from .env, default on)'
        : runtime.allowBddImport
          ? 'on (--allow-bdd-import)'
          : 'off (--no-allow-bdd-import)'
    }`,
  );
  if (runtime.profile) log(`  profile = ${runtime.profile.id}`);
  const keys = Object.keys(runtime.overlay).sort();
  if (keys.length) {
    log('  overlay:');
    for (const k of keys) {
      const v = runtime.overlay[k];
      log(`    ${k}=${v === '' ? '(empty)' : v}`);
    }
  }
}

function printHelp() {
  log(`
OjorDesk control panel (from paie-desktop/)

  npm run ojor                 Interactive menu
  npm run ojor -- <command>
  .\\ojor.cmd <command>         Windows shortcut

Default: **dev** for app/web/server/stack. **prod** for build (NSIS).

Commands:
  help                 This text
  menu                 Interactive menu
  env [show]           Show saved + effective CLI config (default env=dev)
  env set …            Save defaults (--env / --mode / --host / --encrypt-local / --allow-bdd-import)
  env init-prod        Generate real prod keys/users into .env.production (desktop+server)
  env clear            Clear saved CLI defaults (scripts/ojor/.ojor-local.json)
  app | dev            Tauri native window (tauri:dev)  [env=dev]
  web                  Vite browser UI only             [env=dev]
  server               Sync API (dev:server) → :${SYNC_PORT}
  stack                Server + app together
  kill-server          Free TCP port ${SYNC_PORT}
  migrate-server       Postgres migrations for apps/server
  reset-server confirm Wipe sync Postgres tables
  reset-local confirm  Kill OjorDesk + delete local ojordesk.db
  demo-reset confirm   Wipe local + server DB, seed fake presentation workers (no real PII)
  build …              NSIS installer                   [env=prod]
  profiles             List shortcut profiles
  test                 Shared + server tests
  status               Port ${SYNC_PORT} + current CLI env

Flags (most commands):
  --env dev|prod       Runtime/build flavor (alias: --dev / --prod)
  --mode <mode>        standalone | cloud_pending | cloud_active | lan_hub
  --host <url>         Sync URL (alias: --url)  e.g. http://192.168.1.10:8787
  --encrypt-local      Seed local field crypto ON (default OFF)
  --no-encrypt-local   Seed local field crypto OFF (plaintext *_enc)
  --profile <id>       Optional shortcut from scripts/ojor/profiles/
  --yes / confirm      Required for destructive reset-*

Saved profiles (optional shortcuts — prefer --mode/--host for control):
${listProfileIds()
  .map((id) => {
    try {
      const p = loadProfile(id);
      const mode = p.env.VITE_OJOR_DEPLOY_MODE ?? '?';
      const url = p.env.VITE_OJOR_SYNC_BASE_URL ?? '';
      return `  ${id.padEnd(16)} mode=${mode}  url=${url || '(empty)'}`;
    } catch {
      return `  ${id}`;
    }
  })
  .join('\n')}

Examples:
  npm run ojor -- env set --mode lan_hub --host http://192.168.1.50:8787
  npm run ojor -- env init-prod
  npm run ojor -- env show
  npm run ojor -- app
  npm run ojor -- app --mode lan_hub --host http://192.168.1.50:8787
  npm run ojor -- build --mode standalone
  npm run ojor -- build --mode cloud_active --host https://sync.wilaya.dz
  npm run ojor -- build --mode lan_hub --host http://192.168.1.10:8787
  npm run ojor -- build --profile lan_hub --host http://192.168.1.55:8787
  npm run ojor -- stack --mode cloud_active --host http://127.0.0.1:8787
  npm run ojor -- demo-reset confirm
  npm run ojor -- demo-reset confirm --workers 15
`);
}

function pidsOnPort(port) {
  const pids = new Set();
  try {
    if (isWin) {
      const out = execSync(`netstat -ano -p tcp`, { encoding: 'utf8' });
      for (const line of out.split(/\r?\n/)) {
        if (!/LISTENING/i.test(line)) continue;
        if (!line.includes(`:${port}`) && !line.includes(`.${port}`)) continue;
        const parts = line.trim().split(/\s+/);
        const pid = parts[parts.length - 1];
        if (/^\d+$/.test(pid) && pid !== '0') pids.add(pid);
      }
    } else {
      try {
        const out = execSync(`lsof -tiTCP:${port} -sTCP:LISTEN`, {
          encoding: 'utf8',
        });
        for (const pid of out.split(/\s+/)) {
          if (/^\d+$/.test(pid)) pids.add(pid);
        }
      } catch {
        /* nothing listening */
      }
    }
  } catch {
    /* ignore */
  }
  return [...pids];
}

function killServer() {
  const pids = pidsOnPort(SYNC_PORT);
  if (pids.length === 0) {
    log(`No process listening on :${SYNC_PORT}`);
    return;
  }
  for (const pid of pids) {
    try {
      if (isWin) {
        execSync(`taskkill /PID ${pid} /F`, { stdio: 'inherit' });
      } else {
        process.kill(Number(pid), 'SIGTERM');
      }
      log(`Killed PID ${pid} on :${SYNC_PORT}`);
    } catch (e) {
      err(`Failed to kill ${pid}: ${e instanceof Error ? e.message : e}`);
    }
  }
}

function status(flags = {}) {
  const pids = pidsOnPort(SYNC_PORT);
  const runtime = resolveRuntime(flags, { defaultEnv: 'dev' });
  log(`OjorDesk status (cwd=${ROOT})`);
  log(
    pids.length
      ? `  Sync port :${SYNC_PORT}  IN USE (pid ${pids.join(', ')})`
      : `  Sync port :${SYNC_PORT}  free`,
  );
  log(`  Profiles: ${listProfileIds().join(', ')}`);
  log(`  Local cfg: ${existsSync(LOCAL_CFG_PATH) ? LOCAL_CFG_PATH : '(none — defaults)'}`);
  printResolved(runtime, { title: '  CLI effective (default env=dev):' });
  log('');
  log('Typical flow:');
  log('  1) npm run ojor -- env set --mode lan_hub --host http://<hub-ip>:8787');
  log('  2) npm run ojor -- migrate-server');
  log('  3) npm run ojor -- stack');
  log('  Build prod: npm run ojor -- build --mode <mode> --host <url>');
}

function parseArgs(argv) {
  const args = [...argv];
  const cmd = (args.shift() || '').toLowerCase();
  const flags = {};
  while (args.length) {
    const a = args.shift();
    if (a === '--profile' || a === '-p') {
      flags.profile = args.shift();
    } else if (a.startsWith('--profile=')) {
      flags.profile = a.slice('--profile='.length);
    } else if (a === '--env' || a === '-e') {
      flags.env = args.shift();
    } else if (a.startsWith('--env=')) {
      flags.env = a.slice('--env='.length);
    } else if (a === '--prod' || a === '--production') {
      flags.env = 'prod';
    } else if (a === '--dev' || a === '--development') {
      flags.env = 'dev';
    } else if (a === '--mode' || a === '-m') {
      flags.mode = args.shift();
    } else if (a.startsWith('--mode=')) {
      flags.mode = a.slice('--mode='.length);
    } else if (a === '--host' || a === '--url' || a === '-u') {
      flags.host = args.shift();
    } else if (a.startsWith('--host=')) {
      flags.host = a.slice('--host='.length);
    } else if (a.startsWith('--url=')) {
      flags.host = a.slice('--url='.length);
    } else if (a === '--encrypt-local') {
      flags.encryptLocal = true;
    } else if (a === '--no-encrypt-local') {
      flags.encryptLocal = false;
    } else if (a === '--allow-bdd-import') {
      flags.allowBddImport = true;
    } else if (a === '--no-allow-bdd-import') {
      flags.allowBddImport = false;
    } else if (a.startsWith('--allow-bdd-import=')) {
      const v = a.slice('--allow-bdd-import='.length).trim().toLowerCase();
      flags.allowBddImport = ['1', 'true', 'yes', 'on'].includes(v);
    } else if (a === '--force' || a === '-f') {
      flags.force = true;
      flags.yes = true;
    } else if (a === '--workers') {
      flags.workers = args.shift();
    } else if (a.startsWith('--workers=')) {
      flags.workers = a.slice('--workers='.length);
    } else if (
      a === '--yes' ||
      a === '-y' ||
      a === '--confirm' ||
      a.toLowerCase() === 'confirm' ||
      a.toLowerCase() === 'yes' ||
      a.toLowerCase() === 'force'
    ) {
      flags.yes = true;
      if (a.toLowerCase() === 'force') flags.force = true;
    } else {
      flags._ = flags._ || [];
      flags._.push(a);
    }
  }
  for (const key of ['npm_config_yes', 'npm_config_confirm', 'npm_config_force']) {
    if (process.env[key] !== undefined) flags.yes = true;
  }
  return { cmd, flags };
}

function localDbPath() {
  if (isWin) {
    const appdata = process.env.APPDATA || join(homedir(), 'AppData', 'Roaming');
    return join(appdata, 'dz.wilaya.ojordesk', 'ojordesk.db');
  }
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'dz.wilaya.ojordesk', 'ojordesk.db');
  }
  return join(homedir(), '.local', 'share', 'dz.wilaya.ojordesk', 'ojordesk.db');
}

function killOjorDeskApps() {
  const names = isWin
    ? ['OjorDesk.exe', 'ojordesk.exe', 'ojor-desk.exe']
    : ['OjorDesk', 'ojordesk'];
  for (const name of names) {
    try {
      if (isWin) {
        execSync(`taskkill /IM "${name}" /F /T`, {
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        log(`Killed ${name}`);
      } else {
        execSync(`pkill -f ${name}`, { stdio: ['ignore', 'pipe', 'pipe'] });
        log(`Killed processes matching ${name}`);
      }
    } catch {
      /* not running */
    }
  }
  for (const port of [1420]) {
    for (const pid of pidsOnPort(port)) {
      try {
        if (isWin) {
          execSync(`taskkill /PID ${pid} /F /T`, { stdio: ['ignore', 'pipe', 'pipe'] });
        } else {
          process.kill(Number(pid), 'SIGTERM');
        }
        log(`Killed PID ${pid} on :${port}`);
      } catch {
        /* ignore */
      }
    }
  }
}

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function tryDeleteFile(path) {
  for (let i = 0; i < 8; i++) {
    try {
      if (existsSync(path)) unlinkSync(path);
      return true;
    } catch (e) {
      if (i === 7) throw e;
      await sleepMs(250);
    }
  }
  return false;
}

async function cmdResetLocal(flags) {
  if (!flags.yes) {
    err('Refusing to delete local DB without confirmation');
    err('  npm run ojor -- reset-local confirm');
    err('  .\\ojor.cmd reset-local --yes');
    err(`  Target: ${localDbPath()}`);
    process.exitCode = 1;
    return;
  }
  log('Force-closing OjorDesk / Tauri (if running)…');
  killOjorDeskApps();
  await sleepMs(600);

  const dest = localDbPath();
  if (!existsSync(dest)) {
    log(`No local DB at ${dest} (already clean)`);
    return;
  }
  const stamp = Math.floor(Date.now() / 1000);
  const safety = dest.replace(/\.db$/i, `.pre-reset-${stamp}.db`);
  copyFileSync(dest, safety);
  await tryDeleteFile(dest);
  for (const suffix of ['-wal', '-shm', '-journal']) {
    const side = `${dest}${suffix}`;
    if (!existsSync(side)) continue;
    try {
      await tryDeleteFile(side);
    } catch {
      /* ignore */
    }
  }
  log(`Deleted ${dest}`);
  log(`Safety copy: ${safety}`);
  log('Next app start recreates DB + migrations. Keyring keys unchanged.');
}

async function cmdResetServer(flags) {
  if (!flags.yes) {
    err('Refusing to wipe sync DB without confirmation');
    err('  npm run ojor -- reset-server confirm');
    err('  (uses DATABASE_URL in apps/server/.env — cPanel remote OK)');
    process.exitCode = 1;
    return;
  }
  log('Truncating sync_records + sync_media (@paie/server)…');
  await runNpm(['run', 'reset', '-w', '@paie/server', '--', '--confirm']);
}

/**
 * Wipe local + sync DB, then write a fresh AppData DB with fake demo workers.
 * Safe for presentations — no real employee names / NIN / accounts.
 */
async function cmdDemoReset(flags) {
  if (!flags.yes) {
    err('Refusing to wipe DBs + seed demo without confirmation');
    err('  npm run ojor -- demo-reset confirm');
    err('  .\\ojor.cmd demo-reset --yes');
    err(`  Local DB: ${localDbPath()}`);
    err('  Also truncates sync Postgres (if configured).');
    process.exitCode = 1;
    return;
  }

  const workers =
    Number(flags.workers || process.env.OJOR_DEMO_WORKERS || '12') || 12;

  log('=== demo-reset: presentation data (fake names only) ===');
  log('1/3 Force-close app + delete local ojordesk.db…');
  await cmdResetLocal({ yes: true });

  log('2/3 Wipe sync server DB (if available)…');
  try {
    await cmdResetServer({ yes: true });
  } catch (e) {
    err(
      `Server wipe skipped/failed: ${e instanceof Error ? e.message : String(e)}`,
    );
    err('(Continue — local demo DB will still be created.)');
  }

  log(`3/3 Seed ${workers} fake workers + current-month payslips…`);
  const env = {
    ...process.env,
    OJOR_DEMO_WORKERS: String(workers),
    OJOR_DEMO_DB_PATH: localDbPath(),
  };
  await new Promise((resolve, reject) => {
    const child = spawn(
      isWin ? 'npx.cmd' : 'npx',
      ['tsx', 'scripts/demo/build-demo-db.ts'],
      { cwd: ROOT, env, stdio: 'inherit', shell: isWin },
    );
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`build-demo-db exited ${code}`));
    });
    child.on('error', reject);
  });

  log('');
  log('Done. Start the app:');
  log('  npm run ojor -- app');
  log('  or: npm run ojor -- stack');
  log('Logins: admin / CHANGE_ME_admin  | accountant / CHANGE_ME_accountant');
  log('Workers: DEMO-001 … (Arabic/French fake names — not real staff)');
}

function genHex32() {
  return randomBytes(32).toString('hex');
}

function genPass(prefix) {
  return `${prefix}-${randomBytes(6).toString('base64url')}`;
}

function cmdEnvInitProd(flags) {
  const force = Boolean(flags.yes || flags.force);
  if (!force && (existsSync(DESKTOP_ENV_PROD) || existsSync(SERVER_ENV_PROD))) {
    err('Prod env already exists. Re-generate with:');
    err('  npm run ojor -- env init-prod --force');
    err(`  desktop: ${DESKTOP_ENV_PROD}`);
    err(`  server:  ${SERVER_ENV_PROD}`);
    process.exitCode = 1;
    return;
  }

  const hmac = genHex32();
  const e2ee = genHex32();
  const superPass = genPass('OjorSuper');
  const adminPass = genPass('OjorAdmin');
  const acctPass = genPass('OjorAcct');
  const persPass = genPass('OjorPers');

  // Keep existing Postgres URL if present (dev or prior prod)
  let databaseUrl =
    'postgres://ojor:CHANGE_ME@127.0.0.1:5432/ojordesk_sync';
  for (const p of [
    SERVER_ENV_PROD,
    join(ROOT, 'apps', 'server', '.env'),
  ]) {
    if (!existsSync(p)) continue;
    const m = readFileSync(p, 'utf8').match(/^DATABASE_URL=(.+)$/m);
    if (m?.[1]?.trim()) {
      databaseUrl = m[1].trim();
      break;
    }
  }

  const desktop = `# OjorDesk desktop — PRODUCTION (gitignored)
# Generated by: npm run ojor -- env init-prod
# CLI --mode / --host still override deploy mode + sync URL per build.
#
# Fresh SQLite seeds CHANGE_ME_* from migration 005 until you change passwords
# in Admin → App logins (use the passwords below as targets).

VITE_OJOR_DEPLOY_MODE=standalone
VITE_OJOR_SYNC_BASE_URL=

VITE_OJOR_INSTITUTION_ID=wilaya-prod
VITE_OJOR_DEVICE_LABEL=wilaya-pc

VITE_OJOR_HMAC_APP_SECRET=${hmac}
VITE_OJOR_E2EE_MASTER_KEY_HEX=${e2ee}

VITE_OJOR_HIDDEN_ADMIN_USERNAME=ojor_super
VITE_OJOR_HIDDEN_ADMIN_PASSWORD=${superPass}

OJOR_SEED_ADMIN_PASSWORD=${adminPass}
OJOR_SEED_ACCOUNTANT_PASSWORD=${acctPass}
OJOR_SEED_PERSONNEL_PASSWORD=${persPass}
OJOR_SEED_EMPLOYEE_LIMIT=0

VITE_OJOR_SYNC_AUTO=false
VITE_OJOR_ALLOW_MODE_OVERRIDE_IN_UI=true
VITE_OJOR_SHOW_ADVANCED_TOOLS=false
`;

  const server = `# OjorDesk sync server — PRODUCTION (gitignored)
# Generated by: npm run ojor -- env init-prod
# HMAC + institution match desktop .env.production

NODE_ENV=production
PORT=8787
OJOR_DEPLOY_MODE=cloud_active
OJOR_PUBLIC_BASE_URL=http://127.0.0.1:8787

OJOR_ALLOWED_USER_AGENT=PaieDesktop/1.0 (Tauri; Local-First)

OJOR_HMAC_APP_SECRET=${hmac}
OJOR_HMAC_MAX_SKEW_SEC=30

DATABASE_URL=${databaseUrl}

OJOR_HIDDEN_ADMIN_USERNAME=ojor_super
OJOR_HIDDEN_ADMIN_PASSWORD=${superPass}

OJOR_ALLOWED_INSTITUTION_IDS=wilaya-prod
`;

  writeFileSync(DESKTOP_ENV_PROD, desktop, 'utf8');
  writeFileSync(SERVER_ENV_PROD, server, 'utf8');

  log(`Wrote ${DESKTOP_ENV_PROD}`);
  log(`Wrote ${SERVER_ENV_PROD}`);
  log('');
  log('Prod credentials (save offline — not committed):');
  log(`  institution     = wilaya-prod`);
  log(`  ojor_super      = ${superPass}`);
  log(`  admin (target)  = ${adminPass}`);
  log(`  accountant      = ${acctPass}`);
  log(`  personnel       = ${persPass}`);
  log(`  HMAC            = ${hmac.slice(0, 12)}… (${hmac.length} hex)`);
  log(`  E2EE            = ${e2ee.slice(0, 12)}… (${e2ee.length} hex)`);
  log('');
  log('Build: npm run ojor -- build --mode standalone');
  log('Cloud: npm run ojor -- build --mode cloud_active --host https://…');
  log('First login on fresh DB is still CHANGE_ME_* until Admin password change.');
}

async function cmdEnv(flags) {
  const sub = (flags._?.[0] || 'show').toLowerCase();

  if (sub === 'clear') {
    clearLocalCfg();
    log(`Cleared ${LOCAL_CFG_PATH}`);
    log('Next commands use only .env files + per-invocation flags.');
    return;
  }

  if (sub === 'init-prod' || sub === 'initprod' || sub === 'prod') {
    flags.force = flags.force || flags.yes;
    // also accept bare --force as leftover in _
    if ((flags._ || []).some((a) => a === '--force' || a === '-f')) flags.force = true;
    cmdEnvInitProd(flags);
    return;
  }

  if (sub === 'set') {
    const patch = {};
    if (flags.env !== undefined) patch.env = normalizeEnvName(flags.env);
    if (flags.mode !== undefined) patch.mode = normalizeMode(flags.mode);
    if (flags.host !== undefined) patch.host = normalizeHost(flags.host);
    if (flags.profile !== undefined) patch.profile = flags.profile;
    if (flags.encryptLocal !== undefined) patch.encryptLocal = Boolean(flags.encryptLocal);
    if (flags.allowBddImport !== undefined) patch.allowBddImport = Boolean(flags.allowBddImport);

    if (!Object.keys(patch).length) {
      err(
        'env set needs at least one of: --env --mode --host --encrypt-local --allow-bdd-import [--profile]',
      );
      process.exitCode = 1;
      return;
    }
    const saved = saveLocalCfg(patch);
    log(`Saved ${LOCAL_CFG_PATH}`);
    log(JSON.stringify(saved, null, 2));
    printResolved(resolveRuntime({}, { defaultEnv: 'dev' }), {
      title: 'Effective now (dev default):',
    });
    return;
  }

  if (sub !== 'show') {
    err(`Unknown env subcommand: ${sub} (use show | set | clear | init-prod)`);
    process.exitCode = 1;
    return;
  }

  const local = loadLocalCfg();
  log('Saved CLI defaults (scripts/ojor/.ojor-local.json):');
  if (!Object.keys(local).length) log('  (none)');
  else log(JSON.stringify(local, null, 2));
  log('');
  printResolved(resolveRuntime(flags, { defaultEnv: 'dev' }), {
    title: 'Effective for app/stack (default env=dev):',
  });
  log('');
  printResolved(resolveRuntime(flags, { defaultEnv: 'prod' }), {
    title: 'Effective for build (default env=prod):',
  });
  log('');
  log(`Desktop prod: ${existsSync(DESKTOP_ENV_PROD) ? DESKTOP_ENV_PROD : '(missing — run env init-prod)'}`);
  log(`Server prod:  ${existsSync(SERVER_ENV_PROD) ? SERVER_ENV_PROD : '(missing — run env init-prod)'}`);
}

async function cmdBuild(flags) {
  const runtime = resolveRuntime(flags, { defaultEnv: 'prod' });
  if (runtime.profile?.tip) log(`Tip: ${runtime.profile.tip}`);
  printResolved(runtime, { title: 'Building NSIS with:' });

  if (!runtime.mode && !flags.profile) {
    log('');
    log('Note: no --mode/--profile — Vite will use apps/desktop/.env.production (+ .env).');
    log('Prefer: npm run ojor -- build --mode standalone');
    log('     or: npm run ojor -- build --mode lan_hub --host http://192.168.x.x:8787');
  }

  if (
    (runtime.mode === 'cloud_active' || runtime.mode === 'lan_hub') &&
    (runtime.host === null || runtime.host === '')
  ) {
    err(`mode=${runtime.mode} needs a sync host. Pass --host <url> or: env set --host …`);
    process.exitCode = 1;
    return;
  }

  const env = mergeProcessEnv(runtime.overlay);
  await runNpm(['run', 'tauri:build'], { env });
}

async function cmdStack(flags) {
  const runtime = resolveRuntime(flags, { defaultEnv: 'dev' });
  printResolved(runtime, { title: 'Starting stack with:' });
  const env = mergeProcessEnv(runtime.overlay);

  log(`Starting sync server on :${SYNC_PORT} …`);
  const server = spawn(isWin ? 'npm.cmd' : 'npm', ['run', 'dev:server'], {
    cwd: ROOT,
    env,
    stdio: 'inherit',
    shell: isWin,
  });
  await new Promise((r) => setTimeout(r, 1500));
  log('Starting Tauri app …');
  const app = spawn(isWin ? 'npm.cmd' : 'npm', ['run', 'tauri:dev'], {
    cwd: ROOT,
    env,
    stdio: 'inherit',
    shell: isWin,
  });

  const shutdown = () => {
    try {
      if (!server.killed) server.kill('SIGTERM');
    } catch {
      /* ignore */
    }
    try {
      if (!app.killed) app.kill('SIGTERM');
    } catch {
      /* ignore */
    }
    if (isWin) {
      try {
        killServer();
      } catch {
        /* ignore */
      }
    }
  };
  process.on('SIGINT', () => {
    shutdown();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    shutdown();
    process.exit(0);
  });

  await new Promise((resolve) => {
    let left = 2;
    const done = () => {
      left -= 1;
      if (left <= 0) resolve();
    };
    server.on('exit', done);
    app.on('exit', done);
  });
  shutdown();
}

function printProfiles() {
  log('Shortcut profiles (scripts/ojor/profiles/) — optional; prefer --mode/--host:\n');
  for (const id of listProfileIds()) {
    const p = loadProfile(id);
    log(`  ${id}`);
    log(`    ${p.label || ''}`);
    log(`    mode=${p.env.VITE_OJOR_DEPLOY_MODE}`);
    log(`    url=${p.env.VITE_OJOR_SYNC_BASE_URL || '(empty)'}`);
    if (p.tip) log(`    tip: ${p.tip}`);
    log('');
  }
  log('Examples:');
  log('  npm run ojor -- build --mode lan_hub --host http://192.168.1.10:8787');
  log('  npm run ojor -- env set --mode cloud_active --host https://sync.example.dz');
}

async function runWithDevEnv(flags, npmArgs) {
  const runtime = resolveRuntime(flags, { defaultEnv: 'dev' });
  printResolved(runtime, { title: 'Running with:' });
  await runNpm(npmArgs, { env: mergeProcessEnv(runtime.overlay) });
}

async function runCommand(cmd, flags) {
  switch (cmd) {
    case '':
    case 'menu':
      await interactiveMenu();
      break;
    case 'help':
    case '-h':
    case '--help':
      printHelp();
      break;
    case 'env':
      await cmdEnv(flags);
      break;
    case 'app':
    case 'dev':
      await runWithDevEnv(flags, ['run', 'tauri:dev']);
      break;
    case 'web':
      await runWithDevEnv(flags, ['run', 'dev']);
      break;
    case 'server':
      await runWithDevEnv(flags, ['run', 'dev:server']);
      break;
    case 'stack':
      await cmdStack(flags);
      break;
    case 'kill-server':
    case 'kill':
      killServer();
      break;
    case 'migrate-server':
    case 'migrate':
      log('Running Postgres migrate (@paie/server)…');
      log('(Desktop SQLite migrations run automatically when the app starts.)');
      await runNpm(['run', 'migrate', '-w', '@paie/server']);
      break;
    case 'reset-server':
      await cmdResetServer(flags);
      break;
    case 'reset-local':
      await cmdResetLocal(flags);
      break;
    case 'demo-reset':
    case 'demo':
      await cmdDemoReset(flags);
      break;
    case 'build':
      await cmdBuild(flags);
      break;
    case 'profiles':
      printProfiles();
      break;
    case 'test':
      await runNpm(['test']);
      break;
    case 'status':
      status(flags);
      break;
    default:
      err(`Unknown command: ${cmd}`);
      printHelp();
      process.exitCode = 1;
  }
}

function ask(rl, question) {
  return new Promise((resolve) => rl.question(question, resolve));
}

async function interactiveMenu() {
  const items = [
    { key: '1', label: 'App (Tauri dev)', run: () => runCommand('app', {}) },
    { key: '2', label: 'Web (Vite only)', run: () => runCommand('web', {}) },
    { key: '3', label: 'Sync server', run: () => runCommand('server', {}) },
    { key: '4', label: 'Stack (server + app)', run: () => runCommand('stack', {}) },
    { key: '5', label: 'Kill sync server (:8787)', run: () => runCommand('kill-server', {}) },
    { key: '6', label: 'Migrate server (Postgres)', run: () => runCommand('migrate-server', {}) },
    {
      key: 'e',
      label: 'Env show / set (mode + host)',
      run: async () => {
        const rl2 = createInterface({ input: process.stdin, output: process.stdout });
        log('  s) show   m) set mode+host   c) clear');
        const sub = (await ask(rl2, 'Env action: ')).trim().toLowerCase();
        if (sub === 'c') {
          rl2.close();
          await runCommand('env', { _: ['clear'] });
          return;
        }
        if (sub === 'm' || sub === 'set') {
          const mode = (await ask(rl2, `Mode (${DEPLOY_MODES.join('|')}): `)).trim();
          const host = (await ask(rl2, 'Host URL (empty OK for standalone): ')).trim();
          rl2.close();
          const flags = { _: ['set'] };
          if (mode) flags.mode = mode;
          if (host !== '') flags.host = host;
          else if (mode === 'standalone' || mode === 'cloud_pending') flags.host = '';
          await runCommand('env', flags);
          return;
        }
        rl2.close();
        await runCommand('env', { _: ['show'] });
      },
    },
    {
      key: 'r',
      label: 'Reset sync server DB (needs YES)',
      run: async () => {
        const rl2 = createInterface({ input: process.stdin, output: process.stdout });
        const ans = (await ask(rl2, 'Type YES to wipe sync Postgres: ')).trim();
        rl2.close();
        if (ans !== 'YES') {
          log('Cancelled');
          return;
        }
        await runCommand('reset-server', { yes: true });
      },
    },
    {
      key: 'l',
      label: 'Reset local ojordesk.db (close app first)',
      run: async () => {
        const rl2 = createInterface({ input: process.stdin, output: process.stdout });
        log(`Target: ${localDbPath()}`);
        const ans = (await ask(rl2, 'Type YES to delete local DB: ')).trim();
        rl2.close();
        if (ans !== 'YES') {
          log('Cancelled');
          return;
        }
        await runCommand('reset-local', { yes: true });
      },
    },
    {
      key: 'd',
      label: 'Demo reset (wipe + fake workers for presentation)',
      run: async () => {
        const rl2 = createInterface({ input: process.stdin, output: process.stdout });
        log(`Wipes local DB + sync server, then seeds fake DEMO-* workers.`);
        log(`Target: ${localDbPath()}`);
        const ans = (await ask(rl2, 'Type YES to wipe + seed demo: ')).trim();
        const n = (await ask(rl2, 'Worker count [12]: ')).trim();
        rl2.close();
        if (ans !== 'YES') {
          log('Cancelled');
          return;
        }
        const flags = { yes: true };
        if (n) flags.workers = n;
        await runCommand('demo-reset', flags);
      },
    },
    {
      key: '7',
      label: 'Build NSIS prod (mode + host)',
      run: async () => {
        const rl2 = createInterface({ input: process.stdin, output: process.stdout });
        log(`Modes: ${DEPLOY_MODES.join(', ')}`);
        log(`Profiles: ${listProfileIds().join(', ')} (optional)`);
        const modeOrProfile = (
          await ask(rl2, 'Mode or profile id [standalone]: ')
        ).trim();
        const host = (await ask(rl2, 'Host URL (required for cloud/lan; empty=standalone): ')).trim();
        rl2.close();
        const flags = { env: 'prod' };
        const id = modeOrProfile || 'standalone';
        if (DEPLOY_MODES.includes(id)) flags.mode = id;
        else flags.profile = id;
        if (host !== '') flags.host = host;
        else if (flags.mode === 'standalone' || flags.mode === 'cloud_pending') flags.host = '';
        await runCommand('build', flags);
      },
    },
    { key: '8', label: 'List profiles', run: () => runCommand('profiles', {}) },
    { key: '9', label: 'Test', run: () => runCommand('test', {}) },
    { key: '0', label: 'Status', run: () => runCommand('status', {}) },
    { key: 'h', label: 'Help', run: () => runCommand('help', {}) },
    { key: 'q', label: 'Quit', run: async () => {} },
  ];

  log('\n=== OjorDesk control panel ===\n');
  for (const it of items) log(`  ${it.key}) ${it.label}`);
  log('');

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const choice = (await ask(rl, 'Choose: ')).trim().toLowerCase();
  rl.close();

  const hit = items.find((it) => it.key === choice);
  if (!hit) {
    err('Invalid choice');
    process.exitCode = 1;
    return;
  }
  if (hit.key === 'q') return;
  await hit.run();
}

async function main() {
  process.chdir(ROOT);
  const argv = process.argv.slice(2);
  const { cmd, flags } = parseArgs(argv);
  try {
    await runCommand(cmd, flags);
  } catch (e) {
    err(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  }
}

main();
