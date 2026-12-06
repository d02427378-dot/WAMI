$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
npm install --global eas-cli@latest
Write-Host "Connexion à ton compte Expo." -ForegroundColor Cyan
eas login
if ($LASTEXITCODE -ne 0) { throw "Connexion Expo échouée." }
Write-Host "Création ou liaison du projet Expo EAS." -ForegroundColor Cyan
eas init
if ($LASTEXITCODE -ne 0) { throw "Initialisation EAS échouée." }
Write-Host "Vérification du projet lié." -ForegroundColor Cyan
eas project:info
if ($LASTEXITCODE -ne 0) { throw "Le projet EAS n'est pas correctement lié." }
Write-Host "EAS est configuré. Le projectId doit apparaître dans extra.eas de la configuration Expo." -ForegroundColor Green
