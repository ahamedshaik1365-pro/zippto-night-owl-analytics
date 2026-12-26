@echo off
setlocal
cd /d "%~dp0"

if not exist "data\processed\analysis.json" (
  call npm run build:data
  if errorlevel 1 goto build_failed
)
if not exist "data\processed\dashboard-cube.json" (
  call npm run build:data
  if errorlevel 1 goto build_failed
)

set PORT=4176
if exist ".env" for /f "usebackq tokens=1,* delims==" %%a in (".env") do if "%%a"=="PORT" set PORT=%%b
start "" /B node server.js
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:%PORT%"
endlocal
exit /b 0

:build_failed
echo Could not build the analytics data.
pause
exit /b 1
