//! Printer listing + legacy Chrome HTML→PDF helpers.
//!
//! **Dev / batch silent print** now goes through WebView2
//! (`webview_print::webview2_silent_print_html`) — do not call the Chrome
//! `silent_print_one_sync` path (opens PDF / fails to print).
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

use crate::dossier_export::{ensure_html_document_pub, find_print_browser_pub, html_to_pdf_pub};
use tauri::AppHandle;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SilentPrintResult {
    pub ok: bool,
    pub job_label: String,
    pub error: Option<String>,
}

fn temp_print_dir() -> Result<PathBuf, String> {
    let base = std::env::temp_dir().join("ojordesk-silent-print");
    fs::create_dir_all(&base).map_err(|e| format!("mkdir temp: {e}"))?;
    Ok(base)
}

fn unique_stem() -> String {
    let ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    format!("job-{ms}-{}", std::process::id())
}

fn ps_quote(s: &str) -> String {
    s.replace('\'', "''")
}

/// List installed printer names (Windows PowerShell Get-Printer).
#[tauri::command]
pub async fn list_system_printers() -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            let output = Command::new("powershell")
                .args([
                    "-NoProfile",
                    "-ExecutionPolicy",
                    "Bypass",
                    "-Command",
                    "Get-Printer | Select-Object -ExpandProperty Name",
                ])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
                .map_err(|e| format!("powershell: {e}"))?;
            if !output.status.success() {
                let err = String::from_utf8_lossy(&output.stderr);
                return Err(format!("Get-Printer failed: {err}"));
            }
            let text = String::from_utf8_lossy(&output.stdout);
            let mut names: Vec<String> = text
                .lines()
                .map(|l| l.trim().to_string())
                .filter(|l| !l.is_empty())
                .collect();
            names.sort();
            names.dedup();
            Ok(names)
        }
        #[cfg(not(windows))]
        {
            Err("list_system_printers is Windows-only".into())
        }
    })
    .await
    .map_err(|e| format!("join: {e}"))?
}

fn run_ps(script: &str) -> Result<String, String> {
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

fn print_pdf_windows(pdf: &Path, printer: Option<&str>) -> Result<(), String> {
    let pdf_s = ps_quote(&pdf.to_string_lossy());
    let script = if let Some(name) = printer.filter(|s| !s.trim().is_empty()) {
        let p = ps_quote(name.trim());
        format!(
            r#"
$ErrorActionPreference = 'Stop'
$path = '{pdf_s}'
$printer = '{p}'
if (-not (Test-Path -LiteralPath $path)) {{ throw "PDF missing: $path" }}
# Prefer PrintTo (named printer). Fall back to setting default + Print.
$ok = $false
try {{
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $path
  $psi.UseShellExecute = $true
  $psi.Verb = 'PrintTo'
  $psi.Arguments = '"' + $printer + '"'
  $psi.CreateNoWindow = $true
  $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
  $proc = [System.Diagnostics.Process]::Start($psi)
  if ($null -eq $proc) {{ throw 'PrintTo start failed' }}
  if (-not $proc.WaitForExit(120000)) {{
    try {{ $proc.Kill() }} catch {{}}
    throw 'PrintTo timeout'
  }}
  $ok = $true
}} catch {{
  $prev = (Get-CimInstance Win32_Printer | Where-Object {{ $_.Default }} | Select-Object -First 1 -ExpandProperty Name)
  $pr = Get-CimInstance Win32_Printer | Where-Object {{ $_.Name -eq $printer }} | Select-Object -First 1
  if (-not $pr) {{ throw "Printer not found: $printer / $($_.Exception.Message)" }}
  Invoke-CimMethod -InputObject $pr -MethodName SetDefaultPrinter | Out-Null
  Start-Sleep -Milliseconds 400
  try {{
    $psi2 = New-Object System.Diagnostics.ProcessStartInfo
    $psi2.FileName = $path
    $psi2.UseShellExecute = $true
    $psi2.Verb = 'Print'
    $psi2.CreateNoWindow = $true
    $psi2.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
    $proc2 = [System.Diagnostics.Process]::Start($psi2)
    if ($null -eq $proc2) {{ throw 'Print start failed' }}
    if (-not $proc2.WaitForExit(120000)) {{
      try {{ $proc2.Kill() }} catch {{}}
      throw 'Print timeout'
    }}
    $ok = $true
  }} finally {{
    if ($prev) {{
      $old = Get-CimInstance Win32_Printer | Where-Object {{ $_.Name -eq $prev }} | Select-Object -First 1
      if ($old) {{ Invoke-CimMethod -InputObject $old -MethodName SetDefaultPrinter | Out-Null }}
    }}
  }}
}}
if (-not $ok) {{ throw 'print failed' }}
"#
        )
    } else {
        format!(
            r#"
$ErrorActionPreference = 'Stop'
$path = '{pdf_s}'
if (-not (Test-Path -LiteralPath $path)) {{ throw "PDF missing: $path" }}
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = $path
$psi.UseShellExecute = $true
$psi.Verb = 'Print'
$psi.CreateNoWindow = $true
$psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
$proc = [System.Diagnostics.Process]::Start($psi)
if ($null -eq $proc) {{ throw 'Print start failed' }}
if (-not $proc.WaitForExit(120000)) {{
  try {{ $proc.Kill() }} catch {{}}
  throw 'Print timeout'
}}
"#
        )
    };
    run_ps(&script)?;
    Ok(())
}

/// Write HTML → temp PDF via Chrome/Edge `--print-to-pdf --no-pdf-header-footer`.
/// Returns `(html_path, pdf_path)`. Caller must delete both when done.
fn html_to_temp_pdf(html: &str) -> Result<(PathBuf, PathBuf), String> {
    let browser = find_print_browser_pub().ok_or_else(|| "Chrome/Edge not found".to_string())?;
    let dir = temp_print_dir()?;
    let stem = unique_stem();
    let html_path = dir.join(format!("{stem}.html"));
    let pdf_path = dir.join(format!("{stem}.pdf"));
    let body = ensure_html_document_pub(html);
    if body.len() < 80 {
        return Err("empty HTML".into());
    }
    fs::write(&html_path, body.as_bytes()).map_err(|e| format!("write html: {e}"))?;
    if let Err(e) = html_to_pdf_pub(&browser, &html_path, &pdf_path) {
        let _ = fs::remove_file(&html_path);
        return Err(format!("pdf ({}): {e}", browser.display()));
    }
    Ok((html_path, pdf_path))
}

fn open_pdf_windows(pdf: &Path) -> Result<(), String> {
    let pdf_s = ps_quote(&pdf.to_string_lossy());
    let script = format!(
        r#"
$ErrorActionPreference = 'Stop'
$path = '{pdf_s}'
if (-not (Test-Path -LiteralPath $path)) {{ throw "PDF missing: $path" }}
Start-Process -FilePath $path
"#
    );
    run_ps(&script)?;
    Ok(())
}

/// DEPRECATED — Chrome PDF → PrintTo (opens viewer / fails). Kept only as reference;
/// `silent_print_html` now uses WebView2. Ask before deleting the Chrome helpers.
#[allow(dead_code)]
fn silent_print_one_sync(
    html: String,
    printer: Option<String>,
    job_label: String,
) -> SilentPrintResult {
    let label = if job_label.trim().is_empty() {
        "job".into()
    } else {
        job_label
    };
    let (html_path, pdf_path) = match html_to_temp_pdf(&html) {
        Ok(p) => p,
        Err(e) => {
            return SilentPrintResult {
                ok: false,
                job_label: label,
                error: Some(e),
            };
        }
    };

    // Primary: headless PDF (Chrome) — verified by file size — then PrintTo.
    // No visible browser window; no false "success" from a silent kiosk open.
    let print_res = print_pdf_windows(&pdf_path, printer.as_deref());
    let _ = fs::remove_file(&html_path);
    let _ = fs::remove_file(&pdf_path);
    match print_res {
        Ok(()) => SilentPrintResult {
            ok: true,
            job_label: label,
            error: None,
        },
        Err(e) => SilentPrintResult {
            ok: false,
            job_label: label,
            error: Some(format!("send to printer: {e}")),
        },
    }
}

/// Interactive Print from preview: HTML→PDF (engine headers/footers OFF), then
/// system Print verb (dialog). Falls back to opening the PDF in the default viewer.
fn interactive_print_one_sync(html: String, job_label: String) -> SilentPrintResult {
    let label = if job_label.trim().is_empty() {
        "job".into()
    } else {
        job_label
    };
    let (html_path, pdf_path) = match html_to_temp_pdf(&html) {
        Ok(p) => p,
        Err(e) => {
            return SilentPrintResult {
                ok: false,
                job_label: label,
                error: Some(e),
            };
        }
    };
    let _ = fs::remove_file(&html_path);

    // Prefer Print verb (print dialog). If the handler cannot Print, open the PDF
    // so the user can print from a viewer — still no localhost/#print chrome.
    match print_pdf_windows(&pdf_path, None) {
        Ok(()) => {
            let _ = fs::remove_file(&pdf_path);
            SilentPrintResult {
                ok: true,
                job_label: label,
                error: None,
            }
        }
        Err(print_err) => match open_pdf_windows(&pdf_path) {
            Ok(()) => {
                // Keep PDF on disk while the viewer holds it; temp dir is cleaned by OS.
                SilentPrintResult {
                    ok: true,
                    job_label: label,
                    error: Some(format!("opened PDF after print verb failed: {print_err}")),
                }
            }
            Err(open_err) => {
                let _ = fs::remove_file(&pdf_path);
                SilentPrintResult {
                    ok: false,
                    job_label: label,
                    error: Some(format!("print: {print_err}; open: {open_err}")),
                }
            }
        },
    }
}

/// Print one HTML report to a Windows printer via WebView2 silent Print
/// (A4 portrait/landscape from report CSS; named printer; no Chrome).
#[tauri::command]
pub async fn silent_print_html(
    app: AppHandle,
    html: String,
    printer: Option<String>,
    job_label: String,
    copies: Option<i32>,
) -> Result<SilentPrintResult, String> {
    crate::webview_print::webview2_silent_print_html(app, html, job_label, printer, copies).await
}

/// Interactive preview Print / Ctrl+P: HTML→PDF with `--no-pdf-header-footer`, then
/// system print dialog (no Chromium URL chrome). Shared path for all rapports.
#[tauri::command]
pub async fn interactive_print_html(
    html: String,
    job_label: String,
) -> Result<SilentPrintResult, String> {
    tauri::async_runtime::spawn_blocking(move || interactive_print_one_sync(html, job_label))
        .await
        .map_err(|e| format!("join: {e}"))
}
