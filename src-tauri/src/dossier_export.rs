//! Save Trésor dossier reports under a user-chosen folder tree.
//! Layout:
//!   <dated>/
//!     HTML/<slice>/report.html
//!     PDF/<slice>/report.pdf
//! PDF via in-process WebView2 PrintToPdf (headers off) — not Chrome headless.
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use std::time::Duration;

use tauri::AppHandle;

use crate::webview_pdf::{export_stem_rel, html_file_to_pdf};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DossierExportFile {
    pub relative_path: String,
    pub html: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DossierOneResult {
    pub root_path: String,
    pub html_path: String,
    pub pdf_path: Option<String>,
    pub pdf_ok: bool,
    pub error: Option<String>,
}

const MIN_USEFUL_PDF_BYTES: u64 = 2048;

fn sanitize_rel(rel: &str) -> Result<PathBuf, String> {
    let trimmed = rel.trim().replace('\\', "/");
    if trimmed.is_empty() {
        return Err("empty relative_path".into());
    }
    let path = Path::new(&trimmed);
    let mut out = PathBuf::new();
    for c in path.components() {
        match c {
            Component::Normal(s) => out.push(s),
            Component::CurDir => {}
            _ => return Err(format!("unsafe relative_path: {rel}")),
        }
    }
    if out.as_os_str().is_empty() {
        return Err(format!("empty relative_path after sanitize: {rel}"));
    }
    Ok(out)
}

fn dunce_abs(path: &Path) -> PathBuf {
    fs::canonicalize(path).unwrap_or_else(|_| {
        if path.is_absolute() {
            path.to_path_buf()
        } else {
            std::env::current_dir()
                .unwrap_or_else(|_| PathBuf::from("."))
                .join(path)
        }
    })
}

fn file_url(path: &Path) -> String {
    let abs = dunce_abs(path);
    let raw = abs.to_string_lossy().replace('\\', "/");
    let with_slash = if raw.starts_with('/') {
        raw
    } else {
        format!("/{raw}")
    };
    let mut out = String::from("file://");
    for c in with_slash.chars() {
        match c {
            'A'..='Z' | 'a'..='z' | '0'..='9' | '/' | ':' | '-' | '_' | '.' | '~' => out.push(c),
            ' ' => out.push_str("%20"),
            _ => {
                for b in c.to_string().as_bytes() {
                    out.push_str(&format!("%{b:02X}"));
                }
            }
        }
    }
    out
}

/// Prefer Chrome (Edge often shows Microsoft sign-in / sync interstitial).
/// Kept for batch silent_print only — dossier export uses WebView2.
pub(crate) fn find_print_browser_pub() -> Option<PathBuf> {
    let chrome_first = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    ];
    for c in chrome_first {
        let p = PathBuf::from(c);
        if p.is_file() {
            return Some(p);
        }
    }
    None
}

fn find_chromium_browser() -> Option<PathBuf> {
    find_print_browser_pub()
}

fn run_print_to_pdf(browser: &Path, html_path: &Path, pdf_path: &Path, classic: bool) -> Result<(), String> {
    if let Some(parent) = pdf_path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("mkdir pdf parent: {e}"))?;
    }
    if pdf_path.exists() {
        let _ = fs::remove_file(pdf_path);
    }
    let url = file_url(html_path);
    let pdf_arg = format!("--print-to-pdf={}", pdf_path.to_string_lossy());
    let profile = std::env::temp_dir().join(format!(
        "ojordesk-edge-pdf-{}-{}",
        std::process::id(),
        if classic { "classic" } else { "new" }
    ));
    let _ = fs::create_dir_all(&profile);
    let profile_arg = format!("--user-data-dir={}", profile.to_string_lossy());

    let mut cmd = Command::new(browser);
    let headless = if classic { "--headless" } else { "--headless=new" };
    cmd.args([
        headless,
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-extensions",
        "--disable-background-networking",
        "--allow-file-access-from-files",
        "--run-all-compositor-stages-before-draw",
        "--virtual-time-budget=25000",
        "--emulate-media-type=print",
        "--force-device-scale-factor=1",
        "--no-pdf-header-footer",
        &profile_arg,
        &pdf_arg,
        &url,
    ]);

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let output = cmd.output().map_err(|e| format!("spawn browser: {e}"))?;
    let mut last_len = 0u64;
    for _ in 0..40 {
        std::thread::sleep(Duration::from_millis(150));
        if let Ok(meta) = fs::metadata(pdf_path) {
            let len = meta.len();
            if len >= MIN_USEFUL_PDF_BYTES && len == last_len {
                let _ = fs::remove_dir_all(&profile);
                return Ok(());
            }
            last_len = len;
        }
    }
    let _ = fs::remove_dir_all(&profile);
    if !output.status.success() {
        let err = String::from_utf8_lossy(&output.stderr);
        return Err(format!(
            "browser exit {} — {}",
            output.status,
            err.chars().take(160).collect::<String>()
        ));
    }
    if !pdf_path.is_file() {
        return Err("PDF file was not created".into());
    }
    let meta = fs::metadata(pdf_path).map_err(|e| format!("pdf meta: {e}"))?;
    if meta.len() < MIN_USEFUL_PDF_BYTES {
        let _ = fs::remove_file(pdf_path);
        return Err(format!("PDF blank/too small ({} bytes)", meta.len()));
    }
    Ok(())
}

pub(crate) fn html_to_pdf_pub(browser: &Path, html_path: &Path, pdf_path: &Path) -> Result<(), String> {
    html_to_pdf(browser, html_path, pdf_path)
}

fn html_to_pdf(browser: &Path, html_path: &Path, pdf_path: &Path) -> Result<(), String> {
    match run_print_to_pdf(browser, html_path, pdf_path, true) {
        Ok(()) => Ok(()),
        Err(e1) => run_print_to_pdf(browser, html_path, pdf_path, false)
            .map_err(|e2| format!("classic: {e1}; new: {e2}")),
    }
}

pub(crate) fn ensure_html_document_pub(html: &str) -> String {
    ensure_html_document(html)
}

fn ensure_html_document(html: &str) -> String {
    let trimmed = html.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    if trimmed.to_ascii_lowercase().contains("<html") {
        if !trimmed.to_ascii_lowercase().contains("charset") {
            return trimmed.replacen("<head>", "<head><meta charset=\"utf-8\"/>", 1);
        }
        return trimmed.to_string();
    }
    format!(
        "<!DOCTYPE html><html><head><meta charset=\"utf-8\"/><title></title></head><body>{trimmed}</body></html>"
    )
}

/// Create dated dossier root + `HTML/` + `PDF/`.
/// If the same dated folder already exists, wipe HTML/ and PDF/ first so a new
/// export replaces the previous set (no leftover slice folders).
#[tauri::command]
pub async fn export_dossier_mkdir(root_dir: String) -> Result<String, String> {
    let root = root_dir.trim().to_string();
    if root.is_empty() {
        return Err("root_dir empty".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let root_path = PathBuf::from(&root);
        let html = root_path.join("HTML");
        let pdf = root_path.join("PDF");
        if html.exists() {
            fs::remove_dir_all(&html).map_err(|e| format!("replace HTML/: {e}"))?;
        }
        if pdf.exists() {
            fs::remove_dir_all(&pdf).map_err(|e| format!("replace PDF/: {e}"))?;
        }
        fs::create_dir_all(&html).map_err(|e| format!("create HTML/: {e}"))?;
        fs::create_dir_all(&pdf).map_err(|e| format!("create PDF/: {e}"))?;
        Ok(root)
    })
    .await
    .map_err(|e| format!("join: {e}"))?
}

/// Export one report: always write under `HTML/…`, optional correct PDF under `PDF/…`.
#[tauri::command]
pub async fn export_dossier_one(
    app: AppHandle,
    root_dir: String,
    file: DossierExportFile,
    make_pdf: bool,
) -> Result<DossierOneResult, String> {
    let root = PathBuf::from(root_dir.trim());
    if root_dir.trim().is_empty() {
        return Err("root_dir empty".into());
    }

    let rel = sanitize_rel(&file.relative_path)?;
    let stem = export_stem_rel(&rel);
    let html_path = root.join("HTML").join(&stem).with_extension("html");
    let pdf_path = root.join("PDF").join(&stem).with_extension("pdf");

    if let Some(parent) = html_path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("mkdir HTML: {e}"))?;
    }
    if make_pdf {
        if let Some(parent) = pdf_path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("mkdir PDF: {e}"))?;
        }
    }

    let html = ensure_html_document(&file.html);
    if html.len() < 80 {
        return Err(format!("empty HTML ({} chars)", html.len()));
    }
    fs::write(&html_path, html.as_bytes()).map_err(|e| format!("write html: {e}"))?;

    let mut pdf_ok = false;
    let mut error = None;
    let mut pdf_out = None;

    if make_pdf {
        match html_file_to_pdf(&app, &html_path, &pdf_path, &html).await {
            Ok(()) => {
                pdf_ok = true;
                pdf_out = Some(pdf_path.to_string_lossy().into_owned());
            }
            Err(wv_err) => {
                // Fallback: Chrome/Edge headless (may be less faithful).
                match find_chromium_browser() {
                    Some(b) => match html_to_pdf(&b, &html_path, &pdf_path) {
                        Ok(()) => {
                            pdf_ok = true;
                            pdf_out = Some(pdf_path.to_string_lossy().into_owned());
                            error = Some(format!("webview2 failed, used Chrome: {wv_err}"));
                        }
                        Err(e) => error = Some(format!("webview2: {wv_err}; chrome: {e}")),
                    },
                    None => error = Some(format!("webview2: {wv_err}; no Chrome/Edge")),
                }
            }
        }
    }

    Ok(DossierOneResult {
        root_path: root.to_string_lossy().into_owned(),
        html_path: html_path.to_string_lossy().into_owned(),
        pdf_path: pdf_out,
        pdf_ok,
        error,
    })
}
