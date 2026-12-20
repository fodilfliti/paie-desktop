# Run migrations + restart. Used by install.ps1 (first time) and alone after every update.
# Usage (Administrator PowerShell, from the app folder):
#   powershell -ExecutionPolicy Bypass -File .\ops\windows\deploy.ps1
param(
  [string]$Root = "",
  [switch]$NoRestart
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")

$App = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$EnvFile = Join-Path $App ".env.production"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js is not installed (node not found)." }
if (-not (Test-Path (Join-Path $App "dist\server.mjs"))) { throw "dist\server.mjs is missing - extract the full zip into $App." }
if (-not (Test-Path $EnvFile)) { throw ".env.production is missing. Run install.ps1 first." }

$hasService = Test-ServiceExists $SyncService
if ($hasService -and -not $NoRestart) {
  Write-Step "Stopping $SyncService"
  Stop-Service $SyncService -ErrorAction SilentlyContinue
}

Write-Step "Database migrations"
Push-Location $App
$previousNodeEnv = $env:NODE_ENV
$env:NODE_ENV = "production"
try {
  Invoke-Native "node" @("dist\migrate.mjs")
} finally {
  $env:NODE_ENV = $previousNodeEnv
  Pop-Location
}

if ($hasService -and -not $NoRestart) {
  Write-Step "Starting $SyncService"
  Start-Service $SyncService
  $port = Get-SyncPort $EnvFile
  $ok = $false
  for ($i = 0; $i -lt 20 -and -not $ok; $i++) {
    try { $ok = (Invoke-RestMethod -Uri "http://127.0.0.1:$port/health" -TimeoutSec 3).ok } catch { Start-Sleep -Seconds 1 }
  }
  if (-not $ok) { throw "Sync server did not answer on /health after restart. Check the logs folder (sync-err.log)." }
  Write-Host "Sync OK : http://127.0.0.1:$port/health"
}

if (Test-Path (Join-Path $App "VERSION.txt")) { Get-Content (Join-Path $App "VERSION.txt") | Select-Object -First 1 | Write-Host }
Write-Host ""
Write-Host "Deploy finished." -ForegroundColor Green
