@echo off
rem ---------------------------------------------------------------------------
rem  Alias launcher (kept for compatibility). Delegates to start-bridge.cmd so
rem  there is only ONE launcher/supervisor implementation to maintain.
rem  ASCII-only.
rem ---------------------------------------------------------------------------
cd /d "%~dp0"
call start-bridge.cmd
