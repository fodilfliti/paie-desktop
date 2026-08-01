# Legacy SQL Server import (workers + payslips)

Pulls **workers** (`t_personnel`) — not app login accounts — plus children and payslips into OjorDesk SQLite.

## Env

```env
LEGACY_MSSQL_SERVER=localhost
LEGACY_MSSQL_DATABASE=personnel
```

Windows integrated auth via PowerShell SqlClient (SQL Server 2008 OK).

## Commands

```bash
# Incremental / full pull into a SQLite file
npm run legacy:pull -- --mode incremental --sqlite .data/ojordesk-import.db
npm run legacy:pull -- --mode full --sqlite .data/ojordesk-import.db

# App-login seed for migration 005 (no sample workers by default)
npm run legacy:seed-anonymized
# Optional offline demo workers only:
npm run legacy:seed-anonymized -- --with-sample-workers
```

## In-app

Hidden-admin panel on the home screen (Tauri): **Pull updates** / **Full migrate**.
Uses Rust → PowerShell fetch, then shared TS mappers into local SQLite.

## Month names

Legacy `mois` is often Arabic (`جانفي`, …) — mapper converts to 1–12.
