@echo off
rem ============================================================================
rem  Urban Radar Assist Relay - LAUNCHER
rem  ASCII-only: safe under any codepage (non-ASCII in .cmd breaks parsing).
rem  2026-10-03 fix: previous version hard-coded C:\Users\wb-third\...\node.exe
rem  which does not exist on this machine -> double-click silently failed.
rem  Now resolves node.exe dynamically (same pattern as start-bridge.cmd) and
rem  passes through arguments, so:  start-assist-relay.cmd --lan
rem ============================================================================
title Urban Radar Assist Relay (WebSocket)
cd /d "%~dp0"
set "PATH=%SystemRoot%\System32\WindowsPowerShell\v1.0;%PATH%"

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
echo   Urban Radar - Remote Assist Relay (WebSocket)
echo   node : %NODE_EXE%
echo   CCTV console -^> ws://127.0.0.1:17779 -^> customer devices
echo   Cross-browser / cross-device assist channel.
echo   Keep this window open while using remote assist.
echo.
echo   LAN mode (shop staff on another device):
echo     start-assist-relay.cmd --lan
echo ============================================================
echo.

"%NODE_EXE%" assist-relay.cjs %*

echo.
echo Relay stopped. Press any key to close.
pause >nul
