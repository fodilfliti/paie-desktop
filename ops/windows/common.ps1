$SyncService = "ojordesk-sync"
$DefaultRoot = "C:\Program Files\ojordesk_sync"

function Write-Step($text) {
  Write-Host ""
  Write-Host "==> $text" -ForegroundColor Cyan
}

function Assert-Admin {
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = New-Object Security.Principal.WindowsPrincipal($identity)
  if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw "Run PowerShell as Administrator (right-click > Run as administrator)."
  }
}

# Native tools (node, nssm, psql) write warnings to stderr; only the exit code decides failure.
function Invoke-Native {
  param([string]$Exe, [string[]]$Arguments = @(), [switch]$AllowFailure)
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    & $Exe @Arguments 2>&1 | ForEach-Object { Write-Host $_ }
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previous
  }
  if ($AllowFailure) { return $code }
  if ($code -ne 0) { throw "Command failed ($code): $Exe $($Arguments -join ' ')" }
}

function Write-Utf8NoBom($path, $text) {
  [IO.File]::WriteAllText($path, $text, (New-Object Text.UTF8Encoding $false))
}

function Test-ServiceExists($name) {
  return [bool](Get-Service -Name $name -ErrorAction SilentlyContinue)
}

function Get-EnvValue($path, $key) {
  if (-not (Test-Path $path)) { return $null }
  $line = Select-String -Path $path -Pattern "^\s*$key=(.*)$" | Select-Object -First 1
  if (-not $line) { return $null }
  return $line.Matches[0].Groups[1].Value.Trim()
}

function Get-SyncPort($envFile) {
  $port = Get-EnvValue $envFile "PORT"
  if ($port -match '^\d+$') { return [int]$port }
  return 8790
}

function Get-LanIp {
  return (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notmatch "^(127\.|169\.254\.)" } | Select-Object -First 1).IPAddress
}
