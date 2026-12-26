# Paradox Paie_old → OjorDesk

Source of truth for cutover (not SQL Server).  
Agent rule (new chats): `.cursor/rules/paradox-bdd-import.mdc`.

## Full reset import (new BDD)

Close OjorDesk first so `%APPDATA%\dz.wilaya.ojordesk\ojordesk.db` is unlocked.

```bash
cd paie-desktop

node scripts/ojor/cli.mjs env set --allow-bdd-import on

# Point --root at the latest Paradox folder (example: new bdd/backup)
python scripts/paradox-import/dump_paradox.py --root "c:/Users/lemsa/Documents/wilaya/paie/new bdd/backup"

# MUST use --reset-domain=confirm (= form). npm strips bare --reset-domain.
npx tsx scripts/paradox-import/pull.ts --reset-domain=confirm
```

Optional:

```bash
npx tsx scripts/paradox-import/pull.ts --reset-domain=confirm --archive-list=scripts/paradox-import/archive-matricules-2026.txt
```

| Default | Path |
|---------|------|
| JSONL export | `paie-desktop/.data/paradox-export/` |
| SQLite | `%APPDATA%\dz.wilaya.ojordesk\ojordesk.db` |
| Archive list | `scripts/paradox-import/archive-matricules-2026.txt` |
| Safety copy | `ojordesk.pre-paradox-*.db` next to the live DB |

Keeps app logins and `app_settings`. Wipes HR/payroll domain tables.

**App UI:** Paradox import is CLI only. The admin panel does not offer a Paradox source. SQL Server import still runs in-app.

## What the pull already fixes (no manual repair after a clean pull)

1. **Banks** — Paradox `CD_BANQUE` aliased to seeded CCP / TRESOR / …
2. **Category (صنف)** — Delphi `new_cat` from `CAT_SEC_ORIGINE` (copy 7,2), not stale `CATEGORIE`
3. **درجة / الرقم الاستدلالي** — synced from `ref_category_scale` for current category + échelon  
   (does **not** copy stale `NBRE_IEP` / `INDICE` from old slips onto career)
4. **Poste** — from **latest** slip ICR only (`round(ICR/45)`); else CD_FONCTION **ancienne** (001→285); else **null**. Never keep old-year ICR (e.g. 2012) when current ICR=0 / CD_FONCTION=000
5. **Family AF** — children counts from dependents ages
5b. **المصلحة** — Paradox `CD_SERVICE` is `المرسمين` / `متعاقدين`. Pull overlays SQL personnel `service_emp` (الإستغلال / الصيانة / الإدارة / الإعلام الآلي). Existing DB: `npx tsx scripts/heal-service-from-sql.ts`
5c. **أيام الغياب** — Paradox `RETENUES` is days (0–30) → `absence_days`. `SOLIDARITE` stays in `other_deduction_da`. Existing DB (skips January 2027): `npx tsx scripts/heal-retenues-days.ts`
6. **Archive** — matricules in archive list → `status_code=0`; then **latest month only** drops their payslips (dossier/CCP = active roster). Older months keep full Paradox history.
6b. **Payroll snapshot** — `employee_payroll_snapshot` is rebuilt from the imported data at the end of `pull.ts` (payroll reads this confirmed snapshot, RH edits stay pending until the comptable confirms in التعديلات المعلّقة). The `repair-career-*` / `heal-*` scripts below change **live** data only → those workers show up as pending; confirm them in the app (or re-run a full pull).
7. **Filière heal (if needed)** — `npx tsx scripts/heal-filiere-from-paradox-tp.ts` then recalc current month: `npx tsx scripts/recalc-month.ts --year=2026 --month=12`
8. **Contractuel** — IEP at **18** DA/point + ISAA 10% (BASE still 45)
7. Arabic names — `splitArabicFullName` on `NOM_PRENOM_ARABE`

### Spot-check after import

| Matricule | Expect |
|-----------|--------|
| 031330 | cat **16**, base **913**, IEP **274**, poste **285** |
| 031326 | cat **8**, échelon **6**, `echelon_index` **174** (not 145), المصلحة **مصلحة الإستغلال** |
| 031336 | poste **null** (latest ICR=0, CD_FONCTION=000 — no stale 2012 ICR) |

## Heal existing DB only (no wipe)

```bash
npx tsx scripts/repair-career-indices.ts   # درجة / indices vs scale
npm run paradox:heal-names                 # Arabic name split
npx tsx scripts/repair-career-poste.ts     # poste = latest ICR | CD_FONCTION | null
npx tsx scripts/heal-service-from-sql.ts   # المصلحة from SQL personnel, not المرسمين
npx tsx scripts/heal-retenues-days.ts     # RETENUES days → absence_days; skip January 2027
```

## Encoding / dump notes

- Dumps use Windows-1256 for Arabic Paradox text.
- `historique_paie` uses `paradox_raw.py` (pypxlib hangs on that table).
- Requires: `pip install pypxlib`

## BDD import gate

```bash
node scripts/ojor/cli.mjs env set --allow-bdd-import on
node scripts/ojor/cli.mjs env set --no-allow-bdd-import
```
