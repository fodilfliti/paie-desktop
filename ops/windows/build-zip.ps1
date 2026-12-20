# DEV PC: bundle the sync server and pack it into release\ojordesk_sync_deploy.zip (copy by USB to the server).
# Usage (from paie-desktop\):
#   npm run server:zip
#   powershell -ExecutionPolicy Bypass -File .\ops\windows\build-zip.ps1 [-NoEnv]
#
# -NoEnv : do not put apps\server\.env.production (HMAC / DB password) inside the zip.
param(
  [switch]$NoEnv
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "common.ps1")

$Repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$Server = Join-Path $Repo "apps\server"
$Release = Join-Path $Repo "release"
$Stage = Join-Path $Release "ojordesk_sync_deploy"
$App = Join-Path $Stage "app"
$Zip = Join-Path $Release "ojordesk_sync_deploy.zip"

Write-Step "Bundling apps\server (esbuild)"
Push-Location $Repo
try { Invoke-Native "npm.cmd" @("run", "build", "-w", "@paie/server") } finally { Pop-Location }

Write-Step "Staging $Stage"
Remove-Item $Stage -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path (Join-Path $App "dist"), (Join-Path $App "db"), (Join-Path $App "env"), (Join-Path $App "ops\windows") | Out-Null

Copy-Item (Join-Path $Server "dist\*.mjs") (Join-Path $App "dist")
Copy-Item (Join-Path $Server "db\*.sql") (Join-Path $App "db")
Copy-Item (Join-Path $Server ".env.production.example") (Join-Path $App "env\server.env.example")
foreach ($f in @("common.ps1", "install.ps1", "deploy.ps1", "status.ps1")) {
  Copy-Item (Join-Path $PSScriptRoot $f) (Join-Path $App "ops\windows")
}
Copy-Item (Join-Path $PSScriptRoot "WHAT_TO_DO.md") $App

$ProdEnv = Join-Path $Server ".env.production"
if (-not $NoEnv -and (Test-Path $ProdEnv)) {
  # Shipped as env\server.env so extracting an update never overwrites the server's live .env.production.
  Copy-Item $ProdEnv (Join-Path $App "env\server.env")
  Write-Host "Included apps\server\.env.production as env\server.env (contains secrets - keep the zip private)" -ForegroundColor Yellow
} elseif (-not $NoEnv) {
  Write-Warning "apps\server\.env.production not found. Run: npm run ojor -- env init-prod (or fill .env.production by hand on the server)."
}

$commit = ""
try { $commit = (& git -C $Repo rev-parse --short HEAD 2>$null) } catch {}
$version = (Get-Content (Join-Path $Repo "package.json") -Raw | ConvertFrom-Json).version
Write-Utf8NoBom (Join-Path $App "VERSION.txt") "OjorDesk sync server $version $commit`r`nBuilt $(Get-Date -Format 'yyyy-MM-dd HH:mm')`r`nNode on dev PC: $(& node --version)`r`n"

Write-Step "Zipping"
Remove-Item $Zip -Force -ErrorAction SilentlyContinue
Compress-Archive -Path $App -DestinationPath $Zip
$sizeMb = [math]::Round((Get-Item $Zip).Length / 1MB, 1)

Write-Host ""
Write-Host "Ready: $Zip ($sizeMb MB)" -ForegroundColor Green
Write-Host "Copy it to the server, then follow app\WHAT_TO_DO.md"
