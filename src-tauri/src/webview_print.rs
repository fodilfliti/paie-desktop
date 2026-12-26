//! Interactive + batch (dev) print via in-process WebView2.
//!
//! - Interactive: `ShowPrintUI(SYSTEM)` — Windows dialog stays open.
//! - Batch / Dev auto-print: silent `Print` to a named printer (no Chrome, no PDF).
//! Paper size/orientation come from report HTML (`@page` / size hints), same as export PDF.

use crate::silent_print::SilentPrintResult;
use tauri::AppHandle;

#[cfg(windows)]
mod win {
    use super::SilentPrintResult;
    use crate::dossier_export::ensure_html_document_pub;
    use std::fs;
    use std::path::{Path, PathBuf};
    use std::sync::mpsc;
    use std::time::{Duration, SystemTime, UNIX_EPOCH};
    use tauri::webview::PageLoadEvent;
    use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Environment6, ICoreWebView2PrintSettings, ICoreWebView2PrintSettings2,
        ICoreWebView2_16, COREWEBVIEW2_PRINT_COLLATION_COLLATED,
        COREWEBVIEW2_PRINT_DIALOG_KIND_SYSTEM, COREWEBVIEW2_PRINT_ORIENTATION,
        COREWEBVIEW2_PRINT_ORIENTATION_LANDSCAPE, COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT,
        COREWEBVIEW2_PRINT_STATUS_SUCCEEDED,
    };
    use webview2_com::PrintCompletedHandler;
    use windows::core::{Interface, HSTRING};

    fn temp_dir() -> Result<PathBuf, String> {
        let base = std::env::temp_dir().join("ojordesk-webview-print");
        fs::create_dir_all(&base).map_err(|e| format!("mkdir temp: {e}"))?;
        Ok(base)
    }

    fn unique_stem() -> String {
        let ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        format!("wv-{ms}-{}", std::process::id())
    }

    fn file_url(path: &Path) -> Result<Url, String> {
        Url::from_file_path(path).map_err(|_| format!("bad file url: {}", path.display()))
    }

    fn sleep_ms(ms: u64) {
        std::thread::sleep(Duration::from_millis(ms));
    }

    fn paper_from_html(html: &str) -> (f64, f64, COREWEBVIEW2_PRINT_ORIENTATION) {
        let p = crate::print_paper::paper_from_html(html);
        let orient = if p.landscape {
            COREWEBVIEW2_PRINT_ORIENTATION_LANDSCAPE
        } else {
            COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT
        };
        (p.width_in, p.height_in, orient)
    }

    fn clamp_copies(copies: i32) -> i32 {
        copies.clamp(1, 9)
    }

    /// Returns print settings and whether WebView2 accepted the copy count.
    /// When copies > 1 and SetCopies fails, the caller reprints the same job.
    fn print_settings_silent(
        env: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Environment,
        html: &str,
        printer: Option<&str>,
        copies: i32,
    ) -> Result<(ICoreWebView2PrintSettings, bool), String> {
        let env6: ICoreWebView2Environment6 = env
            .cast()
            .map_err(|e| format!("Environment6: {e}"))?;
        let settings = unsafe { env6.CreatePrintSettings() }
            .map_err(|e| format!("CreatePrintSettings: {e}"))?;
        let (w, h, orient) = paper_from_html(html);
        unsafe {
            settings
                .SetPageWidth(w)
                .map_err(|e| format!("SetPageWidth: {e}"))?;
            settings
                .SetPageHeight(h)
                .map_err(|e| format!("SetPageHeight: {e}"))?;
            settings
                .SetOrientation(orient)
                .map_err(|e| format!("SetOrientation: {e}"))?;
            // 0 → let CSS @page margins from pageGeometry drive the sheet.
            settings
                .SetMarginTop(0.0)
                .map_err(|e| format!("SetMarginTop: {e}"))?;
            settings
                .SetMarginBottom(0.0)
                .map_err(|e| format!("SetMarginBottom: {e}"))?;
            settings
                .SetMarginLeft(0.0)
                .map_err(|e| format!("SetMarginLeft: {e}"))?;
            settings
                .SetMarginRight(0.0)
                .map_err(|e| format!("SetMarginRight: {e}"))?;
            settings
                .SetScaleFactor(1.0)
                .map_err(|e| format!("SetScaleFactor: {e}"))?;
            settings
                .SetShouldPrintBackgrounds(true)
                .map_err(|e| format!("SetShouldPrintBackgrounds: {e}"))?;
            settings
                .SetShouldPrintHeaderAndFooter(false)
                .map_err(|e| format!("SetShouldPrintHeaderAndFooter: {e}"))?;
            let empty = HSTRING::from("");
            let _ = settings.SetHeaderTitle(&empty);
            let _ = settings.SetFooterUri(&empty);
        }
        let copies = clamp_copies(copies);
        let mut copies_applied = copies <= 1;
        match settings.cast::<ICoreWebView2PrintSettings2>() {
            Ok(settings2) => {
                if let Some(name) = printer.map(str::trim).filter(|s| !s.is_empty()) {
                    unsafe {
                        settings2
                            .SetPrinterName(&HSTRING::from(name))
                            .map_err(|e| format!("SetPrinterName: {e}"))?;
                    }
                }
                if copies > 1 {
                    match unsafe { settings2.SetCopies(copies) } {
                        Ok(()) => {
                            let _ = unsafe {
                                settings2.SetCollation(COREWEBVIEW2_PRINT_COLLATION_COLLATED)
                            };
                            copies_applied = true;
                        }
                        Err(_) => {
                            copies_applied = false;
                        }
                    }
                }
            }
            Err(e) => {
                if printer.map(str::trim).filter(|s| !s.is_empty()).is_some() {
                    return Err(format!("PrintSettings2: {e}"));
                }
            }
        }
        Ok((settings, copies_applied))
    }

    /// One silent Print. Returns whether the job used the requested copy count.
    fn print_direct_once(
        window: &tauri::WebviewWindow,
        html: &str,
        printer: Option<&str>,
        copies: i32,
        timeout_secs: u64,
    ) -> Result<bool, String> {
        let html_owned = html.to_string();
        let printer_owned = printer.map(str::to_string);
        let (tx, rx) = mpsc::channel::<Result<bool, String>>();

        window
            .with_webview(move |platform| {
                let send_err = |e: String| {
                    let _ = tx.send(Err(e));
                };
                let env = platform.environment();
                let (settings, copies_applied) = match print_settings_silent(
                    &env,
                    &html_owned,
                    printer_owned.as_deref(),
                    copies,
                ) {
                    Ok(s) => s,
                    Err(e) => return send_err(e),
                };
                let core = match unsafe { platform.controller().CoreWebView2() } {
                    Ok(c) => c,
                    Err(e) => return send_err(format!("CoreWebView2: {e}")),
                };
                let core16: ICoreWebView2_16 = match core.cast() {
                    Ok(c) => c,
                    Err(e) => return send_err(format!("ICoreWebView2_16: {e}")),
                };

                let tx2 = tx.clone();
                let handler = PrintCompletedHandler::create(Box::new(move |hr, status| {
                    let res = match hr {
                        Ok(()) if status == COREWEBVIEW2_PRINT_STATUS_SUCCEEDED => {
                            Ok(copies_applied)
                        }
                        Ok(()) => Err(format!("Print status={status:?}")),
                        Err(e) => Err(format!("Print: {e}")),
                    };
                    let _ = tx2.send(res);
                    Ok(())
                }));

                if let Err(e) = unsafe { core16.Print(&settings, &handler) } {
                    send_err(format!("Print: {e}"));
                }
            })
            .map_err(|e| format!("with_webview: {e}"))?;

        rx.recv_timeout(Duration::from_secs(timeout_secs))
            .map_err(|_| "Print timeout".to_string())?
    }

    /// Silent Print to named/default printer — used by Dev auto-print and preview direct print.
    /// Collated copies when WebView2 accepts SetCopies; otherwise the same job is sent again.
    fn print_direct(
        window: &tauri::WebviewWindow,
        html: &str,
        printer: Option<&str>,
        copies: i32,
    ) -> Result<(), String> {
        let copies = clamp_copies(copies);
        let timeout_secs = 180u64.saturating_mul(copies as u64).max(180);
        let applied = print_direct_once(window, html, printer, copies, timeout_secs)?;
        if applied || copies <= 1 {
            return Ok(());
        }
        // SetCopies failed: reprint the same collated job until the count is reached.
        for _ in 1..copies {
            print_direct_once(window, html, printer, 1, 180)?;
        }
        Ok(())
    }

    fn ps_quote(s: &str) -> String {
        s.replace('\'', "''")
    }

    fn run_ps(script: &str) -> Result<String, String> {
        use std::process::Command;
        let mut cmd = Command::new("powershell");
        cmd.args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script]);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }
        let output = cmd.output().map_err(|e| format!("powershell: {e}"))?;
        if !output.status.success() {
            let err = String::from_utf8_lossy(&output.stderr);
            return Err(err.chars().take(220).collect());
        }
        Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
    }

    fn get_default_printer() -> Option<String> {
        run_ps(
            "(Get-CimInstance Win32_Printer | Where-Object { $_.Default } | Select-Object -First 1 -ExpandProperty Name)",
        )
        .ok()
        .filter(|s| !s.is_empty())
    }

    fn set_default_printer(name: &str) -> Result<(), String> {
        let p = ps_quote(name.trim());
        let script = format!(
            r#"
$ErrorActionPreference = 'Stop'
$pr = Get-CimInstance Win32_Printer | Where-Object {{ $_.Name -eq '{p}' }} | Select-Object -First 1
if (-not $pr) {{ throw "Printer not found: {p}" }}
Invoke-CimMethod -InputObject $pr -MethodName SetDefaultPrinter | Out-Null
"#
        );
        run_ps(&script)?;
        Ok(())
    }

    /// Open the Windows system print dialog (no Chrome, no PDF).
    /// If `preferred` is set, temporarily make it the Windows default so the dialog
    /// pre-selects it, then restore the previous default.
    fn show_system_print_dialog(
        window: &tauri::WebviewWindow,
        preferred: Option<&str>,
    ) -> Result<(), String> {
        let preferred = preferred.map(str::trim).filter(|s| !s.is_empty());
        let prev = if preferred.is_some() {
            get_default_printer()
        } else {
            None
        };
        if let Some(name) = preferred {
            if let Err(e) = set_default_printer(name) {
                // Still open dialog — user can pick manually.
                let _ = e;
            } else {
                sleep_ms(300);
            }
        }

        let (tx, rx) = mpsc::channel::<Result<(), String>>();
        window
            .with_webview(move |platform| {
                let send = |r: Result<(), String>| {
                    let _ = tx.send(r);
                };
                let core = match unsafe { platform.controller().CoreWebView2() } {
                    Ok(c) => c,
                    Err(e) => return send(Err(format!("CoreWebView2: {e}"))),
                };
                let core16: ICoreWebView2_16 = match core.cast() {
                    Ok(c) => c,
                    Err(e) => return send(Err(format!("ICoreWebView2_16: {e}"))),
                };
                match unsafe { core16.ShowPrintUI(COREWEBVIEW2_PRINT_DIALOG_KIND_SYSTEM) } {
                    Ok(()) => send(Ok(())),
                    Err(e) => send(Err(format!("ShowPrintUI: {e}"))),
                }
            })
            .map_err(|e| format!("with_webview: {e}"))?;
        let shown = rx
            .recv_timeout(Duration::from_secs(30))
            .map_err(|_| "ShowPrintUI timeout".to_string())?;

        // Dialog has opened and should have read the default; restore previous.
        sleep_ms(800);
        if let Some(old) = prev {
            let _ = set_default_printer(&old);
        }
        shown
    }

    struct LoadedPrintWindow {
        window: tauri::WebviewWindow,
        html_path: PathBuf,
        body: String,
    }

    async fn load_print_window(
        app: &AppHandle,
        html: &str,
        title: &str,
        label_prefix: &str,
    ) -> Result<LoadedPrintWindow, String> {
        let body = ensure_html_document_pub(html);
        if body.len() < 80 {
            return Err("empty HTML".into());
        }
        let dir = temp_dir()?;
        let stem = unique_stem();
        let html_path = dir.join(format!("{stem}.html"));
        fs::write(&html_path, body.as_bytes()).map_err(|e| format!("write html: {e}"))?;
        let file_url = match file_url(&html_path) {
            Ok(u) => u,
            Err(e) => {
                let _ = fs::remove_file(&html_path);
                return Err(e);
            }
        };

        let win_label = format!("{label_prefix}-{stem}");
        if let Some(existing) = app.get_webview_window(&win_label) {
            let _ = existing.close();
            let _ = tauri::async_runtime::spawn_blocking(|| sleep_ms(150)).await;
        }

        let (tx_load, rx_load) = mpsc::channel::<bool>();
        let window = match WebviewWindowBuilder::new(
            app,
            &win_label,
            WebviewUrl::External(file_url),
        )
        .visible(false)
        .skip_taskbar(true)
        .title(title)
        .inner_size(1024.0, 768.0)
        .on_page_load(move |_w, payload| {
            if payload.event() == PageLoadEvent::Finished {
                let _ = tx_load.send(true);
            }
        })
        .build()
        {
            Ok(w) => w,
            Err(e) => {
                let _ = fs::remove_file(&html_path);
                return Err(format!("create print webview: {e}"));
            }
        };

        let loaded = tauri::async_runtime::spawn_blocking(move || {
            rx_load
                .recv_timeout(Duration::from_secs(60))
                .unwrap_or(false)
        })
        .await
        .unwrap_or(false);

        if !loaded {
            let _ = window.close();
            let _ = fs::remove_file(&html_path);
            return Err("print webview load timeout".into());
        }

        let _ = tauri::async_runtime::spawn_blocking(|| sleep_ms(200)).await;
        Ok(LoadedPrintWindow {
            window,
            html_path,
            body,
        })
    }

    pub async fn webview2_print_html(
        app: AppHandle,
        html: String,
        job_label: String,
        printer: Option<String>,
    ) -> Result<SilentPrintResult, String> {
        let label = if job_label.trim().is_empty() {
            "job".into()
        } else {
            job_label
        };

        let loaded = match load_print_window(&app, &html, "OjorDesk print", "ojor-print").await {
            Ok(l) => l,
            Err(e) => {
                return Ok(SilentPrintResult {
                    ok: false,
                    job_label: label,
                    error: Some(e),
                });
            }
        };

        // Always open Windows system print dialog. Optional preferred printer is
        // temporarily set as Windows default so the dialog pre-selects it.
        let print_res = {
            let w = loaded.window.clone();
            let printer_opt = printer.clone();
            tauri::async_runtime::spawn_blocking(move || {
                show_system_print_dialog(&w, printer_opt.as_deref())
            })
            .await
            .map_err(|e| format!("join print: {e}"))?
        };

        match print_res {
            Ok(()) => {
                // Keep webview alive while the system dialog is in use.
                let w = loaded.window.clone();
                let html_cleanup = loaded.html_path.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = tauri::async_runtime::spawn_blocking(|| sleep_ms(10 * 60_000)).await;
                    let _ = w.close();
                    let _ = fs::remove_file(&html_cleanup);
                });
                Ok(SilentPrintResult {
                    ok: true,
                    job_label: label,
                    error: None,
                })
            }
            Err(e) => {
                let _ = loaded.window.close();
                let _ = fs::remove_file(&loaded.html_path);
                Ok(SilentPrintResult {
                    ok: false,
                    job_label: label,
                    error: Some(e),
                })
            }
        }
    }

    /// Dev / batch: silent Print to one printer (A4 portrait/landscape from HTML).
    pub async fn webview2_silent_print_html(
        app: AppHandle,
        html: String,
        job_label: String,
        printer: Option<String>,
        copies: i32,
    ) -> Result<SilentPrintResult, String> {
        let label = if job_label.trim().is_empty() {
            "job".into()
        } else {
            job_label
        };

        let loaded =
            match load_print_window(&app, &html, "OjorDesk silent print", "ojor-silent").await {
                Ok(l) => l,
                Err(e) => {
                    return Ok(SilentPrintResult {
                        ok: false,
                        job_label: label,
                        error: Some(e),
                    });
                }
            };

        let print_res = {
            let w = loaded.window.clone();
            let body = loaded.body.clone();
            let printer_opt = printer.clone();
            tauri::async_runtime::spawn_blocking(move || {
                print_direct(&w, &body, printer_opt.as_deref(), copies)
            })
            .await
            .map_err(|e| format!("join silent print: {e}"))?
        };

        let _ = loaded.window.close();
        let _ = fs::remove_file(&loaded.html_path);

        match print_res {
            Ok(()) => Ok(SilentPrintResult {
                ok: true,
                job_label: label,
                error: None,
            }),
            Err(e) => Ok(SilentPrintResult {
                ok: false,
                job_label: label,
                error: Some(e),
            }),
        }
    }
}

#[tauri::command]
pub async fn webview2_print_html(
    app: AppHandle,
    html: String,
    job_label: String,
    printer: Option<String>,
) -> Result<SilentPrintResult, String> {
    #[cfg(windows)]
    {
        win::webview2_print_html(app, html, job_label, printer).await
    }
    #[cfg(not(windows))]
    {
        let _ = (app, html, printer);
        Ok(SilentPrintResult {
            ok: false,
            job_label,
            error: Some("webview2_print_html is Windows-only".into()),
        })
    }
}

/// Dev batch auto-print: WebView2 silent Print (no Chrome, no PDF, no dialog).
#[tauri::command]
pub async fn webview2_silent_print_html(
    app: AppHandle,
    html: String,
    job_label: String,
    printer: Option<String>,
    copies: Option<i32>,
) -> Result<SilentPrintResult, String> {
    let copies = copies.unwrap_or(1);
    #[cfg(windows)]
    {
        win::webview2_silent_print_html(app, html, job_label, printer, copies).await
    }
    #[cfg(not(windows))]
    {
        let _ = (app, html, printer, copies);
        Ok(SilentPrintResult {
            ok: false,
            job_label,
            error: Some("webview2_silent_print_html is Windows-only".into()),
        })
    }
}
