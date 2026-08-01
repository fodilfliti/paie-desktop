/**
 * Fetch legacy tables via PowerShell SqlClient → JSON (handles Arabic/commas).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  LegacyDemissionRow,
  LegacyEnfantRow,
  LegacyPaieRow,
  LegacyPersonnelRow,
  LegacyRetraiteRow,
} from '../../packages/shared/src/legacy/index.ts';
import { dedupePaieRows, PAIE_TABLE_PRIORITY } from '../../packages/shared/src/legacy/index.ts';

function queryJson(database: string, query: string): Record<string, unknown>[] {
  const server = process.env.LEGACY_MSSQL_SERVER || 'localhost';
  const tmp = path.join(os.tmpdir(), `ojor-leg-${Date.now()}.json`);
  const ps = `
$ErrorActionPreference = 'Stop'
$conn = New-Object System.Data.SqlClient.SqlConnection "Server=${server};Database=${database};Trusted_Connection=True;"
$conn.Open()
$cmd = $conn.CreateCommand()
$cmd.CommandText = @'
${query.replace(/'/g, "''")}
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
  const scriptPath = path.join(os.tmpdir(), `ojor-leg-${Date.now()}.ps1`);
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
    const parsed = JSON.parse(raw);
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

export function fetchLegacyViaSqlcmd(opts?: {
  limitEmployees?: number;
  database?: string;
}): {
  personnel: LegacyPersonnelRow[];
  enfants: LegacyEnfantRow[];
  paie: LegacyPaieRow[];
  retraites: LegacyRetraiteRow[];
  demissions: LegacyDemissionRow[];
} {
  const database = opts?.database || process.env.LEGACY_MSSQL_DATABASE || 'personnel';
  const top = opts?.limitEmployees ? `TOP (${opts.limitEmployees}) ` : '';
  const personnel = queryJson(
    database,
    `SELECT ${top}* FROM t_personnel ORDER BY id`,
  ) as unknown as LegacyPersonnelRow[];

  const ids = personnel.map((p) => Number(p.id)).filter((n) => Number.isFinite(n));
  let enfants: LegacyEnfantRow[] = [];
  let retraites: LegacyRetraiteRow[] = [];
  let demissions: LegacyDemissionRow[] = [];
  if (ids.length) {
    enfants = queryJson(
      database,
      `SELECT * FROM t_enfant WHERE id_personnel IN (${ids.join(',')})`,
    ) as unknown as LegacyEnfantRow[];
    try {
      retraites = queryJson(
        database,
        `SELECT * FROM t_retraite WHERE id_employe IN (${ids.join(',')})`,
      ) as unknown as LegacyRetraiteRow[];
    } catch {
      retraites = [];
    }
    try {
      demissions = queryJson(
        database,
        `SELECT * FROM t_demission WHERE id_employe IN (${ids.join(',')})`,
      ) as unknown as LegacyDemissionRow[];
    } catch {
      demissions = [];
    }
  }

  const paieAll: Array<LegacyPaieRow & { _source_table?: string }> = [];
  for (const table of PAIE_TABLE_PRIORITY) {
    try {
      const q = ids.length
        ? `SELECT * FROM ${table} WHERE id_employe IN (${ids.join(',')})`
        : `SELECT * FROM ${table}`;
      const rows = queryJson(database, q) as unknown as LegacyPaieRow[];
      for (const r of rows) paieAll.push({ ...r, _source_table: table });
    } catch {
      /* missing */
    }
  }

  return {
    personnel,
    enfants,
    paie: dedupePaieRows(paieAll),
    retraites,
    demissions,
  };
}
