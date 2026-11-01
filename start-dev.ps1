# PowerShell Development Runner for Community Emergency Response Platform
$ErrorActionPreference = "Continue"

Write-Host "[DEV RUNNER] Initializing Community Emergency Response Platform on Windows..." -ForegroundColor Cyan

# Find Python executable (prefer venv if available, else system python)
$pythonCmd = "python"
if (Test-Path "c:\infosys_springboard\emergency-sos-platform\backend\venv\Scripts\python.exe") {
    $pythonCmd = "c:\infosys_springboard\emergency-sos-platform\backend\venv\Scripts\python.exe"
}

Write-Host "[DEV RUNNER] Running migrations with $pythonCmd..." -ForegroundColor Yellow
& $pythonCmd backend/manage.py migrate --no-input

Write-Host "[DEV RUNNER] Starting Django backend on 127.0.0.1:8001..." -ForegroundColor Yellow
$djangoJob = Start-Process -FilePath $pythonCmd -ArgumentList "backend/manage.py runserver 127.0.0.1:8001 --noreload" -PassThru -NoNewWindow

try {
    Write-Host "[DEV RUNNER] Starting Vite frontend server on http://localhost:5173..." -ForegroundColor Green
    npx vite --port=5173 --host=127.0.0.1
}
finally {
    if ($djangoJob -and !$djangoJob.HasExited) {
        Write-Host "`n[DEV RUNNER] Stopping Django backend..." -ForegroundColor Yellow
        Stop-Process -Id $djangoJob.Id -Force -ErrorAction SilentlyContinue
    }
}
