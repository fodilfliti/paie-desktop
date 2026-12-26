# OjorDesk — Operator & Developer Guide

Algerian public-sector **local-first** payroll desktop app (أجور + Desk).

**Who this file is for:** you (run/dev/prod), and AI agents (read this for commands, env, DB reset, legacy import, cutover).

**Day-to-day commands:** use the **[Control panel (`ojor`)](#control-panel-ojor)** — `npm run ojor` from `paie-desktop/`.

**New agent chat?** Also read [`OJOR_DESK_CONTEXT.md`](./OJOR_DESK_CONTEXT.md) + [`AGENTS.md`](./AGENTS.md) + [`DESIGN.md`](./DESIGN.md) (Windows-dense UI).

---

## Quick vocabulary

| Word | Meaning |
|------|---------|
| **Worker** | Employee you pay — SQLite `employees` (from legacy `t_personnel`) |
| **App login** | Who opens the app — SQLite `users` (`admin` / `accountant` / `personnel`) |
| **Legacy** | Old Delphi app + SQL Server DB `personnel` |
| **Deploy mode** | `standalone` \| `cloud_pending` \| `cloud_active` \| `lan_hub` (see env) |
| **`ojor` CLI** | Root control panel — app / server / migrate / kill / profile builds |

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

## Control panel (`ojor`)

One entrypoint so you do not memorize every npm script. Run everything from `paie-desktop/`.

### Start

```bash
npm run ojor                 # interactive numbered menu
npm run ojor -- help         # full command list
.\ojor.cmd help              # Windows shortcut (same CLI)
```

### Commands

| Goal | Command |
|------|---------|
| Native app (Tauri) | `npm run ojor -- app` |
| Browser UI only (Vite) | `npm run ojor -- web` |
| Sync API (`:8787`) | `npm run ojor -- server` |
| Server + app together | `npm run ojor -- stack` |
| Stop sync server | `npm run ojor -- kill-server` |
| Migrate Postgres (sync DB) | `npm run ojor -- migrate-server` |
| Wipe sync Postgres (first state) | `npm run ojor -- reset-server confirm` |
| Delete local `ojordesk.db` | `npm run ojor -- reset-local confirm` (force-closes app) |
| **Presentation demo** (wipe local+server, fake workers) | `npm run ojor -- demo-reset confirm` |
| Show / set CLI env (mode+host) | `npm run ojor -- env show` · `env set --mode … --host …` |
| List shortcut profiles | `npm run ojor -- profiles` |
| Port / hints | `npm run ojor -- status` |
| Tests | `npm run ojor -- test` |
| NSIS **prod** installer | `npm run ojor -- build --mode <mode> [--host <url>]` |

Desktop SQLite migrations run automatically when the app starts (no separate migrate-app command).

Aliases: `npm run menu` · `npm run migrate:server` · `npm run kill:server`.

### Dev vs prod + mode/host (CLI control)

| | Default | Override |
|--|---------|----------|
| `app` / `web` / `server` / `stack` | **dev** | `--env prod` / `--prod` |
| `build` (NSIS) | **prod** | `--env dev` if you really need a “dev” installer |

Flags on almost every command:

```bash
--env dev|prod          # or --dev / --prod
--mode standalone|cloud_pending|cloud_active|lan_hub
--host <url>            # alias --url  (sync base URL)
--profile <id>          # optional shortcut JSON (then --host/--mode still win)
```

**Save defaults** (machine-local, gitignored `scripts/ojor/.ojor-local.json`):

```bash
npm run ojor -- env set --mode lan_hub --host http://192.168.1.50:8787
npm run ojor -- env show
npm run ojor -- env clear
```

**Generate prod secrets** (HMAC, E2EE, users → gitignored `.env.production` for desktop + server):

```bash
npm run ojor -- env init-prod          # first time
npm run ojor -- env init-prod --force  # rotate keys/passwords
```

| File | Role |
|------|------|
| `apps/desktop/.env` | Daily **dev** (from `.env.example`) |
| `apps/desktop/.env.production` | Prod bootstrap for builds (real keys; from `env init-prod`) |
| `apps/server/.env.production` | Prod sync server (matching HMAC + institution) |
| CLI `--mode` / `--host` | Wins over both for that run |

**Daily (dev):**

```bash
npm run ojor -- app
npm run ojor -- stack --mode cloud_active --host http://127.0.0.1:8787
```

**Ship (prod NSIS)** — uses `.env.production` keys; mode + host from CLI:

```bash
npm run ojor -- build --mode standalone
npm run ojor -- build --mode lan_hub --host http://192.168.1.10:8787
npm run ojor -- build --mode cloud_active --host https://sync.wilaya.dz
```

Do **not** put production HMAC/E2EE secrets in profile JSON or commit `.env.production`. Cloud/lan builds need a real host (`--host`); CLI refuses empty host for `cloud_active` / `lan_hub`.

Fresh DB still logs in with migration `CHANGE_ME_*` until you set Admin passwords to the prod targets from `.env.production`.

Optional shortcut profiles still live in [`scripts/ojor/profiles/`](./scripts/ojor/profiles/) (`standalone`, `cloud_pending`, `cloud_active`, `lan_hub`).

Typical daily flow:

```bash
npm run ojor -- migrate-server   # once / when server schema changes
npm run ojor -- stack            # or: server in one terminal, app in another
# when done:
npm run ojor -- kill-server
```

---

## Commands you will use

Run from `paie-desktop/`:

| Goal | Command |
|------|---------|
| **Control panel (preferred)** | `npm run ojor` — see [above](#control-panel-ojor) |
| Browser UI only | `npm run dev` → http://localhost:1420 |
| Native Tauri window | `npm run tauri:dev` (needs MSVC env on Windows) |
| Production desktop build (NSIS) | `npm run ojor -- build --mode <standalone\|lan_hub\|cloud_active> [--host <url>]` |
| Sync API (local) | `npm run dev:server` → http://127.0.0.1:8787 |
| Migrate sync DB | `npm run migrate:server` |
| Kill sync API | `npm run kill:server` |
| Pull workers from SQL Server (incremental) | `npm run legacy:pull -- --mode incremental --sqlite .data/ojordesk-import.db` |
| Full cutover pull | `npm run legacy:pull -- --mode full --sqlite .data/ojordesk-import.db` |
| Regenerate app-login seed (migration 005; optional fake workers) | `npm run legacy:seed-anonymized` (add `-- --with-sample-workers` only for offline demos) |
| Validate migrations 001–005 | `node packages/shared/scripts/validate-migrations.cjs` |

### Windows + Tauri (MSVC)

If Rust link fails, open **x64 Native Tools** or run:

```bat
"C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat"
cd paie-desktop
npx tauri dev
```

### Build Windows installer (NSIS)

From `paie-desktop/` (needs Node + Rust + MSVC on the **build** PC only). Prefer CLI **mode + host** (defaults to **prod**):

```bash
npm run ojor -- build --mode standalone
npm run ojor -- build --mode lan_hub --host http://192.168.1.10:8787
npm run ojor -- build --mode cloud_active --host https://sync.example.dz
# optional shortcut profile (still override with --host):
npm run ojor -- build --profile lan_hub --host http://192.168.1.55:8787
# or plain (uses apps/desktop/.env.production + .env as-is):
npm run tauri:build
```

- Bundle target: **NSIS** (`src-tauri/tauri.conf.json` → `bundle.targets: ["nsis"]`). MSI is not built by default; set `targets` to `["msi"]` or `["nsis","msi"]` if you need WiX.
- App icon: PNGs/ICO in `src-tauri/icons/` are generated from `apps/desktop/src/assets/ojordesk-logo.svg` via `npm run icons:generate` (run again after logo changes, before `tauri:build`).
- Installer artifact (x64 host, default target):

```text
paie-desktop/src-tauri/target/release/bundle/nsis/OjorDesk_0.2.0_x64-setup.exe
```

  If you pass an explicit Rust target triple, the folder may be  
  `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/` instead.
- Ship that `.exe` to wilaya PCs — **no npm/Node on the end-user machine**.
- Optional at-rest SQLCipher build (Perl/OpenSSL):  
  `npm run tauri:build -- -- --no-default-features --features sqlcipher`
- Code signing: not configured; Windows SmartScreen may warn until you add a cert (Tauri `bundle.windows.certificateThumbprint` when ready).
- What changed: [`RELEASE_NOTES.md`](./RELEASE_NOTES.md).
- **Data safety:** NSIS install-over / upgrade does **not** delete `%APPDATA%\dz.wilaya.ojordesk\` (live DB). See [Upgrade / reinstall](#upgrade--reinstall-keep-data--config).

### In-app legacy pull

With `npm run tauri:dev`, use the panel **Legacy pull — workers** (hidden admin area on the home screen):

- **Pull updates** = incremental (new/changed workers + payslips)
- **Full migrate** = cutover upsert from SQL Server `personnel`

Browser-only `npm run dev` cannot call SQL Server; use CLI or Tauri.

---

## Environment files

| File | Role |
|------|------|
| [`apps/desktop/.env.example`](./apps/desktop/.env.example) | Dev template — copy to `.env` |
| [`apps/desktop/.env.production.example`](./apps/desktop/.env.production.example) | Prod build template — copy to `.env.production` |
| `apps/desktop/.env` | Your local **dev** values (**gitignored**) |
| `apps/desktop/.env.production` | Prod bootstrap for NSIS (**gitignored**) |
| [`scripts/legacy-import/.env.example`](./scripts/legacy-import/.env.example) | Legacy SQL Server host/DB |
| [`apps/server/.env.example`](./apps/server/.env.example) | Sync server Express + Postgres + HMAC |
| [`.env.example`](./.env.example) | Monorepo overview of names |

**Never commit real `.env` files or production secrets.**

### Important variables (desktop)

```env
# How the PC behaves with cloud
VITE_OJOR_DEPLOY_MODE=standalone   # standalone (default) | cloud_pending | cloud_active | lan_hub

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

**Preferred (CLI, no file edit):**

```bash
npm run ojor -- env set --mode lan_hub --host http://192.168.1.50:8787
# or one-shot:
npm run ojor -- app --mode cloud_active --host http://127.0.0.1:8787
```

Or edit `VITE_OJOR_DEPLOY_MODE` / `VITE_OJOR_SYNC_BASE_URL` in `apps/desktop/.env` and restart Vite / Tauri.  
Later: hidden admin can override via `app_settings` without rebuild.

---

## Local database

| Backend | Where |
|---------|--------|
| Tauri | `%APPDATA%\dz.wilaya.ojordesk\ojordesk.db` |
| Browser / sql.js | In-memory (lost on refresh) |

Migrations auto-run on app start: `001` … current  
Files: `packages/shared/db/migrations/`  
`005` = app logins only (admin / accountant / personnel / ojor_super). No sample employees — use legacy pull for real workers.

### Data layout (do not rename casually)

| Asset | Exact location / id | Survives NSIS install-over? |
|-------|---------------------|-------------------------------|
| Live SQLite | `%APPDATA%\dz.wilaya.ojordesk\ojordesk.db` (+ `-wal` / `-shm` if present) | **Yes** — AppData is outside Program Files; Tauri `app_data_dir` uses `identifier` `dz.wilaya.ojordesk` |
| Schema upgrades | `BUNDLED_MIGRATIONS` on open | Yes — path = **old DB + new binary** |
| Deploy / sync / org | `app_settings` inside the DB (`deploy.*`, sync URL, `device_id`, `institution_id`, `org.*`, …) | Yes with DB |
| OS keyring | Windows Credential Manager — service **`dz.wilaya.ojordesk`**, accounts **`db_master_key`** + **`e2ee_master_key`** (`src-tauri/src/db/mod.rs`) | Yes for the **same Windows user** (NSIS does not touch Credential Manager) |
| UI prefs | WebView `localStorage` (`paie.lang`, `ojordesk.backup.*`) | Same user profile — not in `.db` |
| Manual / auto backups | Epic **B**: choose `OjorDesk-Backup`. Auto copies: `OjorDesk-Backup\YYYY\ojordesk-YYYY-MM-DD.db` (same day overwrite). Button / USB saves: `ojordesk-YYYY-MM-DD-17H25min.db`. Closed-month archives use the payroll year, e.g. January 2027 → `2027\mois-clotures\` | Independent of install dir |

**Breaking if changed:** `productName` / `identifier` (`tauri.conf.json`), keyring service/account names, or AppData folder name → orphaned DB or new random keys. Treat as a migration project, not a casual rename.

**Uninstall caveat:** Tauri NSIS shows an optional **“Delete app data”** checkbox. Only if the admin checks it (and it is a real uninstall, not update mode) does the uninstaller `RmDir /r` `%APPDATA%\dz.wilaya.ojordesk` and `%LOCALAPPDATA%\dz.wilaya.ojordesk`. Leave that box **unchecked** unless you intend a wipe. Keyring entries are **not** removed by NSIS either way.

### Reset local DB (dev)

**Preferred:**

```bash
npm run ojor -- reset-local confirm
# or: .\ojor.cmd reset-local --yes
```

Force-closes `OjorDesk.exe` / Tauri if still running, then deletes the DB.

Or delete manually:

```text
%APPDATA%\dz.wilaya.ojordesk\ojordesk.db
```

Next launch recreates and re-applies all migrations (app logins in `005`; **no** sample workers — pull real data from SQL Server). A safety copy `ojordesk.pre-reset-*.db` is kept next to the DB. Keyring keys are **not** deleted.

**In-app (install tools login):** Backup page → delete & recreate database (same effect; reloads the app).

### Reset sync server / cPanel (first empty state)

Wipes ciphertext only (`sync_records`, `sync_media`). Schema stays.

```bash
# From your PC — DATABASE_URL in apps/server/.env can point at cPanel Postgres
npm run ojor -- reset-server confirm
# or: npm run reset:server
```

On cPanel phpPgAdmin / SQL: run [`apps/server/db/reset_sync_data.sql`](./apps/server/db/reset_sync_data.sql).

After wipe, desktops must do **أول اتصال (رفع محلي)** again.

---

## Workers vs app logins

- **Workers** come from SQL Server / legacy pull → table `employees` (synced in cloud / lan_hub modes). Migration `005` seeds **app logins only** (no sample workers).
- **App logins** = SQLite `users` + `user_roles` (RBAC: admin / accountant / personnel). Seeded in `005`: `admin`, `accountant`, `personnel`, `ojor_super` — **change passwords before real use**
- **Accountant personnel CRUD (opt-in):** by default accountant may **view** workers only. Admin → النشر والإعدادات → checkbox **السماح للمحاسب بتعديل الموظفين** (`accountant_can_edit_personnel`, synced via `app_settings`). When on, accountant can create/edit workers like the `personnel` role.
- **Cloud sync of logins (S2):** in `cloud_pending` / `cloud_active` / `lan_hub`, create / password reset / activate-deactivate enqueue `users` + `user_roles` envelopes (password_hash only inside E2EE ciphertext). Standalone unchanged (no outbox).
- **`ojor_super` (or `VITE_OJOR_HIDDEN_ADMIN_USERNAME`):** **local-only per PC** — never pushed, never applied from pull/rehydrate, cannot be created from Admin Users. Change its password on each machine; multi-PC sites share normal **admin** accounts, not the hidden super.

Login: Windows-dense shell after scrypt auth (`features/auth/` + `features/shell/`). Demo: `personnel` / `CHANGE_ME_personnel`.  
UI guide: [`DESIGN.md`](./DESIGN.md) · skill `.cursor/skills/windows-desktop-ui/`.  
Admin → App logins / Deploy settings / Legacy pull. Reports nav lists `.fr3` catalog as “قريباً” (no fake print).

---

## Cloud sync (first time + auto)

1. Optional: import workers via Admin legacy pull / `npm run legacy:pull`.
2. Run sync API (`npm run migrate -w @paie/server` then `npm run dev:server`). Health: `http://127.0.0.1:8787/health`.
3. Desktop: deploy mode **`cloud_active`** (remote/cPanel) or **`lan_hub`** (office LAN) and sync URL (e.g. `http://127.0.0.1:8787` or `http://192.168.x.x:8787`) — env or Admin.
4. Login as **admin** → النشر والإعدادات → **أول اتصال (رفع محلي)** — watches progress until outbox drains (batches of 50). App logins (except local-only super) are included in that bootstrap.
5. Enable **مزامنة تلقائية** — background drain for **all** roles (accountant/personnel do not need Admin sync buttons).
6. **Change sync URL** → Save → app probes `GET /api/sync/status`: empty → do First upload; has data → automatic LWW merge (pull then push). Never wipes local DB.
7. Second PC: **استعادة من الخادم** (rehydrate) then enable sync auto — shared `admin`/`accountant`/`personnel` logins appear after pull; keep a **local** `ojor_super` separately on each PC.

HMAC secrets must match; E2EE master key stays on clients only. Plaintext passwords are never logged; server never holds the E2EE master key.

### Remote lockdown (IP / device block)

In **`cloud_active` / `lan_hub` only**, Admin + hidden super (`ojor_super`) can block a client **IP** and/or **`device_id`** on the sync server (Admin → النشر والإعدادات → access panel). Blocks live in PostgreSQL (`access_blocks`) — not in local `app_settings` / sync envelopes.

- Live clients **phone home** via HMAC `GET /api/access/check` after login and **every Home visit**.
- If blocked → full-screen AR/FR lock (quit session only) for normal roles. **`ojor_super` on the same PC bypasses the lock** (banner only) so they can open Admin → access panel and unblock. Regular admin on a blocked PC stays locked — use another PC or the hidden super.
- Push/pull also return 403 when blocked (server-side).
- **Offline policy:** if the last successful check was blocked → stay blocked when the server is unreachable; otherwise allow work with an amber “server unreachable” banner.
- **Standalone:** no phone-home (N/A). Optional **institution lock-until date** (K1) uses the same check endpoint.

### Which mode?

| Mode | Use when |
|------|----------|
| `standalone` | One PC, or several PCs with USB `.db` backup only (same keyring keys) |
| `cloud_pending` | Working now; public/LAN server not ready yet (outbox fills, no HTTP) |
| `cloud_active` | Sync server on internet / cPanel / remote host |
| `lan_hub` | Same server binary on an office PC; clients use LAN IP — identical protocol to `cloud_active` |

**LAN hub tip:** Node listens on all interfaces by default. Allow inbound TCP **8787** on the hub PC Windows firewall so other PCs can reach `http://<hub-lan-ip>:8787`.

---

## Upgrade / reinstall (keep data & config)

Use this when shipping a **new OjorDesk version** onto a PC that already has data (NSIS install-over). Goal: keep workers, payslips, `app_settings`, and keyring — no empty DB, no re-bootstrap from zero.

### Before

1. **Backup** — in-app **حفظ في المجلد** / auto backup (epic **B**) or Admin export; optionally copy `OjorDesk-Backup\` to USB.
2. **Note counts** — workers (`employees`) and payslips for a known month (so you can verify after).
3. **Same Windows user** — install and open as the account that already owns the keyring + AppData.

### Install

4. Close OjorDesk.
5. Run the new `OjorDesk_*_x64-setup.exe` **over** the old install (`installMode: currentUser`). Do **not** uninstall first unless you must; if you uninstall, leave **Delete app data** unchecked.
6. Confirm `identifier` / product still `dz.wilaya.ojordesk` (version bump alone does **not** relocate the DB).

### After open

7. Start OjorDesk → migrations run automatically on the existing DB → log in with existing app logins.
8. **Verify:** worker/payslip counts match; open one payslip (amounts decrypt); Admin → sync / deploy settings still present if you use cloud or `lan_hub`; keyring status OK (DB + E2EE) for `ojor_super` / Admin crypto panel.
9. **If broken:** restore from `OjorDesk-Backup\YYYY\ojordesk-YYYY-MM-DD.db` or a button save `ojordesk-YYYY-MM-DD-17H25min.db` **on the same PC / same Windows user** (keys still in Credential Manager). Admin → استعادة. Do **not** factory-reset unless intentional wipe.

### Standalone USB vs cloud after update

| Situation | What to do |
|-----------|------------|
| **Same PC, install-over** | AppData + keyring stay; backup is safety net only |
| **Standalone USB `.db` to another PC** | Copy DB alone is **not** enough — E2EE (and SQLCipher DB key if enabled) stay in the source PC’s Credential Manager. Same keys required on the target (see backup page caveat) |
| **Cloud / `lan_hub` already configured** | Settings live in `app_settings`; after upgrade, sync URL/mode should still be there. If the PC lost its DB but server is healthy: Admin **استعادة من الخادم** (rehydrate) then enable auto sync — see [Cloud sync](#cloud-sync-first-time--auto) |
| **New empty DB by mistake** | Prefer restore from `OjorDesk-Backup` on same user; cloud rehydrate only if that PC had already uploaded |

Factory reset / restore are **admin tools**, not part of a normal upgrade.

## First-run checklist (wilaya PC after NSIS install)

Copy-paste for the admin on first launch of the installed app (not `npm run dev`):

1. **Install** `OjorDesk_*_x64-setup.exe` → start OjorDesk from the Start Menu / desktop shortcut.
2. **Deploy mode** — default is **`standalone`** (no cloud). To plan sync later without enabling it: Admin → النشر والإعدادات → `cloud_pending`. Server ready: `cloud_active` (remote) or `lan_hub` (office LAN) + sync URL (see [Cloud sync](#cloud-sync-first-time--auto)).
3. **Keyring / E2EE** — on first Tauri open, Windows Credential Manager gets `db_master_key` + `e2ee_master_key` (service `dz.wilaya.ojordesk`). Admin → نسخ احتياطي / crypto (hidden super) shows key status. **Local field encryption defaults off** (plaintext in `*_enc` for speed). Enable anytime with hidden-super toggle or `npm run ojor -- env set --encrypt-local` (seeds new DBs only; use the UI toggle to convert existing data). Sync envelope crypto is separate and stays on for cloud/LAN.
4. **SQLCipher** — default installer uses **plain** SQLite (key still stored for a future encrypt build). Only if you shipped a sqlcipher-featured build does at-rest file encryption apply; otherwise skip.
5. **Prod login** — production builds leave username/password **empty** (no demo autofill). Create/change app logins under Admin → App logins; do **not** rely on `CHANGE_ME_*` demo seeds. Hidden super user: change password after first boot. Advanced tools (migrate / legacy pull) stay hidden unless `ojor_super`, Vite DEV, or `VITE_OJOR_SHOW_ADVANCED_TOOLS=true`.
6. **Smoke** — login as admin → open Personnel (empty until cutover/import) → Admin → اختبار التشفير if amounts will be encrypted → optional backup once data exists.
7. **Secrets** — never ship `.env.example` HMAC/E2EE hex into a production frontend build; prefer keyring + `app_settings`. Generate if you must bootstrap:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

## Cutover runbook (Delphi / SQL Server → OjorDesk)

Order matters. Same idea as STRATEGY §8b.

1. **Backup** SQL Server database `personnel` (full backup / `.bak` you can restore). Keep a copy offline.
2. **Freeze Delphi writes** — stop payroll/HR edits in Paie_old / paie_new on cutover day (or freeze after a last incremental pull). Until freeze, you may use incremental pull only.
3. **Install OjorDesk** on the target PC ([NSIS](#build-windows-installer-nsis)) and complete the [first-run checklist](#first-run-checklist-wilaya-pc-after-nsis-install).
4. **Full pull** into that PC’s SQLite:
   - **In-app (preferred on Tauri):** Admin → Legacy pull — **Full migrate** (writes keyring `v1.` fields).
   - **CLI:** from a machine that can reach SQL Server:
     ```bash
     npm run legacy:pull -- --mode full --sqlite .data/ojordesk-import.db
     ```
     Set `OJOR_E2EE_MASTER_KEY_HEX` to match the target PC’s E2EE key if you will merge that file; in-app pull already uses keyring.
5. **Verify counts** — compare workers (`employees`) and payslip months against legacy reports (sample a known month net). Fix gaps with another full/incremental pull before go-live.
6. **Go live on OjorDesk** — payroll calc + prints/exports here; Delphi is read-only / retired.
7. **Optional cloud / LAN later** — when the sync server exists: set `cloud_active` or `lan_hub` + URL → Admin **أول اتصال (رفع محلي)** → enable **مزامنة تلقائية**. Never wipe the local DB when attaching a server.
8. **Ongoing backup** — Admin → تصدير نسخة. Multi-PC/USB: `.db` does **not** carry keyring keys — same E2EE (and SQLCipher DB key if enabled) required on restore PC.

## Production checklist (when you go live)

1. Build NSIS installer (`npm run tauri:build`) — do **not** ship example HMAC / E2EE keys from `.env.example`
2. Same `institution_id` (+ matching HMAC when using cloud) on all PCs of one établissement
3. Follow [First-run](#first-run-checklist-wilaya-pc-after-nsis-install) then [Cutover](#cutover-runbook-delphi--sql-server--ojordesk) as needed
4. **Later versions:** follow [Upgrade / reinstall](#upgrade--reinstall-keep-data--config) (backup → install-over → verify) — do not wipe AppData
5. **Backup/restore:** Admin → النشر والإعدادات / File backup page → حفظ في المجلد / استعادة (`VACUUM INTO` / file replace). Browser mode has no file DB backup
6. Never commit `.env`, `*.db`, or real payslip dumps with PII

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
├── RELEASE_NOTES.md        # Ship changelog stub (0.2.0+)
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
| Empty DB after “reinstall” | Likely uninstalled with **Delete app data**, or different Windows user / changed `identifier`. Restore from `OjorDesk-Backup` on the same user, or cloud rehydrate if already synced — see [Upgrade](#upgrade--reinstall-keep-data--config) |
| SQLCipher feature fails | Needs Perl + OpenSSL (vendored). Default build uses plain SQLite; keyring still stores the DB key |
| Payslip shows `v1.…` or `••••` | Field crypto on + wrong E2EE key, or USB restore without key. Admin → اختبار التشفير. Or disable field crypto (hidden super) after decrypt works. Prefer `tauri:dev` (keyring). |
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
