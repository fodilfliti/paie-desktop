---
name: windows-desktop-ui
description: >-
  OjorDesk Windows-dense desktop UI rules (menu bar + CommandBar + DataGrid).
  Use when editing OjorDesk shell, login, feature pages, Tailwind/theme tokens,
  or any apps/desktop React UI so work stays desktop-native not web-SaaS.
---

# OjorDesk Windows Desktop UI

## Goal

Dense **Windows data app** for Algerian public-sector payroll (Tauri + React + Tailwind). Users come from Delphi — prefer **header menu bar with dropdowns**, full-bleed grids, and command chrome.

## Required chrome

1. **Title bar** + **menu bar** (`MenuBar`) — File / Personnel / Paie / … dropdowns. **No left sidebar.**
2. **Workspace** — `PageFrame` + optional `CommandBar` + body
3. **Status bar** — DB, deploy mode, user, role

Login: compact dialog — **no gradients**.

## Language

- Use `t('key')` only — never hardcode mixed Arabic+French in one string
- One UI language at a time (AR or FR via View menu)
- Prefer clear HR terms (e.g. family/ayants droit, not vague “تابع”) + short help text under tabs

## Density & tokens

- Row ~32px; radius 2–4px; **strong** control borders (not invisible hairlines on white)
- Color schema: CSS vars in `styles/index.css` — surfaces, accent navy, button variants (`.btn-primary|secondary|ghost|danger`), `.desk-control`
- Secondary buttons must keep a visible border+fill; never white-on-white
- Title bar uses navy + light ghost actions
- Latin: Segoe UI; Arabic: Tajawal/Cairo
- Role accents as thin indicators only (teal accountant / amber admin / green HR)

## Shared components

`apps/desktop/src/components/ui/` — Button, TextField (typed), Select, Checkbox, CommandBar, TabStrip, DataGrid, Dialog, PageFrame, SplitPane, MenuBar

## Forbidden

Gradients, `rounded-2xl` marketing cards, pill clusters, left sidebar nav, mixed AR/FR labels, `window.prompt` for primary flows

## Checklist

- [ ] Menu bar navigation (no sidebar)
- [ ] Strings via i18n
- [ ] Typed inputs + light validation
- [ ] RBAC unchanged
