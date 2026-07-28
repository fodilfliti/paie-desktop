# @paie/server — Sync API (placeholder)

Express + TypeScript for cPanel. Not implemented yet.

Shares types/constants via `@paie/shared`.
Follow repo `.cursor/rules/backend.mdc`.

## Env

Copy `.env.example` → `.env`. Important vars:

- `OJOR_DEPLOY_MODE` — usually `cloud_active` on the host
- `OJOR_HMAC_APP_SECRET` — must match desktop HMAC secret
- `DATABASE_URL` — PostgreSQL
- `OJOR_HIDDEN_ADMIN_*` — optional server-side bootstrap

The server **never** stores the client E2EE master key.
