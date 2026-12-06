$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
if (-not (Get-Command eas -ErrorAction SilentlyContinue)) { npm install --global eas-cli }
if (-not (Test-Path "node_modules")) { npm install }
Write-Host "WAMI FINAL — build iOS interne" -ForegroundColor Cyan
Write-Host "Vérification des dépendances..."
npx expo install --check
if ($LASTEXITCODE -ne 0) { throw "Dépendances Expo incohérentes. Relance INSTALLER-WINDOWS.ps1." }
Write-Host "Connexion EAS si nécessaire..."
eas whoami
if ($LASTEXITCODE -ne 0) { eas login }
Write-Host "Vérifie que l'iPhone est déjà enregistré (eas device:list)."
eas device:list
Write-Host "Lancement du build iOS ad hoc dans le cloud. Cela requiert un compte Apple Developer payant."
eas build --platform ios --profile preview
if ($LASTEXITCODE -ne 0) { throw "Le build iOS a échoué. Consulte les logs du build EAS." }
Write-Host "Build terminé. Ouvre le lien de build EAS sur ton iPhone pour installer WAMI." -ForegroundColor Green
