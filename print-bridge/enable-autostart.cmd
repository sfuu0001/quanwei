@echo off
rem ============================================================================
rem  Install / repair autostart for the local print bridge.
rem  What it does:
rem    1) creates a Startup-folder SHORTCUT -> start-bridge.cmd
rem       (shortcut, not a copy: future edits to the launcher apply automatically)
rem    2) if run as administrator, also (re)creates the ONLOGON scheduled task
rem  ASCII-only.
rem ============================================================================
cd /d "%~dp0"
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "LNK=%STARTUP%\UrbanRadar PrintBridge.lnk"

echo ============================================================
echo   Urban Radar PrintBridge - install autostart
echo   bridge dir : %~dp0
echo   startup dir: %STARTUP%
echo ============================================================
echo.

echo [1/2] creating startup shortcut ...
powershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut('%LNK%'); $sc.TargetPath = '%~dp0start-bridge.cmd'; $sc.WorkingDirectory = '%~dp0'; $sc.WindowStyle = 7; $sc.Description = 'Urban Radar local print bridge (auto reload on code change)'; $sc.Save(); if (Test-Path '%LNK%') { Write-Host '    OK  -> ' '%LNK%' } else { Write-Host '    FAILED to create shortcut' }"

echo.
echo [2/2] scheduled task (optional, needs admin) ...
net session >nul 2>&1
if errorlevel 1 (
  echo    skipped - not elevated. The startup shortcut above is enough.
  echo    Run this file as administrator only if you deliberately want the ONLOGON task too.
) else (
  schtasks /create /tn "UrbanRadarPrintBridge" /tr "\"%~dp0start-bridge-task.cmd\"" /sc onlogon /f
  if errorlevel 1 (
    echo    task creation FAILED - keep using the startup shortcut.
  ) else (
    echo    OK - ONLOGON task "UrbanRadarPrintBridge" created.
    echo    NOTE: do not keep BOTH the task and the shortcut if you dislike two windows at logon.
  )
)

echo.
echo Done. Next logon will start: start-bridge.cmd (supervisor)
echo   - keeps bridge.js running, auto-restarts on crash
echo   - reloads automatically when bridge.js changes on disk (exit code 42)
echo   - log: %~dp0logs\supervisor.log
echo.
pause
