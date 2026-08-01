#!/usr/bin/env node
/**
 * OjorDesk root control panel — run from paie-desktop/
 *
 *   npm run ojor
 *   npm run ojor -- help
 *   npm run ojor -- build --profile lan_hub
 *   .\ojor.cmd app
 */
import { spawn, execSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import {
  copyFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  unlinkSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const PROFILES_DIR = join(__dirname, 'profiles');
const SYNC_PORT = 8787;
const isWin = process.platform === 'win32';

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

function printHelp() {
  log(`
OjorDesk control panel (from paie-desktop/)

  npm run ojor                 Interactive menu
  npm run ojor -- <command>
  .\\ojor.cmd <command>         Windows shortcut

Commands:
  help                 This text
  menu                 Interactive menu
  app | dev            Tauri native window (tauri:dev)
  web                  Vite browser UI only
  server               Sync API (dev:server) → :${SYNC_PORT}
  stack                Server + app together
  kill-server          Free TCP port ${SYNC_PORT}
  migrate-server       Postgres migrations for apps/server
                       (Desktop SQLite migrates on app start)
  reset-server confirm Wipe sync Postgres tables (first empty state)
  reset-local confirm  Kill OjorDesk + delete local ojordesk.db
  build --profile <id> NSIS build with deploy bootstrap profile
  profiles             List build profiles
  test                 Shared + server tests
  status               Port ${SYNC_PORT} + quick hints

Build profiles (edit scripts/ojor/profiles/*.json once):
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
  npm run ojor -- build --profile standalone
  npm run ojor -- build --profile lan_hub
  npm run ojor -- build --profile cloud_active
  npm run ojor -- reset-server confirm
  npm run ojor -- reset-local confirm
  .\\ojor.cmd reset-local --yes
`);
}

function pidsOnPort(port) {
  const pids = new Set();
  try {
    if (isWin) {
      const out = execSync(`netstat -ano -p tcp`, { encoding: 'utf8' });
      const re = new RegExp(`[:.]${port}\\s+.+?LISTENING\\s+(\\d+)`, 'gi');
      let m;
      while ((m = re.exec(out)) !== null) pids.add(m[1]);
      // Also match 0.0.0.0:8787 / 127.0.0.1:8787 style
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

function status() {
  const pids = pidsOnPort(SYNC_PORT);
  log(`OjorDesk status (cwd=${ROOT})`);
  log(
    pids.length
      ? `  Sync port :${SYNC_PORT}  IN USE (pid ${pids.join(', ')})`
      : `  Sync port :${SYNC_PORT}  free`,
  );
  log(`  Profiles: ${listProfileIds().join(', ')}`);
  log('');
  log('Typical flow:');
  log('  1) npm run ojor -- migrate-server');
  log('  2) npm run ojor -- server');
  log('  3) npm run ojor -- app');
  log('  Or: npm run ojor -- stack');
  log('  Build: npm run ojor -- build --profile standalone|lan_hub|cloud_active');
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
    } else if (
      a === '--yes' ||
      a === '-y' ||
      a === '--confirm' ||
      a === '--force' ||
      a.toLowerCase() === 'confirm' ||
      a.toLowerCase() === 'yes' ||
      a.toLowerCase() === 'force'
    ) {
      flags.yes = true;
    } else {
      flags._ = flags._ || [];
      flags._.push(a);
    }
  }
  // npm may swallow --yes / --confirm as its own CLI config and not forward argv
  for (const key of ['npm_config_yes', 'npm_config_confirm', 'npm_config_force']) {
    const v = process.env[key];
    if (v !== undefined) flags.yes = true;
  }
  return { cmd, flags };
}

function localDbPath() {
  if (isWin) {
    const appdata = process.env.APPDATA || join(homedir(), 'AppData', 'Roaming');
    return join(appdata, 'dz.wilaya.ojordesk', 'ojordesk.db');
  }
  // Tauri app_data_dir on Linux/macOS
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'dz.wilaya.ojordesk', 'ojordesk.db');
  }
  return join(homedir(), '.local', 'share', 'dz.wilaya.ojordesk', 'ojordesk.db');
}

/** Force-close desktop / Tauri processes that lock ojordesk.db */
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
  // Dev Vite on Tauri port — does not hold DB, but stop stray tauri:dev stack noise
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

async function cmdBuild(flags) {
  const id = flags.profile;
  if (!id) {
    err('build requires --profile <id>');
    err(`Available: ${listProfileIds().join(', ')}`);
    process.exitCode = 1;
    return;
  }
  const profile = loadProfile(id);
  if (profile.tip) log(`Tip: ${profile.tip}`);
  log(`Building with profile "${profile.id}" (${profile.label || ''})`);
  for (const [k, v] of Object.entries(profile.env)) {
    log(`  ${k}=${v === '' ? '(empty)' : v}`);
  }
  const env = { ...process.env, ...profile.env };
  // Ensure string values
  for (const [k, v] of Object.entries(profile.env)) {
    env[k] = v == null ? '' : String(v);
  }
  await runNpm(['run', 'tauri:build'], { env });
}

async function cmdStack() {
  log(`Starting sync server on :${SYNC_PORT} …`);
  const server = spawn(isWin ? 'npm.cmd' : 'npm', ['run', 'dev:server'], {
    cwd: ROOT,
    env: process.env,
    stdio: 'inherit',
    shell: isWin,
  });
  // brief delay so migrate/listen can start
  await new Promise((r) => setTimeout(r, 1500));
  log('Starting Tauri app …');
  const app = spawn(isWin ? 'npm.cmd' : 'npm', ['run', 'tauri:dev'], {
    cwd: ROOT,
    env: process.env,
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
  log('Build profiles (scripts/ojor/profiles/):\n');
  for (const id of listProfileIds()) {
    const p = loadProfile(id);
    log(`  ${id}`);
    log(`    ${p.label || ''}`);
    log(`    mode=${p.env.VITE_OJOR_DEPLOY_MODE}`);
    log(`    url=${p.env.VITE_OJOR_SYNC_BASE_URL || '(empty)'}`);
    if (p.tip) log(`    tip: ${p.tip}`);
    log('');
  }
  log('Edit JSON files to set your LAN hub IP once, then:');
  log('  npm run ojor -- build --profile lan_hub');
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
    case 'app':
    case 'dev':
      await runNpm(['run', 'tauri:dev']);
      break;
    case 'web':
      await runNpm(['run', 'dev']);
      break;
    case 'server':
      await runNpm(['run', 'dev:server']);
      break;
    case 'stack':
      await cmdStack();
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
      status();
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
      key: 'r',
      label: 'Reset sync server DB (needs --yes confirm in prompt)',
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
      key: '7',
      label: 'Build NSIS (pick profile)',
      run: async () => {
        const ids = listProfileIds();
        log('Profiles:');
        ids.forEach((id, i) => log(`  ${i + 1}) ${id}`));
        const rl2 = createInterface({ input: process.stdin, output: process.stdout });
        const ans = (await ask(rl2, 'Profile number or id: ')).trim();
        rl2.close();
        let profile = ans;
        const n = Number(ans);
        if (Number.isInteger(n) && n >= 1 && n <= ids.length) profile = ids[n - 1];
        await runCommand('build', { profile });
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
  // npm run ojor -- app  → argv = ['app']
  const { cmd, flags } = parseArgs(argv);
  try {
    await runCommand(cmd, flags);
  } catch (e) {
    err(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  }
}

main();
