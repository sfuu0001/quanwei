@echo off
rem Urban Radar dev server launcher (double-click me)
rem Pure ASCII only. Runs vite directly with managed node - no npm needed.
cd /d "%~dp0"
echo ============================================
echo  Urban Radar dev server - port 3000
echo  Log     : dev-server.log (this folder)
echo  Keep this window OPEN while testing.
echo ============================================
echo Starting... wait about 5-10 seconds, then open:
echo   Desktop : http://localhost:3000
echo   Phone   : http://192.168.10.208:3000 (same Wi-Fi)
echo.
"C:\Users\wb-third\.workbuddy\binaries\node\versions\22.22.2-3\node.exe" "node_modules\vite\bin\vite.js" --host 0.0.0.0 --port 3000 > "%~dp0dev-server.log" 2>&1
echo.
echo Server exited. Open dev-server.log in this folder to see why.
pause
