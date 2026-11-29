# Reproducible local setup: backend virtualenv + all Python/npm dependencies.
# Run from the repository root: powershell -File scripts\setup_dev.ps1
$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot

$venv = Join-Path $repo "backend\venv"
if (-not (Test-Path $venv)) {
    python -m venv $venv
}
& (Join-Path $venv "Scripts\python.exe") -m pip install --upgrade pip
& (Join-Path $venv "Scripts\python.exe") -m pip install -r (Join-Path $repo "backend\requirements.txt")

Push-Location (Join-Path $repo "frontend")
try {
    npm install
} finally {
    Pop-Location
}

Write-Host "Setup complete. Run tests with: .\backend\venv\Scripts\python.exe -m pytest -q"
