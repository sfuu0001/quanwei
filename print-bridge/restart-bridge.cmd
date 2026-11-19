@echo off
rem ASCII-only (no Chinese chars) - safe under any codepage.
rem Restart the local print bridge so new bridge.js code (v1.1.0 + RAW) is loaded.
rem Old bridge may run with higher privileges -> this script auto-elevates itself.
cd /d "%~dp0"
title Urban Radar PrintBridge Restart

rem ---- auto-elevate: killing an elevated node.exe needs admin ----
net session >nul 2>&1
if errorlevel 1 (
  echo [0/3] Administrator rights required - a UAC prompt will appear. Please click Yes.
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

echo ============================================================
echo   Urban Radar PrintBridge - Restart (admin)
echo   1) stop old bridge on port 17778
echo   2) start new bridge
echo   3) self-check version + capabilities
echo ============================================================
echo.

echo [1/3] stopping old bridge ...
set FOUND=0
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":17778" ^| findstr "LISTENING"') do (
  set FOUND=1
  echo   kill PID %%p
  taskkill /F /PID %%p
)
if "%FOUND%"=="0" echo   no old bridge found (port already free)

timeout /t 1 /nobreak >nul

netstat -ano | findstr ":17778" | findstr "LISTENING" >nul
if not errorlevel 1 (
  echo.
  echo [FAIL] port 17778 is STILL occupied - the old bridge could not be killed.
  echo        Try: Task Manager ^> Details ^> end all node.exe, then run start-bridge.cmd
  echo.
  pause
  exit /b 1
)

echo [2/3] starting new bridge ...
start "Urban Radar PrintBridge" cmd /k call start-bridge.cmd

timeout /t 3 /nobreak >nul

echo [3/3] self-check ...
powershell -NoProfile -Command "try { $r = Invoke-RestMethod -Uri 'http://127.0.0.1:17778/api/status' -TimeoutSec 6; Write-Host ('    version = ' + $r.version); Write-Host ('    capabilities = ' + (($r.capabilities) -join ', ')); if (($r.capabilities) -contains 'image-raw') { Write-Host '    RESULT: OK - RAW channel available' } else { Write-Host '    RESULT: RAW NOT available (old code still running?)' } } catch { Write-Host '    RESULT: bridge not reachable - check the new window for errors' }"

echo.
pause
