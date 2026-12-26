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
- Color schema: CSS vars in `styles/index.css` — surfaces, accent navy, button variants (`.btn-primary|secondary|ghost|danger|danger-outline|warning|success-outline`), `.desk-control`
- Secondary / ghost / link buttons must keep a **visible strong border + fill**; never transparent or white-on-white borders
- Title bar uses navy + light ghost actions
- Latin: Segoe UI; Arabic: Tajawal/Cairo
- Role accents as thin indicators only (teal accountant / amber admin / green HR)
- **Paie workspace:** monthly / rendement / decomptes share one title + `TabStrip` (`PaieWorkspaceTabs`); no Back-to-payroll chrome between them; payslip detail stays a drill-in with Back
- **Worker file / sidebar:** `InfoCard` + `InfoRow` on `bg-desk-sunken` — tinted label column, strong section borders

## Shared components

`apps/desktop/src/components/ui/` — Button, TextField (typed), Select, SearchableSelect, Checkbox, CommandBar, TabStrip, DataGrid, Dialog, ReportOptionsDialog, PageFrame, SplitPane, MenuBar, ToolbarMenu, FlashProvider

## Dual entry: print / export / reports

When adding a payroll report action:

1. **Register** it once in `features/payroll/payrollReports.ts` (`kind` + `fields` preset).
2. **Runner** in `runPayrollReport.ts` (load run by month → filter → print/export).
3. Print entry points that both call `openPayrollReport(kind)`:
   - **MenuBar → Paie** (header dropdown) — works from any page
   - **Payroll CommandBar** `ToolbarMenu` **Print ▾** — prefills current month + list filters
4. Monthly CCP / Trésor / Banques **TXT** export is on **دوسية الخزينة**, not on شهر الرواتب and not in the payroll MenuBar.
5. Rendement / décomptes keep their own Export ▾.
6. Options UI is always `ReportOptionsDialog` (flexible fields: month, payment channel, worker scope, locale, bordereau, …). Do **not** invent a second popup or hardcode `window.prompt`.

## Workers list

Row click, **فتح**, and double-click select the worker and fill the right sidebar. **عرض الملف** stays a sidebar button.

## Forbidden

Gradients, `rounded-2xl` marketing cards, pill clusters, left sidebar nav, mixed AR/FR labels, `window.prompt` for primary flows, white-on-white worker panes

## Checklist

- [ ] Menu bar navigation (no left nav sidebar)
- [ ] Print: MenuBar **and** CommandBar → same `ReportOptionsDialog`
- [ ] Payroll TXT export stays on the Trésor dossier
- [ ] Strings via i18n
- [ ] Typed inputs + light validation
- [ ] RBAC unchanged
