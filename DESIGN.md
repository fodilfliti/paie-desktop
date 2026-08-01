# OjorDesk UI design

**Look:** dense Windows desktop data app (menu bar + CommandBar + DataGrid), not a web admin SaaS skin.

**Agent skill (source of truth for UI edits):** [`.cursor/skills/windows-desktop-ui/SKILL.md`](.cursor/skills/windows-desktop-ui/SKILL.md)

## Stack

- Tauri v2 + React + TypeScript + Tailwind
- Shared controls: `apps/desktop/src/components/ui/`
- Tokens: `apps/desktop/src/styles/index.css` + `apps/desktop/tailwind.config.js`

## Color schema (Windows / institutional)

Defined as CSS variables in `styles/index.css`. Do **not** invent one-off whites that hide controls.

| Token | Light value (approx) | Use |
|-------|----------------------|-----|
| `--surface` | cool gray `#e8ecf1` | Window canvas |
| `--surface-raised` | `#fff` | Grids, dialogs |
| `--surface-chrome` | `#f4f6f9` | CommandBar / tabs |
| `--surface-header` | `#d9e2ec` | Page title strip |
| `--titlebar` | navy `#163a5f` | App title bar (white text) |
| `--text` / `--text-secondary` | `#1a2332` / `#3d4f63` | Body / muted |
| `--border-strong` | `#7a8fa3` | Inputs & secondary buttons |
| `--accent` | navy `#163a5f` | Primary actions |
| `--danger` / `--success` | red / green | Destructive / OK messages |

### Buttons (`.btn-*`)

| Variant | Look |
|---------|------|
| **primary** | Solid navy + white text |
| **secondary** | Cool fill + **strong border** + navy text (must stay visible on white) |
| **ghost** | Cool fill + **strong border** + muted text (same visibility rule as secondary) |
| **danger** | Solid danger red (confirm dialogs) |
| **danger-outline** | Soft danger fill + danger text/border (remove from month, destructive row actions) |
| **warning** | Soft amber fill + warning text/border (close month, archive) |
| **success-outline** | Soft green fill + success text/border (add to month, restore) |

React `Button` variants: `primary` | `secondary` | `ghost` | `danger` | `dangerOutline` | `warning` | `successOutline` | `link`.

### Controls (`.desk-control`)

White/raised fill, **strong border**, dark text; focus ring uses `--border-focus` (Windows blue).

## Fonts

- Arabic (RTL): Tajawal, Cairo
- Latin (LTR): Segoe UI, system-ui (not Inter as primary)

## Chrome layout

```
┌────────────────────────────────────────┐
│ TitleBar (navy · logo · ع/FR · Lock)   │
├────────────────────────────────────────┤
│ MenuBar: File · Personnel · Paie · …   │
├────────────────────────────────────────┤
│ PageFrame + optional TabStrip          │
│ CommandBar + DataGrid                  │
├────────────────────────────────────────┤
│ StatusBar                              │
└────────────────────────────────────────┘
```

**Paie workspace:** one title (**الرواتب / Paie**) + tabs **الشهرية | المردودية | التسويات** (`PaieWorkspaceTabs`). No “← back to payroll” between those views. Payslip detail is a drill-in with Back.

## Out of product nav (v1)

Stock, Mission, Budget, school grants, matrice stub, Excel dump — do not add dead buttons.
