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

Signed routes require headers matching desktop `apiClient.ts`:
- `X-Paie-Client: paie-desktop` (preferred; WebView2 cannot set `User-Agent`)
- or `User-Agent: PaieDesktop/1.0 (Tauri; Local-First)`
- `X-Paie-Timestamp`, `X-Paie-Signature`

## Endpoints

| Method | Path | Role |
|--------|------|------|
| GET | `/api/sync/status?institutionId=` | Probe empty vs already-synced (metadata only) |
| POST | `/api/sync/push` | Upload encrypted outbox batch (LWW) |
| GET | `/api/sync/pull?since=&institutionId=` | Changes since cursor |
| POST | `/api/sync/upload-media` | Encrypted media blob |
| GET | `/api/sync/download-media/:fileId` | Download media ciphertext |
| POST | `/api/admin/rehydrate` | Full institution dump for second PC |

## Security

- HMAC-SHA256 + ±skew
- Rate limit ≤30/min/IP
- No payroll calculation
- No E2EE key on server
