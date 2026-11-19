@echo off
rem ============================================================================
rem  Urban Radar PrintBridge - SINGLE LAUNCHER
rem  ASCII-only: safe under any codepage (Chinese text in .cmd breaks parsing).
rem  This file only resolves node.exe and hands over to supervisor.mjs, which owns
rem  the keep-alive / auto-reload logic (testable + logged, unlike batch).
rem  All other entry points (scheduled task / startup folder) delegate to THIS file.
rem ============================================================================
cd /d "%~dp0"
set "PATH=%SystemRoot%\System32\WindowsPowerShell\v1.0;%PATH%"
title Urban Radar PrintBridge

rem ---- resolve node.exe ----
set "NODE_EXE="
for /f "delims=" %%p in ('where node 2^>nul') do if not defined NODE_EXE set "NODE_EXE=%%p"
if not defined NODE_EXE if exist "C:\Program Files\nodejs\node.exe" set "NODE_EXE=C:\Program Files\nodejs\node.exe"
if not defined NODE_EXE if exist "%USERPROFILE%\.workbuddy\binaries\node\versions\22.22.2-3\node.exe" set "NODE_EXE=%USERPROFILE%\.workbuddy\binaries\node\versions\22.22.2-3\node.exe"
if not defined NODE_EXE (
  echo [ERROR] Node.js not found. Install Node 18+ or add its full path to this file.
  pause
  exit /b 1
)

echo ============================================================
echo   Urban Radar PrintBridge
echo   node : %NODE_EXE%
echo   port : 127.0.0.1:17778
echo   log  : %~dp0logs\supervisor.log
echo   Auto-reloads when bridge.js changes. Keep this window open.
echo ============================================================
echo.

"%NODE_EXE%" supervisor.mjs

echo.
echo PrintBridge stopped. Press any key to close this window.
pause >nul
