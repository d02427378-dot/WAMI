$ErrorActionPreference = "Stop"

Write-Host "=== WAMI - INSTALLATION WINDOWS ===" -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "Node.js est absent. Installe-le depuis https://nodejs.org/"
    exit 1
}

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Host "npm est introuvable. Reinstalle Node.js."
    exit 1
}

Write-Host "Node.js :"
node --version

Write-Host "npm :"
npm --version

if (-not (Test-Path ".\package.json")) {
    Write-Host "ERREUR : package.json introuvable. Place-toi dans le dossier du projet WAMI."
    exit 1
}

Write-Host "Installation des dependances..." -ForegroundColor Yellow
npm install

if ($LASTEXITCODE -ne 0) {
    throw "Echec de npm install."
}

Write-Host "Installation de EAS CLI..." -ForegroundColor Yellow
npm install -g eas-cli

if ($LASTEXITCODE -ne 0) {
    throw "Echec de l'installation de EAS CLI."
}

Write-Host "Installation terminee !" -ForegroundColor Green
Write-Host "Etape suivante : .\scripts\CONFIGURER-EAS-WINDOWS.ps1"
