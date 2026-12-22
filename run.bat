@echo off
rem Starts the game in Docker. The Wi-Fi address goes into the QR code for phones.
cd /d "%~dp0"
docker info >nul 2>&1
if errorlevel 1 (
  echo Install and start Docker Desktop, then run this file again.
  pause
  exit /b 1
)
for /f "usebackq delims=" %%i in (`powershell -NoProfile -Command "(Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } | Select-Object -First 1).IPv4Address[0].IPAddress"`) do set "PUBLIC_URL=http://%%i:8080"
echo Everyone in this Wi-Fi network can open the game while this window is open. Stop: Ctrl+C
start "" /min powershell -NoProfile -Command "foreach ($i in 1..600) { try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://localhost:8080/ | Out-Null; Start-Process http://localhost:8080/; break } catch { Start-Sleep 1 } }"
docker compose up --build
pause
