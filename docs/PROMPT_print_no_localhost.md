# Agent prompt — kill `localhost` / `#print` on all OjorDesk print reports

Copy everything below the line into a new agent chat.

---

## Mission

Fix Chromium/WebView2 **browser print headers/footers** that stamp `localhost…/#print` (or similar) on **every** OjorDesk HTML rapport — including شهادة أداء الخدمة (R6) and all Trésor/payroll prints. Solution must work for **all current and future reports**, keep **FR3 page margins on every sheet** (page 2+ must have top margin), and add/keep bottom **page numbers** without relying on the browser “Headers and footers” checkbox.

Repo: `c:\Users\lemsa\Documents\wilaya\paie\paie-desktop`  
Workspace rule (must stay true): `.cursor/rules/print-no-localhost-headers.mdc`

## Acceptance criteria

1. Print R6 شهادة أداء الخدمة, R5 إشعار COS (2 pages), R1, bulletin, سند الإيرادات detail — **no** `localhost`, `#print`, `1420`, or app title in top/bottom chrome.
2. Multi-page docs: **top margin present on page 2+** (not only page 1).
3. Bottom shows page index (e.g. `1 / 3`) via CSS `@page` margin boxes or equivalent app-controlled footer — not the browser URL line.
4. Preview window may still use `#print` for routing; **the printed document** must not expose that URL.
5. New reports that use `pageGeometryCss` + `openPrintPreview` inherit the fix with **no per-report hack**.
6. Tests/docs updated; do not recreate deleted footguns (see paradox / ask-before-delete rules).

## Why previous attempts failed

| Attempt | Result |
|---------|--------|
| Empty `<title>` + `about:blank` iframe `doc.write` | Often still stamps parent/`localhost` or `about:blank` when `@page` has margins |
| Print `srcDoc` / `#print` shell | Guarantees `localhost/#print` in headers |
| `@page { margin: 0 }` only | Hides URL but content flush to edge |
| `@page { margin: 0 }` + `body { padding: 10mm }` | Page 1 OK; **page 2+ lose top margin** (CSS body padding does not repeat per sheet) |
| `@page` margins restored + `@top-* { content: none }` | Margins OK; **URL often still appears** (browser auto headers ignore margin-box clearing) |

Root cause: WebView2/Chromium **automatic** header/footer when `@page` margins leave room. Cannot reliably uncheck “Headers and footers” from JS.

## Canonical files

- `packages/shared/src/print/pageGeometry.ts` — shared `@page` size/margins/page numbers
- `apps/desktop/src/features/print/openDecomptePrint.ts` — `preparePrintHtml`, `printHtmlViaAboutBlank`, `openPrintPreview`
- `apps/desktop/src/features/print/PrintPreviewPage.tsx` — preview UI; must not print shell/srcDoc
- `src-tauri/src/silent_print.rs` — already HTML→PDF→printer (batch); may inspire interactive path
- All `packages/shared/src/payroll/*Html.ts` builders — must keep using `pageGeometryCss`

## Preferred solution (implement in this order)

### A. Durable (recommended for Tauri desktop)

Route **interactive** Print (طباعة / Ctrl+P) through a path that **disables header/footer at the engine**, not via CSS tricks:

1. Inspect `silent_print.rs` / Chrome headless flags used for PDF.
2. Add a Rust command (or extend existing) that prints HTML to PDF **with headers/footers off**, then either:
   - opens the PDF in the system viewer / print dialog, or
   - sends to the default printer after user confirms in UI.
3. Keep the HTML preview window for WYSIWYG; only the **print action** uses PDF/engine path.
4. Ensure FR3 `@page` margins remain in the HTML so PDF layout matches.

### B. If staying on `window.print()` (fallback only)

Must satisfy **all** of:

1. Never print the `#print` shell or `srcDoc` iframe.
2. Printed document URL must not be `http://localhost…` (prefer true `about:blank` after write, or a **custom protocol** page with a neutral URL if WebView2 allows).
3. Margins on **every** sheet via `@page { margin: … }` — **not** body padding alone.
4. Research WebView2 `CoreWebView2PrintSettings.ShouldPrintHeaderAndFooter = false` (or Tauri equivalent) and wire it from Rust if available — this is the real fix for `window.print()`-like flows.

### C. Do not ship

- `@page { margin: 0 !important }` as the global “fix”
- Asking users to uncheck Headers and footers as the only fix
- Per-report one-off CSS that drifts from `pageGeometry.ts`

## Implementation checklist

- [x] Interactive Print: in-process **WebView2** `PrintToPdf` + `ShouldPrintHeaderAndFooter=false` → system Print dialog (`webview2_print_html`) — **not** Chrome.exe
- [x] Fallback: `printHtmlViaAboutBlank` if WebView2 path fails
- [x] `pageGeometry.ts`: real `@page` margins + `@bottom-center` page numbers
- [ ] Spot-check: R6 chahadat, R5 (2 pages), CNAS detail, decompte, bulletin
- [x] Rule: no Chrome for interactive طباعة; WebView2 headers off
- Prefer codebase-memory MCP on `paie-desktop` only when exploring

## Out of scope

- Changing payroll calculation / Paradox import
- Deleting repair scripts without asking (ask-before-delete-risky rule)
