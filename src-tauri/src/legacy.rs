//! Legacy SQL Server fetch via PowerShell SqlClient (SQL Server 2008 + Windows auth).
//! Returns JSON bundles for the frontend mapper to apply into SQLite.

use serde::{Deserialize, Serialize};
use std::fs;
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Deserialize)]
pub struct LegacyFetchArgs {
    pub server: Option<String>,
    pub database: Option<String>,
    /// Optional TOP N workers (employees). None = all.
    pub limit_employees: Option<u32>,
}

#[derive(Debug, Serialize)]
pub struct LegacyFetchResult {
    pub personnel_json: String,
    pub enfants_json: String,
    pub paie_json: String,
    pub retraites_json: String,
    pub demissions_json: String,
}

fn ps_query(server: &str, database: &str, query: &str) -> Result<String, String> {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_millis();
    let tmp = std::env::temp_dir().join(format!("ojor-leg-{stamp}.json"));
    let script = std::env::temp_dir().join(format!("ojor-leg-{stamp}.ps1"));
    let tmp_str = tmp.to_string_lossy().replace('\'', "''");
    let q_escaped = query.replace('\'', "''");
    let ps = format!(
        r#"
$ErrorActionPreference = 'Stop'
$conn = New-Object System.Data.SqlClient.SqlConnection "Server={server};Database={database};Trusted_Connection=True;"
$conn.Open()
$cmd = $conn.CreateCommand()
$cmd.CommandText = @'
{q_escaped}
'@
$reader = $cmd.ExecuteReader()
$rows = New-Object System.Collections.ArrayList
while ($reader.Read()) {{
  $obj = @{{}}
  for ($i = 0; $i -lt $reader.FieldCount; $i++) {{
    $name = $reader.GetName($i)
    if ($reader.IsDBNull($i)) {{ $obj[$name] = $null }}
    else {{ $obj[$name] = [string]$reader.GetValue($i) }}
  }}
  [void]$rows.Add($obj)
}}
$reader.Close(); $conn.Close()
if ($rows.Count -eq 0) {{ '[]' | Set-Content -Path '{tmp_str}' -Encoding UTF8 }}
else {{ $rows | ConvertTo-Json -Compress -Depth 6 | Set-Content -Path '{tmp_str}' -Encoding UTF8 }}
"#
    );
    fs::write(&script, ps).map_err(|e| e.to_string())?;
    let out = Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            script.to_str().unwrap_or(""),
        ])
        .output()
        .map_err(|e| format!("powershell failed: {e}"))?;
    let _ = fs::remove_file(&script);
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr);
        let _ = fs::remove_file(&tmp);
        return Err(format!("sql fetch failed: {err}"));
    }
    let raw = fs::read_to_string(&tmp).unwrap_or_else(|_| "[]".into());
    let _ = fs::remove_file(&tmp);
    let trimmed = raw.trim_start_matches('\u{feff}').trim();
    if trimmed.is_empty() {
        Ok("[]".into())
    } else {
        Ok(trimmed.to_string())
    }
}

fn optional_in_query(
    server: &str,
    database: &str,
    ids: &[String],
    table: &str,
    id_col: &str,
) -> String {
    if ids.is_empty() {
        return "[]".into();
    }
    let q = format!(
        "SELECT * FROM {table} WHERE {id_col} IN ({})",
        ids.join(",")
    );
    ps_query(server, database, &q).unwrap_or_else(|_| "[]".into())
}

#[tauri::command]
pub fn legacy_fetch_bundle(args: LegacyFetchArgs) -> Result<LegacyFetchResult, String> {
    let server = args
        .server
        .unwrap_or_else(|| "localhost".into());
    let database = args
        .database
        .unwrap_or_else(|| "personnel".into());
    let top = match args.limit_employees {
        Some(n) if n > 0 => format!("TOP ({n}) "),
        _ => String::new(),
    };
    let personnel_json = ps_query(
        &server,
        &database,
        &format!("SELECT {top}* FROM t_personnel ORDER BY id"),
    )?;
    // Parse ids for dependent/payslip filters
    let personnel: Vec<serde_json::Value> =
        serde_json::from_str(&personnel_json).unwrap_or_default();
    let ids: Vec<String> = personnel
        .iter()
        .filter_map(|r| r.get("id").map(|v| v.to_string().replace('"', "")))
        .filter(|s| !s.is_empty() && s != "null")
        .collect();

    let enfants_json = if ids.is_empty() {
        "[]".into()
    } else {
        ps_query(
            &server,
            &database,
            &format!(
                "SELECT * FROM t_enfant WHERE id_personnel IN ({})",
                ids.join(",")
            ),
        )?
    };

    let retraites_json = optional_in_query(&server, &database, &ids, "t_retraite", "id_employe");
    let demissions_json = optional_in_query(&server, &database, &ids, "t_demission", "id_employe");

    let mut paie_all: Vec<serde_json::Value> = Vec::new();
    for table in ["t_paie_2023", "t_paie_2022", "t_paie"] {
        let q = if ids.is_empty() {
            format!("SELECT * FROM {table}")
        } else {
            format!(
                "SELECT * FROM {table} WHERE id_employe IN ({})",
                ids.join(",")
            )
        };
        if let Ok(raw) = ps_query(&server, &database, &q) {
            if let Ok(rows) = serde_json::from_str::<Vec<serde_json::Value>>(&raw) {
                for mut row in rows {
                    if let Some(obj) = row.as_object_mut() {
                        obj.insert(
                            "_source_table".into(),
                            serde_json::Value::String(table.into()),
                        );
                    }
                    paie_all.push(row);
                }
            }
        }
    }
    let paie_json = serde_json::to_string(&paie_all).unwrap_or_else(|_| "[]".into());

    Ok(LegacyFetchResult {
        personnel_json,
        enfants_json,
        paie_json,
        retraites_json,
        demissions_json,
    })
}
