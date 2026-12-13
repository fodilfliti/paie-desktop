//! In-process WebView2 HTML → PDF (`ShouldPrintHeaderAndFooter = false`).
//! Used by dossier folder export for correct layout (no Chrome headless).

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::Duration;

use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};

#[cfg(windows)]
mod win {
    use super::*;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Environment6, ICoreWebView2PrintSettings, ICoreWebView2_7,
        COREWEBVIEW2_PRINT_ORIENTATION, COREWEBVIEW2_PRINT_ORIENTATION_LANDSCAPE,
        COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT,
    };
    use webview2_com::PrintToPdfCompletedHandler;
    use windows::core::{Interface, HSTRING};

    pub fn paper_from_html(html: &str) -> (f64, f64, COREWEBVIEW2_PRINT_ORIENTATION) {
        let lower = html.to_ascii_lowercase();
        if lower.contains("size: a3 landscape") || lower.contains("size:a3 landscape") {
            return (
                420.0 / 25.4,
                297.0 / 25.4,
                COREWEBVIEW2_PRINT_ORIENTATION_LANDSCAPE,
            );
        }
        if lower.contains("size: a4 landscape") || lower.contains("size:a4 landscape") {
            return (
                297.0 / 25.4,
                210.0 / 25.4,
                COREWEBVIEW2_PRINT_ORIENTATION_LANDSCAPE,
            );
        }
        if lower.contains("320mm 320mm") {
            return (
                320.0 / 25.4,
                320.0 / 25.4,
                COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT,
            );
        }
        (
            210.0 / 25.4,
            297.0 / 25.4,
            COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT,
        )
    }

    fn print_settings(
        env: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Environment,
        html: &str,
    ) -> Result<ICoreWebView2PrintSettings, String> {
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
            // 0 → CSS @page margins from pageGeometry control every sheet.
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
        Ok(settings)
    }

    fn file_url(path: &Path) -> Result<Url, String> {
        Url::from_file_path(path).map_err(|_| format!("bad file url: {}", path.display()))
    }

    fn sleep_ms(ms: u64) {
        std::thread::sleep(Duration::from_millis(ms));
    }

    fn print_to_pdf_on_window(
        window: &tauri::WebviewWindow,
        html_for_paper: &str,
        pdf_path: &Path,
    ) -> Result<(), String> {
        let pdf_abs = std::path::absolute(pdf_path).map_err(|e| format!("pdf abs: {e}"))?;
        if let Some(parent) = pdf_abs.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("mkdir pdf: {e}"))?;
        }
        if pdf_abs.exists() {
            let _ = fs::remove_file(&pdf_abs);
        }
        let pdf_h = HSTRING::from(pdf_abs.as_os_str());
        let html_owned = html_for_paper.to_string();
        let (tx, rx) = mpsc::channel::<Result<(), String>>();

        window
            .with_webview(move |platform| {
                let send_err = |e: String| {
                    let _ = tx.send(Err(e));
                };
                let env = platform.environment();
                let settings = match print_settings(&env, &html_owned) {
                    Ok(s) => s,
                    Err(e) => return send_err(e),
                };
                let core = match unsafe { platform.controller().CoreWebView2() } {
                    Ok(c) => c,
                    Err(e) => return send_err(format!("CoreWebView2: {e}")),
                };
                let core7: ICoreWebView2_7 = match core.cast() {
                    Ok(c) => c,
                    Err(e) => return send_err(format!("ICoreWebView2_7: {e}")),
                };
                let tx2 = tx.clone();
                let handler = PrintToPdfCompletedHandler::create(Box::new(move |hr, ok| {
                    let res = match hr {
                        Ok(()) if ok => Ok(()),
                        Ok(()) => Err("PrintToPdf returned false".into()),
                        Err(e) => Err(format!("PrintToPdf: {e}")),
                    };
                    let _ = tx2.send(res);
                    Ok(())
                }));
                if let Err(e) = unsafe { core7.PrintToPdf(&pdf_h, &settings, &handler) } {
                    send_err(format!("PrintToPdf: {e}"));
                }
            })
            .map_err(|e| format!("with_webview: {e}"))?;

        rx.recv_timeout(Duration::from_secs(120))
            .map_err(|_| "PrintToPdf timeout".to_string())??;

        let meta = fs::metadata(&pdf_abs).map_err(|e| format!("pdf meta: {e}"))?;
        if meta.len() < 2048 {
            let _ = fs::remove_file(&pdf_abs);
            return Err(format!("PDF blank/too small ({} bytes)", meta.len()));
        }
        Ok(())
    }

    /// Load `html_path` in a hidden WebView2 window and write `pdf_path`.
    pub async fn html_file_to_pdf(
        app: &AppHandle,
        html_path: &Path,
        pdf_path: &Path,
        html_for_paper: &str,
    ) -> Result<(), String> {
        let url = file_url(html_path)?;
        let stem = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let win_label = format!("ojor-export-{stem}");

        if let Some(existing) = app.get_webview_window(&win_label) {
            let _ = existing.close();
            let _ = tauri::async_runtime::spawn_blocking(|| sleep_ms(100)).await;
        }

        let (tx_load, rx_load) = mpsc::channel::<bool>();
        let window = WebviewWindowBuilder::new(app, &win_label, WebviewUrl::External(url))
            .visible(false)
            .skip_taskbar(true)
            .title("OjorDesk export PDF")
            .inner_size(1024.0, 768.0)
            .on_page_load(move |_w, payload| {
                if payload.event() == PageLoadEvent::Finished {
                    let _ = tx_load.send(true);
                }
            })
            .build()
            .map_err(|e| format!("create export webview: {e}"))?;

        let loaded = tauri::async_runtime::spawn_blocking(move || {
            rx_load
                .recv_timeout(Duration::from_secs(60))
                .unwrap_or(false)
        })
        .await
        .unwrap_or(false);

        if !loaded {
            let _ = window.close();
            return Err("export webview load timeout".into());
        }

        let _ = tauri::async_runtime::spawn_blocking(|| sleep_ms(200)).await;

        let pdf = pdf_path.to_path_buf();
        let html = html_for_paper.to_string();
        let w = window.clone();
        let pdf_res = tauri::async_runtime::spawn_blocking(move || {
            print_to_pdf_on_window(&w, &html, &pdf)
        })
        .await
        .map_err(|e| format!("join pdf: {e}"))?;

        let _ = window.close();
        pdf_res
    }
}

/// Convert an on-disk HTML report to PDF via WebView2 (headers/footers off).
pub async fn html_file_to_pdf(
    app: &AppHandle,
    html_path: &Path,
    pdf_path: &Path,
    html_for_paper: &str,
) -> Result<(), String> {
    #[cfg(windows)]
    {
        win::html_file_to_pdf(app, html_path, pdf_path, html_for_paper).await
    }
    #[cfg(not(windows))]
    {
        let _ = (app, html_path, pdf_path, html_for_paper);
        Err("WebView2 PDF export is Windows-only".into())
    }
}

/// Stem relative path without extension, e.g. `01_Titulaires-CCP/01_R1` from `…/01_R1.pdf`.
pub fn export_stem_rel(rel: &Path) -> PathBuf {
    let mut stem = PathBuf::new();
    if let Some(parent) = rel.parent() {
        if parent.as_os_str().len() > 0 {
            stem.push(parent);
        }
    }
    if let Some(name) = rel.file_stem() {
        stem.push(name);
    } else {
        stem.push(rel);
    }
    stem
}
