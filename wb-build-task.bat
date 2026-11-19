@echo off
cd /d "%~dp0"
echo START %date% %time% > C:\Users\Public\wb-build.log
"C:\Program Files\nodejs\node.exe" "%~dp0node_modules\vite\bin\vite.js" build --base=/ >> C:\Users\Public\wb-build.log 2>&1
echo EXIT=%ERRORLEVEL% >> C:\Users\Public\wb-build.log
echo DONE %date% %time% >> C:\Users\Public\wb-build.log
