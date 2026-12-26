# OjorDesk — Agent Quick Context

**App name:** OjorDesk (أجور + Desk) — Algerian public-sector payroll, local-first desktop.

Use this file at the start of **any new chat** (especially small tasks). Read it first; open deeper docs only if needed.

**Ops / commands / env / prod:** always also check [`README.md`](./README.md).  
**Dev control panel:** from `paie-desktop/` run `npm run ojor` (menu) or `npm run ojor -- help`.  
Default **dev** for `app`/`stack`; **prod** for `build`. Full control: `--mode` + `--host` (save with `env set`).

---

## Stack (locked)

| Layer | Choice |
|-------|--------|
| Shell | Tauri v2 (Rust) |
| UI | React + TypeScript + Tailwind |
| Local DB | SQLite + SQLCipher |
| Sync | Node Express + PostgreSQL — `apps/server` (ciphertext envelopes + HMAC) |
| Crypto | AES-256-GCM client-side; OS keyring for master key |
| Local DB (Tauri) | rusqlite bundled (+ optional SQLCipher feature); keyring holds DB key |
| PKs | UUID v4 + `created_at`, `updated_at`, `is_deleted`, `is_synced` |

## Monorepo layout

```text
paie-desktop/
  apps/desktop/       # @paie/desktop — React UI
  apps/server/        # @paie/server — sync API (placeholder)
  packages/shared/    # @paie/shared — types + SQLite migrations
  src-tauri/          # Rust (may move under apps/desktop later)
```

## Hard rules

1. UI CRUD → **SQLite first** (never block UI on network).
2. **Do not copy** legacy `paie_new` / `Paie_old` schemas — modern 3NF only.
3. Legacy apps = **formulas + seeds + print benchmarks**, not schema templates.
4. Encrypt **full-row sync envelopes** (AES-GCM) before outbox/HTTP; local money/bank `*_enc` fields remain for local at-rest.
5. Sync API must use **HMAC-SHA256** + timestamp.
6. Default language **Arabic RTL**; French LTR supported.
7. Roles: `admin` | `accountant` | `personnel` (+ hidden super admin, **local-only** — not cloud-synced). **Deploy mode + sync URL + sync_auto:** only hidden super may change in Admin UI; live modes auto-enable sync. Regular admin sees mode read-only. **Accountant worker CRUD** defaults **on** (`accountant_can_edit_personnel`). Accountant still cannot edit absences / leaves / sick.
8. **Print is live** — WebView2 preview/print; follow workspace print rules (no localhost headers, shared `pageGeometryCss`).
9. No `source_note` / doc-only DB columns.
10. Secrets stay out of git (use `.env` from `.env.example`).

## Sync / deploy modes

| Mode | Meaning |
|------|---------|
| `standalone` | No cloud; local backup (USB `.db` + same E2EE/keyring keys on each PC) |
| `cloud_pending` | Local + outbox; sync off until server ready |
| `cloud_active` | Push/pull to Express+PG (internet / cPanel / remote) |
| `lan_hub` | Same P5 sync as `cloud_active`; hub = `apps/server` on office LAN IP |

**Remote lockdown (K):** in live modes, Admin + `ojor_super` can block client IP / `device_id` (and optional institution lock-until) on the sync server. Clients phone-home on open + Home; blocked → full-screen lock. Standalone: N/A.

**App logins sync (S2):** `users` + `user_roles` are in `SYNC_TABLES`. They enqueue only when the mode queues outbox (`cloud_pending` / `cloud_active` / `lan_hub`). Password hashes travel inside AES-GCM envelopes only. Hidden super (`ojor_super` / `VITE_OJOR_HIDDEN_ADMIN_USERNAME`) stays **per-PC local** (never push/pull). Static `roles` seed stays local.

Switch via `VITE_OJOR_DEPLOY_MODE` in `apps/desktop/.env` (default **`standalone`**; server: `OJOR_DEPLOY_MODE`).  
Runtime override: hidden admin → `app_settings`. Precedence: admin → keyring → env → defaults.  
Backup: Admin → deployment settings (Tauri). Field crypto: **optional** (`app_settings.local_field_crypto`, default **off** = plaintext in `*_enc`). When on, AES-GCM `v1.` via keyring. Toggle anytime as hidden super (Admin → backup/crypto) or seed with `ojor --encrypt-local`. USB restore on another PC needs the same E2EE key only when field crypto is on (keyring does not travel with `.db`). Sync envelope crypto stays on for cloud/LAN.

## Domain facts already decided

- **Valeur du point = 45 DA** (seeded).
- **IRG** = 2022 formula (still valid 2026): bands 0/23/27/30/33/35% + abattements.
- **CNAS salarié = 9%**.
- AF = 300 DA/child; SU = 5.50 / 800; majoration = 11.25 × min(n,3).
- Payment methods seeded: CCP, BEA, BDL, BNA, CNEP, ORDER, TRESOR…  
- **List filters:** 3 channels only — CCP | TRESOR (incl. ORDER) | BANKS (all other banks).
- **CCP / Trésor / Banques export** — user picks **TXT** (payment wire, 62-byte W13) or **Excel** (`.xls` SpreadsheetML review). No PDF. Desktop TXT matches Paie_old; Excel is for accountants, not bank upload. Print `.fr3` lists are separate.
- Schema/seeds: `packages/shared/db/migrations/`.
- Never wipe PC DB when server appears — bootstrap upload outbox.

## Current phase

- Done: scaffold, migrations **001–005**, payroll engine, Tauri + sql.js, sync modes, legacy pull, UX modules A–F, **Windows-dense UI shell**.
- **UI:** Login dialog + RBAC + idle lock + NavigationView + CommandBar + StatusBar + shared `components/ui`. See [`DESIGN.md`](./DESIGN.md) and skill `.cursor/skills/windows-desktop-ui/`.
- **Modules:** Home, Personnel (master–detail), Payroll, References, Reports catalog, Admin.
- **DB:** Tauri → `%APPDATA%\dz.wilaya.ojordesk\ojordesk.db`. Browser → sql.js WASM.
- **Upgrade (U):** NSIS install-over keeps AppData + keyring (`dz.wilaya.ojordesk` / `db_master_key` + `e2ee_master_key`); runbook in [`README.md`](./README.md#upgrade--reinstall-keep-data--config). Do not rename `identifier` casually.
- **Next:** see [`../_analysis/MEMORY.md`](../_analysis/MEMORY.md) — product backlog empty of open ship-first epics (deferred **K** only). Ops: git / printer / cPanel.
- **Release 0.2.0:** NSIS via `npm run tauri:build` → `src-tauri/target/release/bundle/nsis/OjorDesk_0.2.0_x64-setup.exe`; first-run + cutover + upgrade in [`README.md`](./README.md); notes in [`RELEASE_NOTES.md`](./RELEASE_NOTES.md).
- **Sync conflicts S1:** local `sync_conflict_log` + Admin review panel + StatusBar unread hint.
- **Sync users S2:** `users` + `user_roles` in SYNC_TABLES; `ojor_super` local-only.
- **lan_hub L:** live sync via LAN hub URL (same envelope as `cloud_active`).
- **FR3 fidelity F:** `mandat-320` paper; audit + FR3 overlay toggle in print preview.
- **Cloud sync P5:** encrypt-all sync envelope; `features/sync/` + `apps/server` Express/PG; Admin sync controls when not standalone.
- **Sync drain + auto:** First upload / Sync now drain outbox with progress; `sync_auto` for all roles; Save URL probes `/api/sync/status` (empty vs LWW merge).
- Payroll slip detail + accountant adjustments (jours / mutuelle / OS / الحسم) shipped — migration `006`.
- **Print:** تفصيل الحساب (adm/tec/cont) from payslip — `decompte.ts` + print button.
- **Export:** CCP / Trésor / Banques ASCII `.txt` or Excel `.xls` (monthly + PRI) — format picker in export dialog / rendement menu.
- **Print dual entry:** MenuBar **Paie** + Payroll **Print ▾** both open `ReportOptionsDialog`. Monthly CCP / Trésor / Banques **TXT** export is on **دوسية الخزينة**, not the payroll list. Rendement same print pattern with **quarter** fields (`rendementReports.ts`). See `payrollReports.ts` + `PayrollReportProvider`.
- **Personnel dual entry:** MenuBar **Personnel** + worker detail **Print ▾** + catalog HR → `openPersonnelReport` (Phase A+B: attestation / expérience / lists / fiche / absences / congé).
- **A3 paie list:** screen page box 400×277mm; print `@page` A3 landscape + 10mm (FR3); on-screen A3 hint.
- **DB:** Tauri SQLCipher + OS keyring (`rusqlite`); browser sql.js unencrypted. Migrations through **014**.
- Run: `npm run tauri:dev` (or `npm run dev`). Demo: `personnel` / `CHANGE_ME_personnel`.

## Where to look (by task)

| Task | Open |
|------|------|
| Any / small fix | **This file** + `AGENTS.md` + **`README.md`** (commands/env/prod) |
| Run / install / cutover / **upgrade** / env | **`README.md`** (+ `npm run ojor`) — upgrade keeps AppData + keyring |
| Status / what’s next | `../_analysis/MEMORY.md` (deferred **K**; ops) |
| Architecture / roadmap | `../_analysis/STRATEGY.md` |
| Sync modes / env | `../_analysis/STRATEGY.md` §8 + `../_analysis/ARCHITECTURE_NOTES.md` |
| Stack decisions | `../_analysis/ARCHITECTURE_NOTES.md` |
| Legacy formulas | `../_analysis/DEEP_ANALYSIS_REPORT.md` |
| After SQL Server install | `../_analysis/TODO_AFTER_SQLSERVER.md` |
| Env templates | `.env.example`, `apps/desktop/.env.example`, `scripts/legacy-import/.env.example` |
| Legacy workers pull | `scripts/legacy-import/README.md` + `features/admin/legacy-import/` |
| Shared mappers | `packages/shared/src/legacy/` |
| Run / verify UI | `npm run dev` in `paie-desktop` |
| Schema change | `packages/shared/db/migrations/` |
| Payroll formulas | `packages/shared/src/payroll/engine.ts` |
| CCP/Trésor/Banques ASCII `.txt` | `packages/shared/src/payroll/bankAsciiExport.ts` + `apps/desktop/src/features/export/saveTextFile.ts` |
| Payroll print/export (MenuBar + toolbar) | `features/payroll/payrollReports.ts`, `runPayrollReport.ts`, `PayrollReportProvider.tsx`, `components/ui/ReportOptionsDialog.tsx` |
| Personnel / HR prints | `features/personnel/personnelReports.ts`, `runPersonnelReport.ts`, `packages/shared/src/personnel/` |
| Local DB open | `apps/desktop/src/db/client.ts` |
| UI feature | `apps/desktop/src/features/{auth,shell,home,personnel,payroll,references,reports,admin}/` |
| UI design / Windows look | `DESIGN.md` + `.cursor/skills/windows-desktop-ui/SKILL.md` |
| Shared controls | `apps/desktop/src/components/ui/` |
| Cursor auto-rules | `.cursor/rules/*.mdc` |

## Small-task starter prompt (copy-paste)

> Project **OjorDesk**. Read `paie-desktop/README.md` (commands/env/prod) and `paie-desktop/OJOR_DESK_CONTEXT.md`. Follow hard rules. Keep the change small and scoped to: \<describe task\>.
