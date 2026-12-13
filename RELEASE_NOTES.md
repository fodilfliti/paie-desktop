# OjorDesk release notes

## Docs — 2026-08-16 (TX4 + TX1 + TX2 + TX3 + TX5)

- **TX4:** Excel T1 defaults `11110/11100`, `12110/12100`, COS/other articles, CNASAT/IRG accounts. Persisted **رقم الحوالة** next-counter (year-scoped, sequential). Migration `020_tresor_tx4_codes_hawala`.
- **TX1:** Dossier R2 print is now **حوالة الدفع T1** layout (LOLF header, dual amount columns retenues/imputation, accountant frame).
- **TX2:** R1 **بيان الراتب** aligned to PAYMENT 2026 QRP — dual **اقتطاعات الشهرية** (سنة سابقة / سنة جارية), QRP headers, removed FR3 31.11/31.12.
- **TX3:** Standalone prints — **بيان بالتحويل**, **SOSIAL** (TIT / TIT BANK / CONTRA), **مساهمة ضمان 25%** multi-hawala (child + parent numbers). Payroll print menu; advances Admin hawala counter.
- **TX5:** Dev-only QRP/Excel inventory scripts + golden fixtures (`_analysis/tools`, `__fixtures__`). **No auto layout updater.**

## Docs — 2026-08-04 (EFF)

- **État des effectifs (epic EFF):** under **الرواتب → الحالات المصفوفة**, kind **تعداد الموظفين** — headcount by grade × مرسم/متعاقد for a payroll month, with LOLF/chapitre from Admin Trésor.

## Docs — 2026-08-04 (RAP)

- **Rappels (epic RAP v1):** menu **الرواتب → التذكيرات** — état modificatif from **old vs new valeur du point** over a month range (engine delta on SP / primes / net). Not a full historical multi-barème archive.

## Docs — 2026-08-04 (BUD)

- **LOLF / engagement imputation (epic BUD v1):** Admin Trésor adds **chapitre**; états matrices + fiche d’engagement take chapitre / articles / program codes from those settings (no longer placeholders). Not a full LOLF budget app; état des effectifs deferred.

## Docs — 2026-08-04 (EM)

- **États matrices (epic EM):** menu **الرواتب → الحالات المصفوفة** — matrice initiale, complémentaire (entrée/sortie/régularisation vs mois précédent), fiche d’engagement with chapitre/article placeholders. Practical HTML (Instruction 1995), not pixel FR3.

## Docs — 2026-08-04 (DECL)

- **Déclarations (epic DECL):** menu **الرواتب → التصاريح** — 301 bis (monthly IRG list), G50-style IRG remittance, DAS annuelle. Print HTML + Excel SpreadsheetML from payroll engine. Not DGI portal files; DECL4 précomptes deferred.

## Docs — 2026-08-04

- **Dossier Trésor (epic TD):** wizard **الرواتب → دوسية الخزينة** — one pack per non-empty slice (`مرسم|متعاقد` × `CCP|TRESOR|BANKS`): R1 بيان الراتب, R2 mandat récap, R3 CNAS/COS. Shared رقم الحوالة per slice (optional auto-increment). Admin org page: Trésor meta (treasurer, RIT, LOLF codes, COS account, articles). Migration `019_tresor_dossier_settings`.

## Docs — 2026-08-01 (post 0.2.0)

- **Remote lockdown (epic K):** Admin + `ojor_super` can block client IP / `device_id` on the sync server; live clients check on open + every Home visit. Offline: stay blocked if last check was blocked, else allow + banner. Institution lock-until (K1) on same `/api/access/check`. See [README.md § Remote lockdown](./README.md#remote-lockdown-ip--device-block) and [`apps/server/README.md`](./apps/server/README.md).
- **CLI env control:** default **dev** for `app`/`stack`; **prod** for `build`. Full control via `--mode` + `--host` / `env set` (saved in `scripts/ojor/.ojor-local.json`). Templates: `.env.production.example`, `.env.development.example`.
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
