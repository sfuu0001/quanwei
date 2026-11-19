@echo off
REM ============================================================
REM  THERMAL STUDIO - 纯净服务启动器 (Clean Service Launcher)
REM  零环境变量 / 零 API Key / 零外部后端依赖
REM  用途: 启动一份干净的本地服务，供布局审阅与验收
REM ============================================================
setlocal
cd /d "%~dp0"

echo [1/3] 检查依赖...
if not exist "node_modules" (
  echo      node_modules 缺失，正在安装（仅 48 个包，无需任何 API Key）...
  call npm install --no-audit --no-fund || goto :fail
)

echo [2/3] 生产构建 (vite build)...
call npx vite build || goto :fail

echo [3/3] 启动纯净服务 http://127.0.0.1:5200
echo.
echo   ---------------------------------------------
echo    纯净服务地址:  http://127.0.0.1:5200
echo    纯静态 HTTP 预览 (vite preview)，无 HMR
echo    无 .env 需求，GEMINI_API_KEY / APP_URL 均未使用
echo    按 Ctrl+C 停止服务
echo   ---------------------------------------------
echo.
call npx vite preview --port=5200 --host=127.0.0.1
goto :eof

:fail
echo.
echo [失败] 构建或安装未通过，请查看上方错误输出。
exit /b 1
