# Health overview of the OjorDesk sync server. Add -Restart (as Administrator) to restart it.
# Usage:
#   powershell -ExecutionPolicy Bypass -File .\ops\windows\status.ps1
#   powershell -ExecutionPolicy Bypass -File .\ops\windows\status.ps1 -Restart
param(
  [string]$Root = "",
  [switch]$Restart
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")
if (-not $Root) { $Root = $DefaultRoot }
$Logs = Join-Path $Root "logs"
$EnvFile = Join-Path $Root "app\.env.production"
$port = Get-SyncPort $EnvFile

$pg = Get-Service -Name "postgresql*" -ErrorAction SilentlyContinue | Select-Object -First 1

if ($Restart) {
  Assert-Admin
  Write-Step "Restarting"
  if ($pg -and $pg.Status -ne "Running") { Start-Service $pg.Name }
  Restart-Service $SyncService
  Start-Sleep -Seconds 3
}

Write-Step "Services (should all be Running)"
$services = @($pg, (Get-Service $SyncService -ErrorAction SilentlyContinue)) | Where-Object { $_ }
foreach ($s in $services) {
  $color = if ($s.Status -eq "Running") { "Green" } else { "Red" }
  Write-Host ("{0,-22} {1,-10} start: {2}" -f $s.Name, $s.Status, $s.StartType) -ForegroundColor $color
}

Write-Step "Health check"
try {
  $h = Invoke-RestMethod -Uri "http://127.0.0.1:$port/health" -TimeoutSec 5
  Write-Host "Sync OK   (http://127.0.0.1:$port/health -> ok=$($h.ok))" -ForegroundColor Green
} catch {
  Write-Host "Sync DOWN ($($_.Exception.Message))" -ForegroundColor Red
}

Write-Step "Disk space"
$disk = Get-PSDrive -Name C
$freeGb = [math]::Round($disk.Free / 1GB, 1)
$color = if ($freeGb -lt 5) { "Red" } else { "Green" }
Write-Host "C: free $freeGb GB" -ForegroundColor $color

Write-Step "Recent log lines"
foreach ($name in @("sync-err.log", "sync-out.log")) {
  $file = Join-Path $Logs $name
  if ((Test-Path $file) -and (Get-Item $file).Length -gt 0) {
    Write-Host "$name (last 5 lines):" -ForegroundColor Yellow
    Get-Content $file -Tail 5 | ForEach-Object { Write-Host "  $_" }
  }
}

$app = Join-Path $Root "app\VERSION.txt"
if (Test-Path $app) { Write-Host ""; Get-Content $app | Select-Object -First 2 | Write-Host }
Write-Host ""
Write-Host "Desktop clients sync URL: http://$(Get-LanIp):$port"
