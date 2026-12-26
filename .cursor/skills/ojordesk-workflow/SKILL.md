---
name: ojordesk-workflow
description: >-
  Start any OjorDesk / paie-desktop task with the correct repo, app command,
  database, clerk UI paths, payroll snapshot, print, and Paradox import rules.
  Use when a new chat works on workers, payroll, print, references, admin,
  BDD import, or UI in this workspace.
---

# OjorDesk workflow

Use this at the start of a task in this workspace. Then open only the files the task needs.

## 1. Orient

1. Work in `paie-desktop/` (git root). Ignore Delphi trees in the parent folder.
2. Read `paie-desktop/OJOR_DESK_CONTEXT.md` for product facts. Commands: `paie-desktop/README.md`.
3. Prefer codebase-memory (`list_projects` → search/trace) before a wide grep.

## 2. Run and data

| Need | Do |
|------|----|
| Native app | `npm run ojor -- app` from `paie-desktop/` |
| Real workers | Tauri DB `%APPDATA%\dz.wilaya.ojordesk\ojordesk.db` |
| Browser `:1420` | sql.js copy — do not treat an empty list as missing payroll data |
| Schema | new file in `packages/shared/db/migrations/` only |
| Build | `npx vite build` in `apps/desktop` |

PowerShell + Python sqlite: single quotes outside, double quotes inside. Close the app before a write import.

## 3. Clerk paths (do not regress)

- Workers list click / **فتح** / double-click → sidebar, not the dossier dialog.
- **عرض الملف** and sidebars: `InfoCard` / `InfoRow`, sunken canvas, visible borders.
- Grades: `loadGradeOptions` + `SearchableSelect`.
- Post change: sidebar career dialogs only.
- Monthly bank TXT: **دوسية الخزينة**, not the payroll list Export menu.
- Print: follow workspace rule `print-no-localhost-headers.mdc`.
- Paradox pull: workspace rule `paradox-bdd-import.mdc` (CLI only).

## 4. UI and copy

Follow `.cursor/skills/windows-desktop-ui/SKILL.md` and `.cursor/skills/actionable-errors/SKILL.md` when those folders exist. Shared controls: `apps/desktop/src/components/ui/`. Every user-facing error says what, next action, and where (AR+FR).

## 5. Finish

Verify the screen the clerk uses. Build before commit. Git root is `paie-desktop`. Do not commit `.env`, `*.db`, keys, or `dist/`. If the user is still sending small follow-up fixes on the same task, wait — do not push until that batch is finished.
