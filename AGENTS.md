# AGENTS.md — OjorDesk

**Product name:** OjorDesk

## Read first (in order)
1. **`.cursor/skills/ojordesk-workflow/SKILL.md`** — new-chat workflow
2. **`README.md`** — commands, env, DB reset, legacy pull, **production checklist**
3. **`OJOR_DESK_CONTEXT.md`** — product rules + current phase (small tasks)
4. Deeper: `../_analysis/MEMORY.md`, `STRATEGY.md`, `ARCHITECTURE_NOTES.md`

## Layout
- `apps/desktop` — React/TS frontend (`@paie/desktop`)
- `apps/server` — Express sync API placeholder (`@paie/server`)
- `packages/shared` — shared types + SQLite migrations (`@paie/shared`)
- `scripts/legacy-import/` — SQL Server workers pull CLI
- `src-tauri/` — Rust shell (temporary root; may move under `apps/desktop` later)

## Non-negotiables
1. SQLite-first UI CRUD
2. Modern 3NF schema (UUID + metadata) — never blind-copy legacy
3. Encrypt sensitive fields/avatars before outbox/network
4. HMAC on sync API
5. Arabic RTL default / French LTR
6. Roles: admin | accountant | personnel (+ hidden super)
7. Print is live (WebView2); keep calc/models correct and follow the print workspace rule
8. Migrations only in `packages/shared/db/migrations/` — no `source_note`
9. Secrets via `.env` (from `.env.example`) — never commit real keys; modes via `OJOR_DEPLOY_MODE` / `VITE_OJOR_DEPLOY_MODE`
10. HR “users” = **workers** (`employees`); app logins = `users` table (RBAC)
11. **Actionable UX errors** — flash/empty/report failures must include what + next action + where (see `.cursor/skills/actionable-errors/SKILL.md`)
12. Worker dossier Print ▾ = **single-worker** reports only; list reports stay on workers list / MenuBar / Reports

## Migrations
Only edit `packages/shared/db/migrations/`.
Validate: `node packages/shared/scripts/validate-migrations.cjs`
