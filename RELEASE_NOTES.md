# OjorDesk release notes

## Docs — 2026-08-01 (post 0.2.0)

- **Upgrade / reinstall (epic U):** operator runbook — backup → NSIS install-over (same Windows user) → migrations → verify counts / decrypt / sync settings. AppData + keyring survive by default; uninstall “Delete app data” is the wipe path. See [README.md § Upgrade / reinstall](./README.md#upgrade--reinstall-keep-data--config).
- Short AR/FR hint on the backup page pointing at that upgrade path.

## 0.2.0 — 2026-07-30

First wilaya-ready ship build (NSIS installer). Highlights since **0.1.0**:

- **Offline / standalone** — default deploy mode; Admin backup/restore; field AES-GCM `v1.` via OS keyring; optional SQLCipher feature
- **Cloud sync P5** — encrypt-all sync envelopes; Express + PostgreSQL server; First upload / Sync now / auto-drain; URL probe (empty vs LWW merge); never wipe local DB
- **Payroll** — engine + adjustments; bulletin / décompte / mandat / CNAS / COS / paie list / rendement; CCP·Trésor·Banques TXT + Excel; décomptes domain + etat07 F extras
- **HR / workers** — attestation, expérience, lists, fiche, absences, congé, maladie, retraite, lists by service/grade/PS
- **Release gates A–C** — advanced tools gated in prod; legacy import writes keyring `v1.`; multi-PC backup key caveat documented
- **UI** — Windows-dense shell (MenuBar / CommandBar / StatusBar), RBAC, idle lock, dual-entry print/export

**Install:** run `npm run tauri:build` on a build PC → distribute the NSIS `.exe` (see [README.md](./README.md) § Build Windows installer). End-user PCs do **not** need Node/npm.

**Not in this release:** `lan_hub`, sync conflict review UI, syncing app `users` / RBAC, FR3 field overlay, E2EE key export UI.

## 0.1.0

Initial scaffold (Tauri + React + SQLite migrations, payroll engine baseline).
