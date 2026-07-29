# OjorDesk — Operator & Developer Guide

Algerian public-sector **local-first** payroll desktop app (أجور + Desk).

**Who this file is for:** you (run/dev/prod), and AI agents (read this for commands, env, DB reset, legacy import, cutover).

**New agent chat?** Also read [`OJOR_DESK_CONTEXT.md`](./OJOR_DESK_CONTEXT.md) + [`AGENTS.md`](./AGENTS.md) + [`DESIGN.md`](./DESIGN.md) (Windows-dense UI).

---

## Quick vocabulary

| Word | Meaning |
|------|---------|
| **Worker** | Employee you pay — SQLite `employees` (from legacy `t_personnel`) |
| **App login** | Who opens the app — SQLite `users` (`admin` / `accountant` / `personnel`) |
| **Legacy** | Old Delphi app + SQL Server DB `personnel` |
| **Deploy mode** | `standalone` \| `cloud_pending` \| `cloud_active` (see env) |

---

## Prerequisites

- Node.js 20+ and npm
- For native window: Rust + Visual Studio Build Tools (MSVC) + WebView2
- Optional: SQL Server with DB `personnel` (legacy workers import)

---

## First-time setup

```bash
cd paie-desktop
npm install

# Desktop env (copy then edit)
copy apps\desktop\.env.example apps\desktop\.env

# Optional: legacy import env
copy scripts\legacy-import\.env.example scripts\legacy-import\.env
```

On Linux/macOS use `cp` instead of `copy`.

---

## Commands you will use

Run from `paie-desktop/`:

| Goal | Command |
|------|---------|
| Browser UI only | `npm run dev` → http://localhost:1420 |
| Native Tauri window | `npm run tauri:dev` (needs MSVC env on Windows) |
| Production desktop build | `npm run tauri:build` |
| Sync API (local) | `npm run dev:server` → http://127.0.0.1:8787 |
| Pull workers from SQL Server (incremental) | `npm run legacy:pull -- --mode incremental --sqlite .data/ojordesk-import.db` |
| Full cutover pull | `npm run legacy:pull -- --mode full --sqlite .data/ojordesk-import.db` |
| Regenerate anonymized test seed (migration 005) | `npm run legacy:seed-anonymized` |
| Validate migrations 001–005 | `node packages/shared/scripts/validate-migrations.cjs` |

### Windows + Tauri (MSVC)

If Rust link fails, open **x64 Native Tools** or run:

```bat
"C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat"
cd paie-desktop
npx tauri dev
```

### In-app legacy pull

With `npm run tauri:dev`, use the panel **Legacy pull — workers** (hidden admin area on the home screen):

- **Pull updates** = incremental (new/changed workers + payslips)
- **Full migrate** = cutover upsert from SQL Server `personnel`

Browser-only `npm run dev` cannot call SQL Server; use CLI or Tauri.

---

## Environment files

| File | Role |
|------|------|
| [`apps/desktop/.env.example`](./apps/desktop/.env.example) | Template — copy to `.env` |
| `apps/desktop/.env` | Your local values (**gitignored**) |
| [`scripts/legacy-import/.env.example`](./scripts/legacy-import/.env.example) | Legacy SQL Server host/DB |
| [`apps/server/.env.example`](./apps/server/.env.example) | Sync server Express + Postgres + HMAC |
| [`.env.example`](./.env.example) | Monorepo overview of names |

**Never commit real `.env` files or production secrets.**

### Important variables (desktop)

```env
# How the PC behaves with cloud
VITE_OJOR_DEPLOY_MODE=standalone   # standalone (default) | cloud_pending | cloud_active

# Empty until sync server exists
VITE_OJOR_SYNC_BASE_URL=

VITE_OJOR_INSTITUTION_ID=wilaya-local-dev

# DEV bootstrap only — rotate for real installs; prod → keyring + app_settings
VITE_OJOR_HMAC_APP_SECRET=...
VITE_OJOR_E2EE_MASTER_KEY_HEX=...     # 64 hex chars = 32 bytes

# Hidden / super login seed (change after first boot)
VITE_OJOR_HIDDEN_ADMIN_USERNAME=ojor_super
VITE_OJOR_HIDDEN_ADMIN_PASSWORD=CHANGE_ME_FIRST_BOOT_ONLY
```

### Legacy SQL Server

```env
LEGACY_MSSQL_SERVER=localhost
LEGACY_MSSQL_DATABASE=personnel
```

Windows integrated auth is used by default (PowerShell SqlClient).

### Switch deploy mode

1. Edit `VITE_OJOR_DEPLOY_MODE` in `apps/desktop/.env`
2. Restart Vite / Tauri  
Later: hidden admin can override via `app_settings` without rebuild.

---

## Local database

| Backend | Where |
|---------|--------|
| Tauri | `%APPDATA%\dz.wilaya.ojordesk\ojordesk.db` |
| Browser / sql.js | In-memory (lost on refresh) |

Migrations auto-run on app start: `001` … `005`  
Files: `packages/shared/db/migrations/`

### Reset local DB (dev)

Close the app, then delete:

```text
%APPDATA%\dz.wilaya.ojordesk\ojordesk.db
```

Next launch recreates and re-applies all migrations (including anonymized worker sample in `005`).

---

## Workers vs app logins

- **Workers** come from SQL Server / migration `005` / legacy pull → table `employees`
- **App logins** (optional demo) in `005`: `admin`, `accountant`, `personnel`, `ojor_super`  
  Default passwords are `CHANGE_ME_*` from env when the seed was generated — **change them before any real use**

Login: Windows-dense shell after scrypt auth (`features/auth/` + `features/shell/`). Demo: `personnel` / `CHANGE_ME_personnel`.  
UI guide: [`DESIGN.md`](./DESIGN.md) · skill `.cursor/skills/windows-desktop-ui/`.  
Admin → App logins / Deploy settings / Legacy pull. Reports nav lists `.fr3` catalog as “قريباً” (no fake print).

---

## Cloud sync (first time + auto)

1. Optional: import workers via Admin legacy pull / `npm run legacy:pull`.
2. Run sync API (`npm run migrate -w @paie/server` then `npm run dev:server`). Health: `http://127.0.0.1:8787/health`.
3. Desktop: `VITE_OJOR_DEPLOY_MODE=cloud_active` and `VITE_OJOR_SYNC_BASE_URL=http://127.0.0.1:8787` (or set in Admin).
4. Login as **admin** → النشر والإعدادات → **أول اتصال (رفع محلي)** — watches progress until outbox drains (batches of 50).
5. Enable **مزامنة تلقائية** — background drain for **all** roles (accountant/personnel do not need Admin sync buttons).
6. **Change sync URL** → Save → app probes `GET /api/sync/status`: empty → do First upload; has data → automatic LWW merge (pull then push). Never wipes local DB.
7. Second PC: **استعادة من الخادم** (rehydrate) then enable sync auto.

HMAC secrets must match; E2EE master key stays on clients only.

---

## Production checklist (when you go live)

1. **Do not** ship example HMAC / E2EE keys from `.env.example`
2. Generate new secrets:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. Set `VITE_OJOR_DEPLOY_MODE`:
   - No server yet → **`standalone`** (default) — local / USB file backup (see key caveat below)
   - Planning a server later → `cloud_pending`
   - Server ready → `cloud_active` + real `VITE_OJOR_SYNC_BASE_URL`
4. Same `institution_id` + HMAC secret on all PCs of one établissement
5. **Cutover from old paie:**
   - Backup SQL Server `personnel`
   - Full pull (`--mode full` or in-app Full migrate) — in-app uses keyring `v1.`; CLI set `OJOR_E2EE_MASTER_KEY_HEX` to match target PC
   - Verify worker counts
   - Stop writing in Delphi (or only HR adds workers + you keep incremental pull until freeze)
6. Build installer: `npm run tauri:build`
7. OS keyring for DB + E2EE keys — **wired** (Windows Credential Manager). Fresh installs write AES-GCM `v1.` when keyring is present — **no migrate button needed**. «ترقية تشفير الحقول» / legacy pull are advanced tools (`ojor_super`, Vite DEV, or `VITE_OJOR_SHOW_ADVANCED_TOOLS=true`). At-rest SQLCipher:
   ```bash
   cd src-tauri
   cargo build --no-default-features --features sqlcipher
   ```
   (needs OpenSSL/Perl on Windows; default build = plain SQLite + key stored for future encrypt).
8. **Backup/restore:** Admin → النشر والإعدادات → تصدير نسخة / استعادة (`VACUUM INTO` / file replace). Browser mode has no file DB backup.
9. **Multi-PC / USB:** copying `ojordesk.db` moves data only. E2EE (and SQLCipher DB key if enabled) stay in Windows Credential Manager per machine. Restoring on another PC without the **same** keys leaves `v1.` amounts unreadable (or the DB may not open with SQLCipher). Do not promise USB sharing without a matching-key procedure.
10. Never commit `.env`, `*.db`, or real payslip dumps with PII

---

## Monorepo map

```text
paie-desktop/
├── apps/desktop/           # React UI + SQLite client
├── apps/server/            # Sync API placeholder
├── packages/shared/        # Types, payroll engine, migrations, legacy mappers
├── scripts/legacy-import/  # Pull workers from SQL Server
├── src-tauri/              # Tauri Rust shell
├── README.md               # This file (ops + commands)
├── OJOR_DESK_CONTEXT.md    # Agent quick context
└── AGENTS.md               # Agent hard rules
```

Deeper analysis (formulas, strategy): `../_analysis/`

---

## Troubleshooting

| Problem | What to try |
|---------|-------------|
| `near "payment"` / bad migration | Fixed in splitter; reset `ojordesk.db` if old corrupt file remains |
| Payslips skipped on import | Legacy `mois` is Arabic (`جانفي`…) — mapper handles this; update code if new month spellings appear |
| Tauri won’t build | Run `vcvars64.bat`, ensure Rust + WebView2 installed |
| SQLCipher feature fails | Needs Perl + OpenSSL (vendored). Default build uses plain SQLite; keyring still stores the DB key |
| Payslip shows `v1.…` or `••••` | Decrypt failed (wrong E2EE key). Use Admin → اختبار التشفير. Prefer `tauri:dev` (keyring). First keyring create can seed from `VITE_OJOR_E2EE_MASTER_KEY_HEX`. If test OK but old slips still fail → **recalculate** that month |
| Legacy pull in browser | Use Tauri or `npm run legacy:pull` |
| WASM / sql.js errors | App uses **local** WASM (not CDN) |

---

## For AI agents

When helping with run/prod/env/import/cutover:

1. Prefer this **README** for commands and operator steps  
2. Prefer **OJOR_DESK_CONTEXT.md** for product rules and current phase  
3. Prefer **STRATEGY.md §8 / §8b** for sync modes and legacy import architecture  
4. Never invent secrets into git; point the user to `.env.example` copies  
5. “Users” in HR conversation usually means **workers**, not app logins
