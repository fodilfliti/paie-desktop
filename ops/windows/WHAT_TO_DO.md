## OjorDesk sync server — install on a Windows server/PC (from zero)

Result: the desktop OjorDesk PCs sync with `http://SERVER_IP:8790`. The sync server runs as a Windows service, starts with Windows and restarts by itself after a crash.

| Part | Role |
|------|------|
| PostgreSQL | stores encrypted sync records (never the E2EE key) |
| Node.js | runs `dist\server.mjs` (one bundled file — no `npm install`, no internet needed) |
| NSSM | runs the server as the Windows service `ojordesk-sync` |

Everything lives in `C:\Program Files\ojordesk_sync\`.

---

### Step 0 — On the DEV PC: build the zip

From `paie-desktop\`:

```powershell
# once: generate prod keys (HMAC + institution) shared by desktop build and server
npm run ojor -- env init-prod

# every release:
npm run server:zip
```

Output: `paie-desktop\release\ojordesk_sync_deploy.zip`.

The zip contains `app\env\server.env` = your `apps\server\.env.production` (HMAC secret). **Keep the zip private.** Use `-NoEnv` (`powershell -File .\ops\windows\build-zip.ps1 -NoEnv`) to leave it out and fill `.env.production` by hand on the server.

Build the desktop installer with the **same** `.env.production` (same HMAC + institution):

```powershell
npm run ojor -- build --mode lan_hub --host http://SERVER_IP:8790
```

### Step 1 — Download (while the server still has internet)

1. **Node.js LTS** (20 or newer) — Windows Installer (.msi), x64 — https://nodejs.org
2. **PostgreSQL** (16, 17 or 18) — Windows installer — https://www.postgresql.org/download/windows/
3. **NSSM** — https://nssm.cc/download — take the **2.24-101** pre-release build (the old 2.24 has a start bug on Windows 10)
4. **`ojordesk_sync_deploy.zip`** — from the dev PC by USB

### Step 2 — Install Node.js

Run the `.msi`, keep the defaults.

### Step 3 — Install PostgreSQL

Defaults: port **5432**, choose a password for **postgres** and **write it down** (`install.ps1` asks for it). Skip Stack Builder.

Nothing to create in pgAdmin — `install.ps1` creates the user and database from `DATABASE_URL`.

### Step 4 — Folders and files

Create (as Administrator) `C:\Program Files\ojordesk_sync\`, then:

| Put this | Here |
|----------|------|
| content of the zip (the `app` folder) | `C:\Program Files\ojordesk_sync\app\` |
| NSSM zip, extracted | `C:\Program Files\ojordesk_sync\nssm\` |

Check: `C:\Program Files\ojordesk_sync\app\dist\server.mjs` exists.

### Step 5 — Run the installer (one command)

**New PowerShell as Administrator:**

```powershell
cd "C:\Program Files\ojordesk_sync\app"
powershell -ExecutionPolicy Bypass -File .\ops\windows\install.ps1
```

It will:

1. Check Node, PostgreSQL, NSSM
2. Create `.env.production` from `env\server.env` (or the example) — kept on re-run
3. Stop if `OJOR_HMAC_APP_SECRET` is missing (it must equal desktop `VITE_OJOR_HMAC_APP_SECRET`)
4. Replace a placeholder DB password (`CHANGE_ME` / `REPLACE_…`) with a random one
5. Ask for the **postgres** password, create the DB user + database
6. Run migrations (`dist\migrate.mjs`)
7. Create the service `ojordesk-sync` (auto start, restart on crash, logs rotated at 10 MB)
8. Open TCP **8790** in the firewall
9. Test `http://127.0.0.1:8790/health` and print the LAN URL for the clients

### Step 6 — Connect the desktop PCs

- On the server: `http://127.0.0.1:8790/health` → `{"ok":true,...}`
- From a client PC: `http://SERVER_IP:8790/health` in a browser
- In OjorDesk: deploy mode **lan_hub**, sync URL `http://SERVER_IP:8790` (or install the build made with `--mode lan_hub --host …`)

Must match between server `.env.production` and desktop build:

| Server | Desktop |
|--------|---------|
| `OJOR_HMAC_APP_SECRET` | `VITE_OJOR_HMAC_APP_SECRET` |
| `OJOR_ALLOWED_INSTITUTION_IDS` | `VITE_OJOR_INSTITUTION_ID` |

Give the server a **fixed IP** (or DHCP reservation) — clients store the URL.

---

### Updating the server later

1. Dev PC: `npm run server:zip`
2. Server: extract the new zip over `C:\Program Files\ojordesk_sync\app\` (your `.env.production` is not in the zip, so it is kept)
3. Administrator PowerShell:

```powershell
cd "C:\Program Files\ojordesk_sync\app"
powershell -ExecutionPolicy Bypass -File .\ops\windows\deploy.ps1
```

Stops the service, runs new migrations, restarts, checks `/health`. No internet needed.

---

### Useful commands

| Action | Command |
|--------|---------|
| Full check (service, health, disk, logs) | `powershell -ExecutionPolicy Bypass -File .\ops\windows\status.ps1` |
| Restart (Administrator) | `powershell -ExecutionPolicy Bypass -File .\ops\windows\status.ps1 -Restart` |
| Service status | `Get-Service ojordesk-sync` |
| Logs | `C:\Program Files\ojordesk_sync\logs\sync-out.log` / `sync-err.log` |
| Wipe sync data (first empty state — clients must re-upload) | `cd app; $env:NODE_ENV="production"; node dist\reset.mjs --confirm` |

### Backups (recommended, weekly)

```powershell
& "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe" -h 127.0.0.1 -U ojor -F c -f "D:\backup\ojordesk_sync.dump" ojordesk_sync
```

Use the user / database from `DATABASE_URL`; change `18` to your PostgreSQL version. Each desktop PC also keeps its own local `ojordesk.db`.

### Problems

| Symptom | Fix |
|---------|-----|
| `node` not found | Close PowerShell and open a new one after installing Node.js |
| "OJOR_HMAC_APP_SECRET … missing" | Paste the desktop `VITE_OJOR_HMAC_APP_SECRET` into `app\.env.production`, re-run `install.ps1` |
| Wrong postgres password | Re-run `install.ps1` (safe to run again) |
| Client: 401 / signature error | HMAC differs, or the PC clock is off by > 30 s (sync Windows time) |
| Client: institution rejected | `OJOR_ALLOWED_INSTITUTION_IDS` ≠ desktop `VITE_OJOR_INSTITUTION_ID` |
| Client cannot reach server | Firewall rule "OjorDesk Sync 8790", same network, fixed server IP |
| Service stops right away | Read `logs\sync-err.log` (usually DATABASE_URL / Postgres down) |
