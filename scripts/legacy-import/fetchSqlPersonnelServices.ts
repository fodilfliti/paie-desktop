/**
 * Read office service from SQL Server personnel (service_emp).
 * Paradox CD_SERVICE is a roster bucket, not المصلحة.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { SqlPersonnelServiceRow } from '../../packages/shared/src/legacy/sqlPersonnelService.ts';

export function fetchSqlPersonnelServices(): SqlPersonnelServiceRow[] {
  const server = process.env.LEGACY_MSSQL_SERVER || 'localhost';
  const database = process.env.LEGACY_MSSQL_DATABASE || 'personnel';
  const tmp = path.join(os.tmpdir(), `ojor-svc-${Date.now()}.json`);
  const ps = `
$ErrorActionPreference = 'Stop'
$conn = New-Object System.Data.SqlClient.SqlConnection "Server=${server};Database=${database};Trusted_Connection=True;"
$conn.Open()
$cmd = $conn.CreateCommand()
$cmd.CommandText = @'
SELECT nom_emp, prenom_emp, nom_fr, prenom_fr, cnas_emp, service_emp
FROM t_personnel
'@
$reader = $cmd.ExecuteReader()
$rows = New-Object System.Collections.ArrayList
while ($reader.Read()) {
  $obj = @{}
  for ($i = 0; $i -lt $reader.FieldCount; $i++) {
    $name = $reader.GetName($i)
    if ($reader.IsDBNull($i)) { $obj[$name] = $null }
    else { $obj[$name] = [string]$reader.GetValue($i) }
  }
  [void]$rows.Add($obj)
}
$reader.Close(); $conn.Close()
$rows | ConvertTo-Json -Compress -Depth 4 | Set-Content -Path '${tmp.replace(/'/g, "''")}' -Encoding UTF8
`;
  const scriptPath = path.join(os.tmpdir(), `ojor-svc-${Date.now()}.ps1`);
  fs.writeFileSync(scriptPath, ps, 'utf8');
  try {
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
      { stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 },
    );
    if (!fs.existsSync(tmp)) return [];
    const raw = fs.readFileSync(tmp, 'utf8').replace(/^\uFEFF/, '').trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SqlPersonnelServiceRow | SqlPersonnelServiceRow[];
    return Array.isArray(parsed) ? parsed : [parsed];
  } finally {
    try {
      fs.unlinkSync(scriptPath);
    } catch {
      /* */
    }
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* */
    }
  }
}
