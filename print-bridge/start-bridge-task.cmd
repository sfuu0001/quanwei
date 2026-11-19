@echo off
rem ============================================================================
rem  Autostart entry point (scheduled task ONLOGON / startup folder).
rem  Delegates to the SINGLE launcher start-bridge.cmd so node resolution,
rem  supervisor loop and auto-reload logic live in exactly one place.
rem  2026-10-01: previous version hard-coded C:\Users\wb-third\...\node.exe which
rem  does not exist on this machine -> autostart silently failed on every logon.
rem  ASCII-only (Chinese text in .cmd breaks parsing under some codepages).
rem ============================================================================
cd /d "%~dp0"
set "PATH=%SystemRoot%\System32\WindowsPowerShell\v1.0;%PATH%"
call start-bridge.cmd
