$ErrorActionPreference = "Stop"

Write-Host "WAMI - IPHONE REGISTRATION" -ForegroundColor Cyan

$eas = Join-Path (npm prefix -g) "eas.cmd"

if (-not (Test-Path $eas)) {
    throw "EAS CLI not found. Check the global npm installation."
}

& $eas device:create
