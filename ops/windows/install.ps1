# First-time installation of the OjorDesk sync server on a Windows PC/server. Safe to re-run.
# Usage (Administrator PowerShell):
#   cd "C:\Program Files\ojordesk_sync\app"
#   powershell -ExecutionPolicy Bypass -File .\ops\windows\install.ps1
param(
  [string]$Root = "",
  [int]$Port = 8790
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")
Assert-Admin

if (-not $Root) { $Root = $DefaultRoot }
$App = Join-Path $Root "app"
$Logs = Join-Path $Root "logs"
$EnvFile = Join-Path $App ".env.production"

if (-not (Test-Path (Join-Path $App "dist\server.mjs"))) {
  throw "Project not found in $App. Extract the zip so that $App\dist\server.mjs exists."
}

# ---------------------------------------------------------------- prerequisites
Write-Step "Checking installed software"
$NodeExe = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $NodeExe) { throw "Node.js is not installed. Install Node.js LTS, then open a NEW PowerShell window." }
$nodeMajor = [int]((& $NodeExe --version) -replace '^v(\d+).*', '$1')
if ($nodeMajor -lt 20) { throw "Node.js $(& $NodeExe --version) is too old. Install Node.js 20 or newer (LTS)." }
Write-Host "Node.js : $NodeExe ($(& $NodeExe --version))"

$Psql = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\psql.exe" -ErrorAction SilentlyContinue |
  Sort-Object { [int]($_.Directory.Parent.Name -replace '\D', '') } -Descending | Select-Object -First 1
if (-not $Psql) { throw "PostgreSQL is not installed (psql.exe not found under C:\Program Files\PostgreSQL)." }
Write-Host "psql    : $($Psql.FullName)"

$PgService = Get-Service -Name "postgresql*" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $PgService) { throw "PostgreSQL Windows service not found." }
if ($PgService.Status -ne "Running") { Start-Service $PgService.Name }
Write-Host "Postgres: service $($PgService.Name) running"

$NssmExe = Get-ChildItem (Join-Path $Root "nssm") -Recurse -Filter nssm.exe -ErrorAction SilentlyContinue |
  Where-Object { $_.FullName -match "win64" } | Select-Object -First 1
if (-not $NssmExe) { throw "nssm.exe (win64) not found. Extract the NSSM zip into $Root\nssm" }
$Nssm = $NssmExe.FullName
Write-Host "NSSM    : $Nssm"

# ---------------------------------------------------------------- folders + env
Write-Step "Creating folders"
New-Item -ItemType Directory -Force -Path $Logs | Out-Null

Write-Step "Environment file (.env.production)"
function New-RandomHex($bytesCount) {
  $bytes = New-Object byte[] $bytesCount
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  return -join ($bytes | ForEach-Object { $_.ToString("x2") })
}

if (-not (Test-Path $EnvFile)) {
  $fromDev = Join-Path $App "env\server.env"
  if (Test-Path $fromDev) {
    Copy-Item $fromDev $EnvFile
    Write-Host "Created .env.production from env\server.env (dev PC config)"
  } else {
    Copy-Item (Join-Path $App "env\server.env.example") $EnvFile
    Write-Host "Created .env.production from the example"
  }
} else {
  Write-Host ".env.production already exists - kept"
}

$text = Get-Content $EnvFile -Raw
if ($text -notmatch "(?m)^NODE_ENV=") { $text = "NODE_ENV=production`r`n" + $text }
if ($text -match "(?m)^PORT=") {
  $text = $text -replace "(?m)^PORT=.*?(\r?)$", "PORT=$Port`$1"
} else {
  $text = $text.TrimEnd() + "`r`nPORT=$Port`r`n"
}

# HMAC is baked into the desktop build - it cannot be generated here.
$hmac = [regex]::Match($text, "(?m)^OJOR_HMAC_APP_SECRET=(.*?)\r?$").Groups[1].Value.Trim()
if ($hmac.Length -lt 32 -or $hmac -match "REPLACE") {
  Write-Utf8NoBom $EnvFile $text
  throw "OJOR_HMAC_APP_SECRET in $EnvFile is missing. Copy the value of VITE_OJOR_HMAC_APP_SECRET from the desktop apps\desktop\.env.production (dev PC), then re-run install.ps1."
}

# Placeholder DB password -> random one (only this server needs to know it).
$dbUrl = [regex]::Match($text, "(?m)^DATABASE_URL=(.*?)\r?$").Groups[1].Value.Trim()
if (-not $dbUrl) { throw "DATABASE_URL missing in $EnvFile" }
$m = [regex]::Match($dbUrl, "^postgres(?:ql)?://([^:]+):([^@]+)@([^:/]+)(?::(\d+))?/(.+)$")
if (-not $m.Success) { throw "DATABASE_URL format not recognized (expected postgres://user:password@host:port/db)." }
if ($m.Groups[2].Value -match "CHANGE_ME|REPLACE") {
  $newPass = New-RandomHex 16
  $port = if ($m.Groups[4].Success) { $m.Groups[4].Value } else { "5432" }
  $dbUrl = "postgres://$($m.Groups[1].Value):$newPass@$($m.Groups[3].Value):$port/$($m.Groups[5].Value)"
  $text = $text -replace "(?m)^DATABASE_URL=.*?(\r?)$", "DATABASE_URL=$dbUrl`$1"
  $m = [regex]::Match($dbUrl, "^postgres(?:ql)?://([^:]+):([^@]+)@([^:/]+)(?::(\d+))?/(.+)$")
  Write-Host "DATABASE_URL had a placeholder password - random password generated"
}
if ($text -match "(?m)^OJOR_HIDDEN_ADMIN_PASSWORD=.*(CHANGE_ME|REPLACE)") {
  Write-Warning "OJOR_HIDDEN_ADMIN_PASSWORD is still a placeholder in $EnvFile"
}
# Get-Content drops a Notepad BOM; rewriting without it keeps the first key readable by dotenv.
Write-Utf8NoBom $EnvFile $text

$DbUser = [uri]::UnescapeDataString($m.Groups[1].Value)
$DbPass = [uri]::UnescapeDataString($m.Groups[2].Value)
$DbHost = $m.Groups[3].Value
$DbPort = if ($m.Groups[4].Success) { $m.Groups[4].Value } else { "5432" }
$DbName = $m.Groups[5].Value
$SyncPort = Get-SyncPort $EnvFile

# ---------------------------------------------------------------- database
Write-Step "Database user '$DbUser' + database '$DbName'"
$pgAdminPass = Read-Host "Password of the PostgreSQL 'postgres' user (chosen during PostgreSQL install)" -AsSecureString
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
  [Runtime.InteropServices.Marshal]::SecureStringToBSTR($pgAdminPass))
try {
  $psqlBase = @("-h", $DbHost, "-p", $DbPort, "-U", "postgres", "-v", "ON_ERROR_STOP=1")
  $sqlPass = $DbPass -replace "'", "''"
  $roleSql = @'
DO $do$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '__USER__') THEN
    CREATE ROLE "__USER__" LOGIN PASSWORD '__PASS__';
  ELSE
    ALTER ROLE "__USER__" WITH LOGIN PASSWORD '__PASS__';
  END IF;
END
$do$;
'@
  $roleSql = $roleSql.Replace("__USER__", $DbUser).Replace("__PASS__", $sqlPass)
  $sqlFile = Join-Path $env:TEMP "ojordesk_sync_role.sql"
  Write-Utf8NoBom $sqlFile $roleSql
  Invoke-Native $Psql.FullName ($psqlBase + @("-d", "postgres", "-f", $sqlFile))
  Remove-Item $sqlFile -Force

  $exists = & $Psql.FullName @($psqlBase + @("-d", "postgres", "-tAc", "SELECT 1 FROM pg_database WHERE datname = '$DbName'"))
  if ($LASTEXITCODE -ne 0) { throw "Cannot connect to PostgreSQL as 'postgres' (wrong password?)." }
  if ("$exists".Trim() -ne "1") {
    $dbSql = "CREATE DATABASE `"$DbName`" OWNER `"$DbUser`" TEMPLATE template0 ENCODING 'UTF8';"
    Write-Utf8NoBom $sqlFile $dbSql
    Invoke-Native $Psql.FullName ($psqlBase + @("-d", "postgres", "-f", $sqlFile))
    Remove-Item $sqlFile -Force
    Write-Host "Database $DbName created"
  } else {
    Write-Host "Database $DbName already exists - kept"
  }
} finally {
  Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}

# ---------------------------------------------------------------- migrate
& (Join-Path $PSScriptRoot "deploy.ps1") -Root $Root -NoRestart

# ---------------------------------------------------------------- service
Write-Step "Windows service: $SyncService (auto-start, restart on crash)"
if (Test-ServiceExists $SyncService) {
  Invoke-Native $Nssm @("stop", $SyncService) -AllowFailure | Out-Null
} else {
  Invoke-Native $Nssm @("install", $SyncService, $NodeExe)
}
Invoke-Native $Nssm @("set", $SyncService, "Application", $NodeExe)
Invoke-Native $Nssm @("set", $SyncService, "AppParameters", "dist\server.mjs")
Invoke-Native $Nssm @("set", $SyncService, "AppDirectory", $App)
Invoke-Native $Nssm @("set", $SyncService, "DisplayName", "OjorDesk - Sync server")
Invoke-Native $Nssm @("set", $SyncService, "Start", "SERVICE_AUTO_START")
Invoke-Native $Nssm @("set", $SyncService, "AppExit", "Default", "Restart")
Invoke-Native $Nssm @("set", $SyncService, "AppRestartDelay", "5000")
Invoke-Native $Nssm @("set", $SyncService, "AppEnvironmentExtra", "NODE_ENV=production")
Invoke-Native $Nssm @("set", $SyncService, "DependOnService", $PgService.Name)
Invoke-Native $Nssm @("set", $SyncService, "AppStdout", (Join-Path $Logs "sync-out.log"))
Invoke-Native $Nssm @("set", $SyncService, "AppStderr", (Join-Path $Logs "sync-err.log"))
Invoke-Native $Nssm @("set", $SyncService, "AppRotateFiles", "1")
Invoke-Native $Nssm @("set", $SyncService, "AppRotateOnline", "1")
Invoke-Native $Nssm @("set", $SyncService, "AppRotateBytes", "10485760")
# NSSM restarts node; Windows recovery restarts NSSM itself if it ever dies.
Invoke-Native "sc.exe" @("failure", $SyncService, "reset=", "86400", "actions=", "restart/5000/restart/10000/restart/30000")
Invoke-Native "sc.exe" @("failureflag", $SyncService, "1")

$busy = Get-NetTCPConnection -LocalPort $SyncPort -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($busy) {
  $owner = Get-Process -Id $busy.OwningProcess -ErrorAction SilentlyContinue
  Write-Warning "Port $SyncPort is used by '$($owner.ProcessName)' (PID $($busy.OwningProcess)). Stop it or the service will not start."
}

Write-Step "Firewall: allow TCP $SyncPort (desktop clients on the LAN)"
$ruleName = "OjorDesk Sync $SyncPort"
if (-not (Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP -LocalPort $SyncPort -Action Allow -Profile Any | Out-Null
}

Write-Step "Starting service"
Start-Service $SyncService

Write-Step "Health check"
$ok = $false
for ($i = 0; $i -lt 30 -and -not $ok; $i++) {
  try { $ok = (Invoke-RestMethod -Uri "http://127.0.0.1:$SyncPort/health" -TimeoutSec 3).ok } catch { Start-Sleep -Seconds 1 }
}
if (-not $ok) { throw "Sync server did not answer on /health. Check $Logs\sync-err.log" }
Write-Host "Sync OK : http://127.0.0.1:$SyncPort/health"

$ip = Get-LanIp
$inst = Get-EnvValue $EnvFile "OJOR_ALLOWED_INSTITUTION_IDS"
Write-Host ""
Write-Host "Installation finished." -ForegroundColor Green
Write-Host "Desktop clients: deploy mode lan_hub, sync URL  http://${ip}:$SyncPort"
Write-Host "Institution id(s) accepted: $inst  (must match desktop VITE_OJOR_INSTITUTION_ID)"
