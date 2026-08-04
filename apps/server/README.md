# @paie/server — Sync API

Express + TypeScript + PostgreSQL. Stores **ciphertext envelopes only** — never the client E2EE master key.

## Setup

```bash
cd paie-desktop
copy apps\server\.env.example apps\server\.env
# Edit DATABASE_URL + OJOR_HMAC_APP_SECRET (must match desktop HMAC secret)
npm install
npm run migrate -w @paie/server
npm run dev -w @paie/server
```

Health: `GET http://127.0.0.1:8787/health` (no HMAC).

**LAN hub:** run this process on an office PC with PostgreSQL; clients set deploy mode `lan_hub` and URL `http://<hub-lan-ip>:8787`. Node binds all interfaces by default — allow firewall port **8787** if needed. Same HMAC secret + E2EE keys as cloud_active.

## Reset sync data (first empty state)

Wipes all ciphertext rows; keeps tables.

```bash
# From paie-desktop/ — requires --confirm; uses DATABASE_URL in apps/server/.env
npm run ojor -- reset-server confirm
npm run reset -w @paie/server -- --confirm
```

SQL (cPanel phpPgAdmin): [`db/reset_sync_data.sql`](./db/reset_sync_data.sql)

After reset, clients must run first upload again.

Signed routes require headers matching desktop `apiClient.ts`:
- `X-Paie-Client: paie-desktop` (preferred; WebView2 cannot set `User-Agent`)
- or `User-Agent: PaieDesktop/1.0 (Tauri; Local-First)`
- `X-Paie-Timestamp`, `X-Paie-Signature`

## Endpoints

| Method | Path | Role |
|--------|------|------|
| GET | `/api/sync/status?institutionId=` | Probe empty vs already-synced (metadata only) |
| GET | `/api/sync/devices?institutionId=` | Devices seen in sync + last client IP (sightings) |
| POST | `/api/sync/push` | Upload encrypted outbox batch (LWW); rejects if IP/device blocked |
| GET | `/api/sync/pull?since=&institutionId=` | Changes since cursor; rejects if blocked |
| POST | `/api/sync/upload-media` | Encrypted media blob |
| GET | `/api/sync/download-media/:fileId` | Download media ciphertext |
| POST | `/api/admin/rehydrate` | Full institution dump for second PC |
| GET | `/api/access/check?institutionId=&deviceId=` | Remote lockdown phone-home (`blocked`, `lockUntil`) |
| GET | `/api/access/blocks?institutionId=` | List active blocks (+ institution lock) |
| POST | `/api/access/blocks` | Create IP and/or device block |
| POST | `/api/access/blocks/:id/clear` | Clear a block |
| POST | `/api/access/lock` | K1 institution lock-until date |
| POST | `/api/access/lock/clear` | Clear institution lock |

Migrations: `db/001_sync_records.sql`, `db/002_access_control.sql` (applied in order by `npm run migrate`).

### Remote lockdown (Epic K)

- Server-authoritative `access_blocks` / `institution_locks` (not in E2EE sync envelopes).
- Desktop Admin → النشر والإعدادات → control panel (admin + `ojor_super` only).
- Clients in `cloud_active` / `lan_hub` call `/api/access/check` after login and every Home visit.
- **Offline policy:** if last check was blocked → stay blocked when server unreachable; else allow with banner.
- Standalone: no phone-home.

## Security

- HMAC-SHA256 + ±skew
- Rate limit ≤30/min/IP
- No payroll calculation
- No E2EE key on server
