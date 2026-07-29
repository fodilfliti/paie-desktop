---
name: actionable-errors
description: >-
  Write OjorDesk user-facing error/empty/flash messages that say what failed,
  what to do next, and where to go in the app. Use when adding or editing
  report runners, form validation, empty grids, i18n flash keys (personnel.*,
  payroll.*, rendement.*, decomptes.*, reports.*), or when the user asks for
  clearer UX errors / help text.
---

# Actionable errors (OjorDesk)

## Rule

Every user-visible failure or empty state must answer **three** things in one short line (AR + FR):

1. **What** — what is missing / blocked  
2. **Do** — concrete next action (save, calculate, open period, change field)  
3. **Where** — screen / tab / menu (e.g. الهوية، تبويب الإجازات، قائمة المردودية، شهر الرواتب)

Do **not** ship bare strings like «لا توجد بيانات» / «Aucune donnée» without a path.

## Architecture

| Layer | Responsibility |
|-------|----------------|
| Runner (`run*Report.ts`, page actions) | Return specific `messageKey` per case (not one generic empty) |
| Locales `ar.json` / `fr.json` | Human text with what + do + where |
| UI flash / StatusMsg / Reports hints | Show `t(messageKey)` only — no hard-coded Arabic/French in TSX |
| Reports catalog | Optional `reports.hint_<id>` under each name (prerequisite, not a flash) |

Prefer **specific keys**:

- `personnel.reportEmptyAbsence` not only `personnel.reportEmpty`
- `payroll.needCreateMonth` with «أنشئ الشهر من شاشة الرواتب»
- `rendement.needPeriod` with «المردودية → فتح الثلاثي»

## Patterns

**Report empty**

```
لا غيابات لهذا الشهر — سجّل في ملف الموظف ← تبويب الغيابات ثم احفظ
Aucune absence ce mois — dossier → Absences, puis enregistrer
```

**Gate / wrong mode**

```
شهادة الخبرة للمسار المنتهي فقط — الهوية → حالة المسار + تاريخ النهاية → حفظ → طباعة خبرة
```

**Validation on save**

Same shape: what field, fix, then save / reprint.

**Linked inputs**

When one field drives others (dates → days / year / month), auto-update in UI and keep save validators; tell the user in a one-line hint under the tab.

## Report entry points (HR)

| Surface | Which reports |
|---------|----------------|
| Worker **detail** Print ▾ | **Worker-scoped only** (`entry: 'worker'`) — attestation, expérience, fiche, congé |
| Workers **list** Print ▾ | **List** reports (`entry: 'list'`) |
| MenuBar / Reports page | Full catalog |

Never dump list-of-all-workers prints on a single worker dossier.

## Checklist for agents

- [ ] New `fail('…')` / `flash(t('…'))` has AR + FR strings with where-to-go  
- [ ] Empty grid copy points to the action that fills data  
- [ ] Reports page hint key if the report needs prerequisites  
- [ ] Worker detail print menu filtered to `entry: 'worker'`  
- [ ] No new generic «لا بيانات» without a follow-up clause  
